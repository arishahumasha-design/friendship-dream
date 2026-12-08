"use client";

import { useEffect, useRef, useState } from "react";
import { formatFileSize } from "@/lib/format";
import { acceptFor, prepareProof, type PreparedFile } from "@/lib/upload";
import { useI18n } from "./I18nProvider";
import { Button } from "./ui";

export type Proof = { name: string; prepared: PreparedFile };

/**
 * The one picker for proof photos (deposit and expense receipts): preview, change / remove,
 * and shrinking in the browser before upload. The server and storage checks stay as they are.
 */
export function ProofPicker({
  id,
  value,
  onChange,
  onPreparingChange,
  disabled,
}: {
  id: string;
  value: Proof | null;
  onChange: (proof: Proof | null) => void;
  /** true while a photo is being shrunk: the form must not be sent then */
  onPreparingChange: (preparing: boolean) => void;
  disabled?: boolean;
}) {
  const { t, lang } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const latest = useRef(0);
  const [picked, setPicked] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Closed while still working: drop the result and release the form.
  const preparingChange = useRef(onPreparingChange);
  useEffect(() => {
    preparingChange.current = onPreparingChange;
  });
  useEffect(() => {
    const counter = latest;
    return () => {
      counter.current++;
      preparingChange.current(false);
    };
  }, []);

  async function onPick(file: File) {
    const ticket = ++latest.current;
    setError(null);
    setPicked(file);
    onChange(null);
    onPreparingChange(true);
    const res = await prepareProof(file).catch(() => ({ ok: false as const, error: "fileUnreadable" as const }));
    if (ticket !== latest.current) return; // another file was chosen, or this one was removed
    setPicked(null);
    onPreparingChange(false);
    if (!res.ok) return setError(t.errors[res.error]);
    onChange({ name: file.name, prepared: res.file });
  }

  function remove() {
    latest.current++;
    setPicked(null);
    setError(null);
    onPreparingChange(false);
    onChange(null);
  }

  // While shrinking, the original is already shown; afterwards exactly what will be uploaded.
  const blob = picked ?? value?.prepared.blob ?? null;
  const name = picked?.name ?? value?.name ?? "";
  const isPdf = blob?.type === "application/pdf";

  return (
    <div className="space-y-2">
      <input
        ref={input}
        id={id}
        type="file"
        accept={acceptFor("receipt")}
        className="sr-only"
        tabIndex={-1}
        disabled={disabled}
        onChange={(e) => {
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = "";
          if (file) void onPick(file);
        }}
      />

      {blob ? (
        <div className="fd-fade-in space-y-3 rounded-2xl border border-border bg-surface p-3">
          {isPdf ? (
            <div className="grid h-24 place-items-center rounded-xl bg-inactive text-lg font-bold text-muted">PDF</div>
          ) : (
            <Preview blob={blob} alt={name} />
          )}
          <p className="flex flex-wrap items-baseline gap-x-2 text-xs">
            <span className="min-w-0 max-w-full truncate font-semibold">{name}</span>
            {!picked && <span className="text-muted">{formatFileSize(blob.size, lang)}</span>}
          </p>
          {picked && (
            <p role="status" className="text-xs font-semibold text-accent">
              {t.common.preparingPhoto}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" disabled={disabled} onClick={() => input.current?.click()} className="h-10 flex-1">
              {isPdf ? t.common.changeFile : t.common.changePhoto}
            </Button>
            <Button type="button" variant="ghost" disabled={disabled} onClick={remove} className="h-10 text-danger">
              {t.common.removeFile}
            </Button>
          </div>
        </div>
      ) : (
        <Button type="button" variant="secondary" disabled={disabled} onClick={() => input.current?.click()} className="w-full">
          {t.deposits.chooseFile}
        </Button>
      )}

      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/** Shows a local file. The temporary address is released when the file changes or the preview closes. */
function Preview({ blob, alt }: { blob: Blob; alt: string }) {
  const img = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const el = img.current;
    if (!el) return;
    const url = URL.createObjectURL(blob);
    el.src = url;
    el.hidden = false;
    return () => URL.revokeObjectURL(url);
  }, [blob]);

  return (
    // eslint-disable-next-line @next/next/no-img-element -- a local object URL, nothing to optimise
    <img
      ref={img}
      alt={alt}
      onError={(e) => (e.currentTarget.hidden = true)}
      className="mx-auto max-h-64 w-full rounded-xl bg-inactive object-contain"
    />
  );
}
