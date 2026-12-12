import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/brand";
import { Icon3D } from "@/components/icons3d";
import { Tilt } from "@/components/tilt";
import { ProductTabs } from "@/components/product-tabs";
import { OpenButton } from "@/components/open-button";
import { currentUser } from "@/lib/auth";
import { CALCULATORS } from "@/lib/calculators";
import { REPORTS } from "@/lib/reports";
import { TEMPLATES } from "@/lib/emails";
import "./welcome/welcome.css";

export const metadata: Metadata = { title: "Merchandising AI 360: the garments merchandising workspace" };

const JOURNEY = [
  ["doc", "Read the tech pack", "Specs, measurements and BOM entries, each with its source page, waiting for you to confirm."],
  ["coin", "Cost the style", "Fabric, trims, CM and commercial in saved versions. A manager approves; the buyer gets a quotation with no costs on it."],
  ["calendar", "Plan the order", "Import POs from Excel. A TNA calendar is counted back from shipment and samples are planned for you."],
  ["spool", "Book materials", `Requisitions are drafted from the approved costing or BOM. ${CALCULATORS.length} calculators show every step of consumption.`],
  ["tee", "Run production", "Daily output, AQL inspection and a health light for every order."],
  ["mail", "Ship and write", `Packing list, invoice, LC tracking and ${TEMPLATES.length} email templates. You read each email, then send it from your own mail.`],
] as const;
const AUTO = [
  ["TNA ticks itself", "A step is ticked only when a record proves it, such as a sample marked approved. Anything else stays open."],
  ["Drafts the bookings", "A confirmed order with no bookings gets draft requisitions with quantities and wastage, ready to check."],
  ["Catches price overruns", "If a booked price is above the costing, the dashboard shows the new margin before the money is spent."],
  ["Links the tech pack", "The order finds its tech pack by style and buyer, and warns when a newer version arrives after approval."],
  ["Writes the morning briefing", "AI summarises the day's risks from your records. It is a draft you can edit."],
  ["Chases for you", "Follow-up emails to buyers and suppliers are written from recorded facts. You send them."],
] as const;
const WHO = [
  ["Merchandisers", "A morning list of what to do first, one-click follow-ups, and drafts for emails and reviews. You press send, not the system."],
  ["Merchandising managers", "Red, amber and on-track orders at a glance, costings waiting for approval, and a record of who changed what."],
  ["Costing and sourcing", "Versioned costings, margin checks, supplier quotations and a calculator for every consumption question."],
] as const;
const FAQ = [
  ["Can the AI approve a costing or send an email?", "No. It reads records and writes drafts. A person approves costings, confirms specifications and sends every email from their own mail program."],
  ["Is the demo workspace private?", "No. The no-password workspace is shared, so other visitors can see what is in it. Do not enter real buyer or price data there."],
  ["Does it work on a phone?", "Yes. On a phone the menu moves to the bottom and the morning list, orders and costing fit the screen."],
  ["Where do the dates and ticks in the TNA come from?", "Dates are counted back from the shipment date. A step is ticked only when a record proves it, such as an approved sample. Everything else stays open for you."],
  ["Can I bring my existing orders and costings?", "Yes. Orders can be imported from an Excel file, and costing lines can be filled from an Excel template. Any row with a problem is reported instead of being guessed."],
  ["Who can see what is changed?", "Every critical change is written to an audit log with who made it and when. Each organization's data is kept apart from the others."],
] as const;
const MORE = [["chart", "Live dashboard"], ["box", "Fabric and trims"], ["doc", "Documents with versions"], ["calendar", "Sample approvals"], ["tee", "Size breakdown"], ["spark", `AI copilot and ${Object.keys(REPORTS).length} reports`]] as const;

