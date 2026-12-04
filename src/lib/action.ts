import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";

export const str = (f: FormData, k: string, max = 2000) => String(f.get(k) ?? "").trim().slice(0, max);
export const back = (path: string, msg: string, kind = "error"): never => redirect(`${path}${path.includes("?") ? "&" : "?"}${kind}=${encodeURIComponent(msg)}`);
/** Only our own validation messages reach the user; database internals do not. */
export const message = (e: unknown) => (e instanceof Error && e.constructor === Error ? e.message : "Something went wrong. Please try again.");
export async function guard(path: string, fn: () => Promise<void>) {
  try { await fn(); } catch (e) { unstable_rethrow(e); console.error(e); back(path, message(e)); }
  revalidatePath("/", "layout");
}
