import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { COLUMNS } from "@/lib/order-import";
import { OrderImport } from "@/components/order-import";

export default async function ImportOrders() {
  await requireUser("edit");
  return <div className="space-y-4">
    <div><Link href="/orders" className="text-sm text-accent">Back to orders</Link><h1 className="page-title text-2xl font-semibold">Import orders from Excel</h1>
      <p className="mt-1 max-w-2xl text-sm text-slate-600">Add many orders at once. Put one row per color and size; rows with the same order number become one order. You see a preview before anything is saved, and existing orders are never overwritten.</p>
      <p className="mt-1 max-w-3xl text-xs text-slate-500">Columns: {COLUMNS.join(", ")}. Dates as 2027-01-31 or 31/01/2027.</p></div>
    <OrderImport />
  </div>;
}