export default async function HomePage() {
  const signedIn = !!(await currentUser());
  const enter = signedIn ? <Link href="/dashboard" className="w-btn w-gold">Open your dashboard</Link> : <OpenButton className="w-btn w-gold">Open the app, no password</OpenButton>;
  return (
    <div className="w">
      <div className="w-hero">
        <svg className="w-thread" viewBox="0 0 1200 600" preserveAspectRatio="none" aria-hidden="true"><path d="M-20 520 C 220 300, 420 640, 640 420 S 980 120, 1220 260" /><circle cx="1220" cy="260" r="6" /></svg>
        <header className="w-nav w-wrap">
          <Link href="/" aria-label="Merchandising AI 360 home"><Logo size={40} /></Link>
          <nav aria-label="Page sections" className="w-links"><a href="#journey">How it works</a><a href="#desk">Your desk</a><a href="#automation">Automation</a><a href="#costing">Costing</a></nav>
          <div className="w-navend"><Link href={signedIn ? "/dashboard" : "/login"} className="w-btn w-ghost">{signedIn ? "Dashboard" : "Sign in"}</Link></div>
        </header>
        <div className="w-wrap w-top">
          <div className="w-copy">
            <p className="w-kicker">For Bangladesh RMG teams</p>
            <h1>From tech pack to shipment, on one table.</h1>
            <p>The merchandising workspace for Bangladesh garment teams: tech pack, costing, TNA, samples, production, shipping and buyer email, kept together for every style. Most of the tracking runs itself.</p>
            <div className="w-actions">{enter}<a href="#journey" className="w-btn w-ghost">See how an order moves</a></div>
            <ul className="w-proof"><li>No password to try it</li><li>AI drafts, you decide</li><li>Every change is logged</li></ul>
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
              <aside className="w-today" aria-label="Example of the morning list">
                <p>Today <span>Sample figures</span></p>
                <ul><li><i className="r" />Fabric booking is 3 days late</li><li><i className="a" />Sample approval due Friday</li><li><i className="g" />Costing approved, margin 12%</li></ul>
              </aside>
              <span className="w-float f1"><Icon3D name="spool" size={104} /></span>
              <span className="w-float f2"><Icon3D name="coin" size={96} /></span>
              <span className="w-float f4"><Icon3D name="mail" size={84} /></span>
            </div>
          </Tilt>
        </div>
      </div>

      <ul className="w-wrap w-facts" aria-label="What is inside">
        {([[CALCULATORS.length, "consumption calculators"], [TEMPLATES.length, "email templates"], [Object.keys(REPORTS).length, "reports"], [JOURNEY.length, "steps from tech pack to shipment"]] as const).map(([n, l]) => <li key={l}><b>{n}</b><span>{l}</span></li>)}
      </ul>

      <section id="journey" className="w-wrap w-sec">
        <h2>One order, followed all the way through</h2>
        <ol className="w-journey">{JOURNEY.map(([i, t, d], n) => <li key={t}><span className="w-badge"><Icon3D name={i} size={72} /><em>{n + 1}</em></span><h3>{t}</h3><p>{d}</p></li>)}</ol>
      </section>

      <section id="desk" className="w-wrap w-sec">
        <h2>Open it in the morning and know what to do first</h2>
        <p className="w-lead">One list of what is urgent, what is waiting for a decision, and which orders are red, amber or on track. It updates itself while you work, on a laptop or a phone.</p>
        <div className="w-shots">
          <ProductTabs />
          <figure className="w-phone"><img src="/shots/dashboard-phone.webp" width="390" height="844" alt="The same dashboard on a phone, with a bottom menu" loading="lazy" /></figure>
        </div>
        <p className="w-note">Screenshots use sample data from a fictional company. Not every screen is shown here.</p>
      </section>

      <section id="automation" className="w-wrap w-sec w-auto">
        <h2>Quiet work, done for you</h2>
        <p className="w-lead">The routine tracking runs by itself and shows you only what needs a person.</p>
        <ul className="w-cards">{AUTO.map(([t, d]) => <li key={t}><h3>{t}</h3><p>{d}</p></li>)}</ul>
        <p className="w-rule"><b>Never on its own:</b> approving a costing, changing a specification, submitting an order or sending an email.</p>
      </section>

      <section className="w-wrap w-sec" aria-labelledby="who">
        <h2 id="who">Made for the people who run the order</h2>
        <ul className="w-cards">{WHO.map(([t, d]) => <li key={t}><h3>{t}</h3><p>{d}</p></li>)}</ul>
      </section>

      <section id="costing" className="w-band">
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
        <ul className="w-more">{MORE.map(([i, t]) => <li key={t}><Icon3D name={i} size={46} /><span>{t}</span></li>)}</ul>
      </section>

      <section className="w-wrap w-sec" aria-labelledby="faq">
        <h2 id="faq">Questions people ask first</h2>
        <div className="w-faq">{FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
      </section>

      <section className="w-wrap w-end">
        <h2>AI drafts. You decide.</h2>
        <p>Open the shared demo workspace and look around. Other visitors can see it, so do not enter private data.</p>
        <div className="flex justify-center">{enter}</div>
      </section>
      <footer className="w-wrap w-foot"><Logo size={28} /><span>Garments merchandising workspace</span><nav aria-label="Footer"><a href="#journey">How it works</a><Link href={signedIn ? "/dashboard" : "/login"}>{signedIn ? "Dashboard" : "Sign in"}</Link></nav></footer>
    </div>
  );
}
