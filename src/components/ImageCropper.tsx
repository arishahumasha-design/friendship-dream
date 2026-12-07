"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { CropArea } from "@/lib/upload";
import { useI18n } from "./I18nProvider";

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;

type View = { zoom: number; x: number; y: number };
type Size = { w: number; h: number };

/**
 * Full-screen crop screen (modal). The crop frame has a fixed aspect ratio; the member
 * drags the picture (mouse or finger) and zooms with the slider, the +/- buttons,
 * the mouse wheel or a two-finger pinch. The picture always fills the whole frame.
 * Keyboard: arrows move, + / - zoom, Enter confirms, Esc cancels.
 * Returns the chosen area in the picture's own pixels; cutting and compressing is done by the caller.
 */
export function ImageCropper({
  file,
  aspect,
  label,
  busy,
  onConfirm,
  onCancel,
}: {
  file: File;
  /** width / height of the frame */
  aspect: number;
  label: string;
  /** the caller is cutting and uploading: buttons are locked */
  busy?: boolean;
  onConfirm: (area: CropArea) => void;
  onCancel: () => void;
}) {
  const { t } = useI18n();
  const stageRef = useRef<HTMLDivElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [natural, setNatural] = useState<Size | null>(null);
  const [failed, setFailed] = useState(false);
  const [stage, setStage] = useState<Size>({ w: 0, h: 0 });
  const [view, setView] = useState<View>({ zoom: 1, x: 0, y: 0 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());

  // Picture size after EXIF rotation (same numbers the cutting code will use).
  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    let cancelled = false;
    createImageBitmap(file, { imageOrientation: "from-image" })
      .then((bmp) => {
        if (!cancelled) {
          setNatural({ w: bmp.width, h: bmp.height });
          setUrl(objectUrl);
        }
        bmp.close();
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      URL.revokeObjectURL(objectUrl);
    };
  }, [file]);

  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => setStage({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Frame: as big as the screen allows, with a margin, never wider than 560 px.
  const pad = 24;
  const frameW = Math.max(0, Math.min(stage.w - pad * 2, (stage.h - pad * 2) * aspect, 560));
  const frameH = frameW / aspect;
  const base = natural && frameW ? Math.max(frameW / natural.w, frameH / natural.h) : 1;

  /** Keeps the picture covering the whole frame. */
  const clampView = useCallback(
    (v: View): View => {
      const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v.zoom));
      if (!natural) return { zoom, x: 0, y: 0 };
      const s = base * zoom;
      const maxX = Math.max(0, (natural.w * s - frameW) / 2);
      const maxY = Math.max(0, (natural.h * s - frameH) / 2);
      return { zoom, x: Math.min(maxX, Math.max(-maxX, v.x)), y: Math.min(maxY, Math.max(-maxY, v.y)) };
    },
    [natural, base, frameW, frameH],
  );

  // Clamped again at render time, so turning the phone or resizing the window re-fits the picture.
  const shown = clampView(view);

  /** Zoom around the frame centre: the spot in the middle stays in the middle. */
  const zoomTo = useCallback(
    (next: number) =>
      setView((v) => {
        const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next));
        const k = zoom / v.zoom;
        return clampView({ zoom, x: v.x * k, y: v.y * k });
      }),
    [clampView],
  );

  // Wheel zoom needs a non-passive listener to stop the page from scrolling.
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      setView((v) => {
        const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v.zoom * Math.exp(-e.deltaY * 0.0015)));
        const k = zoom / v.zoom;
        return clampView({ zoom, x: v.x * k, y: v.y * k });
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [clampView]);

  // Lock page scroll while open; focus the picture so arrows / Esc work at once.
  useEffect(() => {
    stageRef.current?.focus({ preventScroll: true });
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (busy) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const map = pointers.current;
    const prev = map.get(e.pointerId);
    if (!prev) return;
    const before = [...map.values()];
    map.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const after = [...map.values()];

    if (after.length === 1) {
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      setView((v) => clampView({ ...v, x: v.x + dx, y: v.y + dy }));
    } else if (after.length >= 2) {
      // pinch: zoom by the change in finger distance, move by the change of their midpoint
      const dist = (p: { x: number; y: number }[]) => Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
      const mid = (p: { x: number; y: number }[]) => ({ x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 });
      const d0 = dist(before);
      const ratio = d0 > 0 ? dist(after) / d0 : 1;
      const m0 = mid(before);
      const m1 = mid(after);
      setView((v) => {
        const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v.zoom * ratio));
        const k = zoom / v.zoom;
        return clampView({ zoom, x: v.x * k + (m1.x - m0.x), y: v.y * k + (m1.y - m0.y) });
      });
    }
  }

  function onPointerUp(e: PointerEvent<HTMLDivElement>) {
    pointers.current.delete(e.pointerId);
  }

  function confirm() {
    if (!natural || !frameW || busy) return;
    const s = base * shown.zoom;
    // picture's top-left corner, measured from the frame's top-left corner
    const left = frameW / 2 + shown.x - (natural.w * s) / 2;
    const top = frameH / 2 + shown.y - (natural.h * s) / 2;
    onConfirm({ x: -left / s, y: -top / s, width: frameW / s, height: frameH / s });
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") {
      if (!busy) onCancel();
      return;
    }
    if (busy) return;
    const step = e.shiftKey ? 40 : 10;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [step, 0],
      ArrowRight: [-step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    };
    if (moves[e.key]) {
      e.preventDefault();
      const [dx, dy] = moves[e.key];
      setView((v) => clampView({ ...v, x: v.x + dx, y: v.y + dy }));
    } else if (e.key === "+" || e.key === "=") zoomTo(shown.zoom + 0.2);
    else if (e.key === "-" || e.key === "_") zoomTo(shown.zoom - 0.2);
    else if (e.key === "Enter" && (e.target as HTMLElement).tagName !== "BUTTON") {
      e.preventDefault();
      confirm();
    }
  }

  const s = base * shown.zoom;
  const ready = !!natural && !!url && frameW > 0;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${t.crop.title}: ${label}`}
      onKeyDown={onKeyDown}
      className="fd-fade-in fixed inset-0 z-50 flex flex-col bg-black text-white"
    >
      <div className="flex items-center gap-2 p-3 sm:p-4">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">
            {t.crop.title}: {label}
          </p>
          <p className="truncate text-xs text-white/70">{t.crop.hint}</p>
        </div>
      </div>

      <div
        ref={stageRef}
        tabIndex={0}
        aria-label={t.crop.hint}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className="relative flex-1 cursor-grab touch-none select-none overflow-hidden outline-none active:cursor-grabbing"
      >
        {failed && <p className="absolute inset-0 grid place-items-center p-6 text-center text-sm">{t.errors.fileUnreadable}</p>}
        {ready && (
          // eslint-disable-next-line @next/next/no-img-element -- local blob: preview, never uploaded as is
          <img
            src={url}
            alt=""
            draggable={false}
            className="pointer-events-none absolute top-1/2 left-1/2 max-w-none"
            style={{
              width: natural.w * s,
              height: natural.h * s,
              transform: `translate(calc(-50% + ${shown.x}px), calc(-50% + ${shown.y}px))`,
            }}
          />
        )}
        {ready && (
          <div
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-md outline-2 outline-white"
            style={{ width: frameW, height: frameH, boxShadow: "0 0 0 9999px rgb(0 0 0 / 0.62)" }}
          >
            {/* rule-of-thirds guide */}
            <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 opacity-40">
              {Array.from({ length: 9 }, (_, i) => (
                <span key={i} className="border-[0.5px] border-white/60" />
              ))}
            </div>
          </div>
        )}
        {!ready && !failed && (
          <p className="absolute inset-0 grid place-items-center text-sm text-white/80">{t.common.loading}</p>
        )}
      </div>

      <div className="space-y-3 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto flex max-w-md items-center gap-3">
          <RoundButton label={t.crop.zoomOut} onClick={() => zoomTo(shown.zoom - 0.25)} disabled={busy || shown.zoom <= MIN_ZOOM}>
            −
          </RoundButton>
          <label className="flex flex-1 items-center gap-2">
            <span className="sr-only">{t.crop.zoom}</span>
            <input
              type="range"
              min={MIN_ZOOM}
              max={MAX_ZOOM}
              step={0.01}
              value={shown.zoom}
              disabled={busy || !ready}
              onChange={(e) => zoomTo(Number(e.target.value))}
              className="h-2 w-full cursor-pointer accent-[var(--fd-accent-dark)]"
            />
          </label>
          <RoundButton label={t.crop.zoomIn} onClick={() => zoomTo(shown.zoom + 0.25)} disabled={busy || shown.zoom >= MAX_ZOOM}>
            +
          </RoundButton>
        </div>
        <div className="mx-auto flex max-w-md gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="fd-press h-12 flex-1 rounded-full bg-white/15 text-sm font-semibold hover:bg-white/25 disabled:opacity-60"
          >
            {t.crop.cancel}
          </button>
          <button
            type="button"
            onClick={confirm}
            disabled={busy || !ready}
            className="fd-press h-12 flex-1 rounded-full bg-[var(--fd-accent-dark)] text-sm font-semibold text-[var(--fd-ink)] hover:brightness-110 disabled:opacity-60"
          >
            {busy ? t.crop.processing : t.crop.confirm}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function RoundButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="fd-press grid size-10 shrink-0 place-items-center rounded-full bg-white/15 text-xl font-semibold hover:bg-white/25 disabled:opacity-40"
    >
      {children}
    </button>
  );
}
