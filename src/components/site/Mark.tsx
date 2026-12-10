/* The brand mark from public/brand/mark.webp drawn as a CSS mask, so it takes the text colour (owner's file or placeholder). */
export const MARK_V = "e510b413";

export function Mark({ size = 22, className = "" }: { size?: number; className?: string }) {
  const url = `url(/brand/mark.webp?v=${MARK_V})`;
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 bg-current ${className}`}
      style={{ ...(size ? { width: size, height: size } : {}), WebkitMaskImage: url, maskImage: url, WebkitMaskSize: "contain", maskSize: "contain", WebkitMaskRepeat: "no-repeat", maskRepeat: "no-repeat", maskPosition: "center" }}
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
