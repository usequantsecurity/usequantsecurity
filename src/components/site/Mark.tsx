/*
 * The owner's mark (public/brand/mark.webp, trimmed and padded to square). It is a green-to-lime gradient, so it is drawn
 * as an image, not as a single-colour CSS mask. Versions are sha256 prefixes printed by referensi/tools/apply-owner-assets.mjs.
 */
export const MARK_V = "6b6152db";
/** Square tile (mark on the dark ground), used on /token. */
export const TILE_V = "5a931283";

export function Mark({ size = 22, className = "" }: { size?: number; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- small fixed-size brand image, no optimisation needed
    <img
      src={`/brand/mark.webp?v=${MARK_V}`}
      alt=""
      aria-hidden="true"
      draggable={false}
      {...(size ? { width: size, height: size } : {})}
      className={`inline-block shrink-0 select-none object-contain ${className}`}
    />
  );
}

export function Wordmark({ size = 20 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2">
      <Mark size={size + 4} />
      <span className="leading-none tracking-[-0.02em]" style={{ fontSize: size, fontWeight: 400 }}>
        QuantSecurity
      </span>
    </span>
  );
}
