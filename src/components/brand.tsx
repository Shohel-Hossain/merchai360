import { useId } from "react";

/** Original mark: an "M" drawn as one continuous thread inside a 360 stitch ring, finished with a needle bead. */
export function Mark({ size = 40 }: { size?: number }) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}a`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#8b83ff" /><stop offset=".55" stopColor="#4f46e5" /><stop offset="1" stopColor="#2a2484" /></linearGradient>
        <radialGradient id={`${id}b`} cx=".35" cy=".3" r=".8"><stop offset="0" stopColor="#ffe3a1" /><stop offset=".6" stopColor="#ffb224" /><stop offset="1" stopColor="#d97a00" /></radialGradient>
      </defs>
      <rect x="3" y="6" width="58" height="57" rx="17" fill="#1c1760" />
      <rect x="3" y="2" width="58" height="57" rx="17" fill={`url(#${id}a)`} />
      <rect x="8.5" y="7.5" width="47" height="46" rx="13" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="1.4" strokeDasharray="3.5 3.5" />
      <path d="M17 43V22c0-3 3-4 5-1.5L32 33l10-12.5c2-2.500 5-1.5 5 1.5v21" fill="none" stroke="#1c1760" strokeOpacity=".45" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" transform="translate(0 2.5)" />
      <path d="M17 43V22c0-3 3-4 5-1.5L32 33l10-12.5c2-2.500 5-1.5 5 1.5v21" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="47" cy="43" r="5.5" fill={`url(#${id}b)`} />
    </svg>
  );
}
export const Logo = ({ size = 36 }: { size?: number }) => (
  <span className="inline-flex items-center gap-2.5"><Mark size={size} /><span aria-label="Merchandising AI 360" style={{ fontFamily: "'Bricolage Grotesque Variable', sans-serif", letterSpacing: "-0.02em", lineHeight: 1.02, display: "grid" }}><span style={{ fontWeight: 500, fontSize: size * 0.4, opacity: 0.85 }}>Merchandising</span><span style={{ fontWeight: 800, fontSize: size * 0.62 }}>AI 360</span></span></span>
);
