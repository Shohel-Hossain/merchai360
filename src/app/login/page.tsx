import { login } from "../actions";
import { Flash } from "@/components/ui";
export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="grid min-h-screen place-items-center p-4">
      <form action={login} className="card w-full max-w-sm space-y-3 p-6">
        <div><h1 className="text-xl font-semibold">MerchAI 360</h1><p className="text-sm text-slate-500">Tech Pack Analyzer</p></div>
        <Flash error={error} />
        <label className="block"><span className="label">Email</span><input className="input" name="email" type="email" required autoComplete="username" /></label>
        <label className="block"><span className="label">Password</span><input className="input" name="password" type="password" required autoComplete="current-password" /></label>
        <button className="btn-primary w-full">Sign in</button>
      </form>
    </main>
  );
}
