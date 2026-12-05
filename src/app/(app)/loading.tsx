export default function Loading() {
  return <div role="status" className="animate-pulse space-y-4"><span className="sr-only">Loading</span><div className="h-8 w-48 rounded-lg bg-slate-200" /><div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="card h-20" />)}</div><div className="card h-64" /></div>;
}
