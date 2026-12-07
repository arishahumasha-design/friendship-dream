import type { MemberStatus } from "@/lib/auth";
import { ZoomableAvatar } from "./ImageViewer";

/** Chip color for a member status. */
export const statusTone = (s: MemberStatus): "accent" | "gold" | "danger" | "neutral" =>
  s === "active" ? "accent" : s === "pending" ? "gold" : s === "suspended" ? "danger" : "neutral";

/** Round member photo, or the first letter of the name when there is no photo. */
export function Avatar({ url, name, size = 48, zoom = false }: { url?: string | null; name: string; size?: number; zoom?: boolean }) {
  const initial = name.trim().charAt(0).toUpperCase() || "?";
  // zoom = the photo opens large when clicked (never use it inside a link)
  if (url && zoom) return <ZoomableAvatar url={url} name={name} size={size} />;
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element -- private signed URL
    <img
      src={url}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      style={{ width: size, height: size }}
      // passport photos are taller than wide: keep the face, not the chest, in the circle
      className="shrink-0 rounded-full object-cover object-[center_30%] ring-2 ring-border"
    />
  ) : (
    <span
      aria-hidden
      style={{ width: size, height: size }}
      className="grid shrink-0 place-items-center rounded-full bg-accent-soft text-lg font-bold text-accent"
    >
      {initial}
    </span>
  );
}

/** Chip color for a deposit review status. */
export const depositTone = (s: "pending" | "approved" | "rejected"): "accent" | "gold" | "danger" =>
  s === "approved" ? "accent" : s === "pending" ? "gold" : "danger";
