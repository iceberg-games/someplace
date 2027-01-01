
"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Shell } from "@/components/Shell";
import { Avatar } from "@/components/Avatar";
import { NewYearArt } from "@/components/NewYearArt";
import { NewYearScene } from "@/components/NewYearScene";
import { seasonalKey, NEW_YEAR_EVENTS, isNewYearActive, formatNewYearEnd } from "@/lib/new-year";
import { newYearRequest, type NewYearState } from "@/lib/new-year-client";

export default function NewYearPage() {
  const [state, setState] = useState<NewYearState | null>(null);
  const [offset, setOffset] = useState(0);
  const [now, setNow] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let live = true;
    newYearRequest().then((d) => {
      if (!live) return;
      setState(d); setOffset(d.now - Date.now()); setNow(d.now);
    }).catch((e) => { if (live) setMessage(e instanceof Error ? e.message : "Couldn't load the event."); });
    const changed = (e: Event) => setState((e as CustomEvent<NewYearState>).detail);
    window.addEventListener("someplace-new-year", changed);
    return () => { live = false; window.removeEventListener("someplace-new-year", changed); };
  }, []);

  useEffect(() => {
    if (!state) return;
    setNow(Date.now() + offset);
    const t = window.setInterval(() => setNow(Date.now() + offset), 1000);
    return () => window.clearInterval(t);
  }, [state, offset]);

  async function act(body: Record<string, unknown>, success: string) {
    setBusy(true); setMessage("");
    try {
      setState(await newYearRequest(body));
      setMessage(success);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Something went wrong.");
    } finally { setBusy(false); }
  }

  const events = Object.values(NEW_YEAR_EVENTS).sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt));
  return (
    <Shell>
      <div className="wrap ny-page">
        {!state && !message ? <p>Loading New Year collection...</p> : null}
        {message ? <p className="ny-message" role="status">{message}</p> : null}
        {state ? events.map((event) => {
          const active = isNewYearActive(event, now);
          const ended = now >= Date.parse(event.endsAt);
          const items = event.items.filter((i) => active || state.owned.includes(i.id));
          if (!active && !items.length) return null;
          const remaining = event.items.filter((i) => !state.owned.includes(i.id));
          return (
            <section key={seasonalKey(event)} className="ny-event" data-year={seasonalKey(event)}>
              <div className="ny-hero">
                <span className="ny-kicker">{event.kind === "birthday" ? "Founder's Birthday " + event.year : (event.year - 1) + " → " + event.year} · Limited-time collection</span>
                <h1>{active ? (event.kind === "birthday" ? "🎂 " : "🎆 ") + event.title : event.kind === "birthday" ? "🎂 Founder's Birthday " + event.year + " collection" : "⭐ New Year " + event.year + " collection"}</h1>
                <p>{active
                  ? "Claim these free cosmetics before " + formatNewYearEnd(event) + ". Everything you claim is yours forever!"
                  : (event.kind === "birthday" ? "These birthday cosmetics are yours forever. You can still wear or remove them anytime." : "These New Year cosmetics are yours forever. You can still wear or remove them anytime.")}</p>
                <div className="ny-hero-actions">
                  {active && !state.signedIn ? <>
                    <Link className="ny-button" href="/signup">Create an account</Link>
                    <Link className="ny-button ny-secondary" href="/login">Log in to claim</Link>
                  </> : null}
                  {active && state.signedIn && remaining.length > 0 ? (
                    <button className="ny-button" type="button" disabled={busy}
                      onClick={() => act({ action: "claim-all", year: seasonalKey(event) }, "Your whole " + (event.kind === "birthday" ? "birthday " : "New Year ") + event.year + " set is yours forever!")}>
                      Claim all {remaining.length === event.items.length ? event.items.length : "remaining"} items
                    </button>
                  ) : null}
                  {state.signedIn && state.username ? <Link className="ny-button ny-secondary" href={"/u/" + encodeURIComponent(state.username)}>View my profile</Link> : null}
                </div>
              </div>
              {ended && state.signedIn ? <p className="muted">The {event.year} event has ended.</p> : null}
              <div className="ny-grid">
                {items.map((item) => {
                  const owned = state.owned.includes(item.id);
                  const equipped = state.equipped[item.slot] === item.id;
                  return (
                    <article className={"ny-card" + (equipped ? " equipped" : "")} key={item.id} data-item={item.id}>
                      <div className="ny-preview">
                        {item.slot === "avatar" ? <Avatar preview size={84} frame="none" tester={false} overlay="none" src={null} /> : null}
                        <div className={item.slot === "avatar" ? "ny-preview-overlay" : "ny-preview-standalone"}>{item.slot === "banner" || item.slot === "icon" ? <NewYearScene item={item} compact /> : <NewYearArt item={item} />}</div>
                      </div>
                      <span className="ny-type">{item.slot === "avatar" ? "Avatar decoration" : item.slot === "frame" ? "Profile frame" : item.slot === "banner" ? "Profile banner" : item.slot === "icon" ? "App icon" : "Badge"} · {item.label}</span>
                      <h2>{item.name}</h2>
                      {!owned && active ? (
                        state.signedIn
                          ? <button type="button" className="ny-button" disabled={busy} onClick={() => act({ action: "claim", itemId: item.id }, item.name + " is yours forever!")}>Claim</button>
                          : <Link className="ny-button" href="/login">Log in to claim</Link>
                      ) : null}
                      {owned ? (
                        equipped
                          ? <button type="button" className="ny-button ny-secondary" disabled={busy} onClick={() => act({ action: "unequip", slot: item.slot }, item.name + " removed. It's still in your collection.")}>Equipped · Remove</button>
                          : <button type="button" className="ny-button ny-secondary" disabled={busy} onClick={() => act({ action: "equip", itemId: item.id }, "You're now wearing " + item.name + ".")}>Equip · Yours forever</button>
                      ) : null}
                    </article>
                  );
                })}
              </div>
              <p className="ny-note">App icons can also be changed in Settings. On iPhone, use Share → Add to Home Screen; if you already added Someplace, remove and re-add it to change the icon. </p>
              <p className="ny-note">New Year avatar decorations show in place of your usual avatar decoration. Remove one to show your usual decoration again. Return here anytime from your profile to manage your collection.</p>
            </section>
          );
        }) : null}
        {state && !events.some((e) => isNewYearActive(e, now) || e.items.some((i) => state.owned.includes(i.id))) ? (
          <div className="ny-hero"><h1>New Year collection</h1><p>There are no New Year cosmetics available to claim right now.</p><Link className="ny-button" href="/home">Go home</Link></div>
        ) : null}
      </div>
    </Shell>
  );
}
