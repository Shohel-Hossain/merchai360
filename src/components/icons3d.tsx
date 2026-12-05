import { useId, type ReactNode } from "react";

type Tone = [string, string, string]; // light, base, depth
const T: Record<string, Tone> = { indigo: ["#a29bff", "#554be8", "#2b2491"], coral: ["#ffa08c", "#f45d48", "#a82f22"], gold: ["#ffe08f", "#ffb224", "#b86e00"], teal: ["#7ff0dc", "#14b8a6", "#08695f"], sky: ["#a8dcff", "#3b9cf0", "#175a9c"], plum: ["#e6adff", "#a855d8", "#64258a"] };
const W = { fill: "none", stroke: "#fff", strokeWidth: 2.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

const SHAPES: Record<string, { tone: string; body: string; face: ReactNode }> = {
  tee: { tone: "indigo", body: "M20 10 28 7c1 6 7 6 8 0l8 3 11 11-7 8-4-3v24c0 1.500-1 2-2 2H22c-1 0-2-.5-2-2V26l-4 3-7-8Z", face: <><path d="M25 35h14M25 42h9" {...W} /><path d="M28 7c1 6 7 6 8 0" {...W} strokeWidth={2} /></> },
  spool: { tone: "coral", body: "M17 8h30a3 3 0 0 1 3 3v3a3 3 0 0 1-3 3h-4v26h4a3 3 0 0 1 3 3v3a3 3 0 0 1-3 3H17a3 3 0 0 1-3-3v-3a3 3 0 0 1 3-3h4V17h-4a3 3 0 0 1-3-3v-3a3 3 0 0 1 3-3Z", face: <path d="M22 23l20-4M22 31l20-4M22 39l20-4M42 35c10 2 12 10 4 14" {...W} /> },
  coin: { tone: "gold", body: "M30 6a23 23 0 1 1 0 46 23 23 0 1 1 0-46Z", face: <><circle cx="30" cy="29" r="16.500" {...W} strokeOpacity={0.75} /><text x="30" y="37.500" textAnchor="middle" fontSize="23" fontWeight="800" fill="#fff">৳</text></> },
  calendar: { tone: "teal", body: "M16 11h32a7 7 0 0 1 7 7v27a7 7 0 0 1-7 7H16a7 7 0 0 1-7-7V18a7 7 0 0 1 7-7Z", face: <><path d="M10 23h44M21 7v9M43 7v9" {...W} /><path d="m21 37 7 7 15-13" {...W} strokeWidth={4} /></> },
  mail: { tone: "sky", body: "M14 14h36a6 6 0 0 1 6 6v24a6 6 0 0 1-6 6H14a6 6 0 0 1-6-6V20a6 6 0 0 1 6-6Z", face: <path d="m11 20 21 16 21-16M12 45l13-13M52 45 39 32" {...W} /> },
  spark: { tone: "plum", body: "M30 5c3 15 9 21 24 24-15 3-21 9-24 24-3-15-9-21-24-24C21 26 27 20 30 5Z", face: <path d="M30 18c1.500 7 4 9.500 11 11" {...W} /> },
  doc: { tone: "sky", body: "M17 6h22l13 13v30a5 5 0 0 1-5 5H17a5 5 0 0 1-5-5V11a5 5 0 0 1 5-5Z", face: <><path d="M39 7v12h12" {...W} /><path d="M21 28h22M21 36h22M21 44h13" {...W} /></> },
  chart: { tone: "teal", body: "M9 33h12v19H9ZM25 20h12v32H25ZM41 8h12v44H41Z", face: <path d="M12 38h6M28 25h6M44 13h6" {...W} /> },
  box: { tone: "gold", body: "M31 6 54 17v27L31 56 8 44V17Z", face: <><path d="M8 17l23 12 23-12M31 29v27" {...W} /><path d="m19 11.500 23 12v10" {...W} strokeWidth={5} strokeOpacity={0.55} /></> },
};

/** Extruded icon: the silhouette is stacked to make depth, then lit from the top left. */
export function Icon3D({ name, size = 64, className }: { name: keyof typeof SHAPES | string; size?: number; className?: string }) {
  const id = useId(), s = SHAPES[name], [light, base, deep] = T[s.tone];
  return (
    <svg width={size} height={size} viewBox="0 0 68 72" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2=".8" y2="1"><stop offset="0" stopColor={light} /><stop offset=".65" stopColor={base} /></linearGradient>
        <radialGradient id={`${id}s`}><stop offset="0" stopColor="#0b0933" stopOpacity=".35" /><stop offset="1" stopColor="#0b0933" stopOpacity="0" /></radialGradient>
      </defs>
      <ellipse cx="35" cy="66" rx="27" ry="5" fill={`url(#${id}s)`} />
      {[8, 7, 6, 5, 4, 3, 2, 1].map((i) => <path key={i} d={s.body} fill={deep} transform={`translate(${2 + i * 0.55} ${i * 0.8})`} />)}
      <g transform="translate(2 0)"><path d={s.body} fill={`url(#${id}g)`} stroke="#fff" strokeOpacity=".55" strokeWidth="1" />{s.face}</g>
    </svg>
  );
}
