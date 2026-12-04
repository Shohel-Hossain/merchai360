"use client";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
export function Bars({ data, name }: { data: { label: string; value: number }[]; name: string }) {
  if (!data.length) return <p className="grid h-56 place-items-center text-sm text-slate-500">No data yet.</p>;
  return <div className="h-56"><ResponsiveContainer width="100%" height="100%"><BarChart data={data}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="label" fontSize={10} interval={0} angle={data.length > 4 ? -35 : 0} textAnchor={data.length > 4 ? "end" : "middle"} height={data.length > 4 ? 70 : 30} /><YAxis fontSize={11} width={60} /><Tooltip formatter={(v) => Number(v).toLocaleString("en-US")} /><Bar dataKey="value" name={name} fill="#4f46e5" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div>;
}
