import Link from "next/link";
import { login } from "../actions";
import { Flash } from "@/components/ui";
import { Logo, Mark } from "@/components/brand";
import { Icon3D } from "@/components/icons3d";
import { OpenButton } from "@/components/open-button";
import { guestEnabled } from "@/lib/guest";
import "../welcome/welcome.css";
export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="w w-auth">
      <div className="w-auth-side">
        <Link href="/" aria-label="Merchandising AI 360 home"><Logo size={40} /></Link>
        <div className="w-auth-icons">{["tee", "spool", "coin", "calendar", "mail"].map((n, i) => <span key={n} className="w-float" style={{ animationDelay: `${i * 0.12}s,${i * 0.7}s` }}><Icon3D name={n} size={92} /></span>)}</div>
        <h2>From tech pack to shipment, on one table.</h2>
      </div>
      <div className="w-auth-main">
        <div className="w-full max-w-sm space-y-3">
        <form action={login} className="space-y-4">
          <Mark size={64} />
          <div><h1 className="text-3xl font-bold">Welcome back</h1><p className="text-sm text-slate-500">Sign in to your merchandising workspace.</p></div>
          <Flash error={error} />
          <label className="block"><span className="label">Email</span><input className="input py-2.5" name="email" type="email" required autoComplete="username" /></label>
          <label className="block"><span className="label">Password</span><input className="input py-2.5" name="password" type="password" required autoComplete="current-password" /></label>
          <button className="btn-primary w-full py-2.5">Sign in</button>
        </form>
        {guestEnabled() && <OpenButton className="btn w-full py-2.5">Open without a password</OpenButton>}
        </div>
      </div>
    </main>
  );
}
