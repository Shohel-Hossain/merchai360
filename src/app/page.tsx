import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/brand";
import { Icon3D } from "@/components/icons3d";
import { Tilt } from "@/components/tilt";
import { OpenButton } from "@/components/open-button";
import { currentUser } from "@/lib/auth";
import "./welcome/welcome.css";

export const metadata: Metadata = { title: "MerchAI 360: the garments merchandising workspace" };

const JOURNEY = [
  ["doc", "Read the tech pack", "Specs, measurements and BOM entries, each with its source, ready for you to confirm."],
  ["spool", "Work out consumption", "20 calculators for fabric, yarn, thread and cartons, with every step shown."],
  ["coin", "Cost the style", "Fabric, trims, CM and commercial in saved versions that a manager approves."],
  ["mail", "Write to the buyer", "17 email templates. You read it, then send it from your own mail."],
  ["calendar", "Hold the dates", "A TNA calendar counted back from shipment, with samples and delay alerts."],
  ["box", "Ship and report", "Order summaries and 10 reports in Excel or PDF."],
] as const;
const MORE = [["chart", "Dashboard and reports"], ["tee", "Orders and size breakdown"], ["box", "Fabric and trims booking"], ["calendar", "Sample approvals"], ["doc", "Documents with versions"], ["spark", "AI copilot and Excel help"]] as const;

export default async function HomePage() {
  const signedIn = !!(await currentUser());
  const enter = signedIn ? <Link href="/dashboard" className="w-btn w-gold">Open your dashboard</Link> : <OpenButton className="w-btn w-gold">Open the app, no password</OpenButton>;
  return (
    <div className="w">
      <div className="w-hero">
        <header className="w-nav w-wrap"><Link href="/" aria-label="MerchAI 360 home"><Logo size={40} /></Link><Link href={signedIn ? "/dashboard" : "/login"} className="w-btn w-ghost">{signedIn ? "Dashboard" : "Sign in"}</Link></header>
        <div className="w-wrap w-top">
          <div className="w-copy">
            <h1>From tech pack to shipment, on one table.</h1>
            <p>The merchandising workspace for Bangladesh garment teams: costing, consumption, TNA, samples and buyer email, kept together for every style.</p>
            <div className="w-actions">{enter}<a href="#journey" className="w-btn w-ghost">See how an order moves</a></div>
            <p className="w-bn" lang="bn">বাংলা বা Banglish-এ লিখুন, বায়ারের জন্য ইংরেজি ইমেইলের খসড়া নিন।</p>
          </div>
          <Tilt className="w-stage">
            <div className="w-scene">
              <figure className="w-sheet">
                <figcaption><b>Crew neck tee</b><span>Sample figures</span></figcaption>
                <svg viewBox="0 0 320 230" role="img" aria-label="Technical flat of a T-shirt: body length 70 centimetres, half chest 53 centimetres">
                  <path className="w-flat" d="M112 28l26-10c6 18 38 18 44 0l26 10 52 40-26 34-22-14v122H108V88L86 102 60 68Z" />
                  <path className="w-stitch" d="M115 202h90M67 73l23 29M253 73l-23 29M138 24c8 20 36 20 44 0" />
                  <path className="w-dim" d="M108 120h104M108 113v14M212 113v14M286 18v192M279 18h14M279 210h14" />
                  <text x="160" y="140" textAnchor="middle">½ chest 53 cm</text><text x="300" y="118" textAnchor="middle" transform="rotate(90 300 118)">length 70 cm</text>
                </svg>
                <div className="w-result"><span>180 GSM, 10% wastage</span><strong>2.6611 kg<small> per dozen</small></strong></div>
              </figure>
              <span className="w-float f1"><Icon3D name="spool" size={104} /></span>
              <span className="w-float f2"><Icon3D name="coin" size={96} /></span>
              <span className="w-float f3"><Icon3D name="calendar" size={92} /></span>
              <span className="w-float f4"><Icon3D name="mail" size={84} /></span>
              <span className="w-float f5"><Icon3D name="spark" size={62} /></span>
            </div>
          </Tilt>
        </div>
      </div>

      <section id="journey" className="w-wrap w-sec">
        <h2>One order, followed all the way through</h2>
        <ol className="w-journey">{JOURNEY.map(([i, t, d]) => <li key={t}><span className="w-badge"><Icon3D name={i} size={76} /></span><h3>{t}</h3><p>{d}</p></li>)}</ol>
      </section>

      <section className="w-band">
        <div className="w-wrap w-split">
          <div><h2>Numbers you can defend in front of a buyer</h2><p>Every costing line shows its formula. A missing price stays missing and holds back the total, so nothing is quietly guessed. Old versions stay as they were.</p></div>
          <div className="w-calc" aria-label="Example costing calculation">
            <div><span>Body fabric</span><code>3 × (1 + 10%) kg × (5 + 1) ÷ 12</code><b>1.6500</b></div>
            <div><span>CM</span><code>12 per dozen ÷ 12</code><b>1.0000</b></div>
            <div><span>FOB per piece</span><code>2.65 ÷ (1 − 5% − 15%)</code><b>3.3125</b></div>
            <p>Example in USD: 5% commission, 15% profit.</p>
          </div>
        </div>
      </section>

      <section className="w-wrap w-sec">
        <h2>Everything else on the same table</h2>
        <ul className="w-more">{MORE.map(([i, t]) => <li key={t}><Icon3D name={i} size={52} /><span>{t}</span></li>)}</ul>
      </section>

      <section className="w-wrap w-end">
        <h2>AI drafts. You decide.</h2>
        <p>MerchAI never approves a costing, changes a specification or sends an email on its own.</p>
        <div className="flex justify-center">{enter}</div>
      </section>
      <footer className="w-wrap w-foot"><Logo size={28} /><span>Garments merchandising workspace</span></footer>
    </div>
  );
}
