
"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { seasonalKey, NEW_YEAR_EVENTS, activeNewYearEvent, isNewYearActive, formatNewYearEnd } from "@/lib/new-year";
import { newYearRequest, type NewYearState } from "@/lib/new-year-client";

export function NewYearBanner() {
  const pathname = usePathname();
  const router = useRouter();
  const [state, setState] = useState<NewYearState | null>(null);
  const [offset, setOffset] = useState(0);
  const [now, setNow] = useState<number | null>(null);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    const load = () => newYearRequest().then((d) => {
      if (!live) return;
      setState(d);
      setOffset(d.now - Date.now());
      setNow(d.now);
    }).catch(() => {});
    const hidden: string[] = [];
    for (const year of Object.keys(NEW_YEAR_EVENTS)) {
      try { if (localStorage.getItem("someplace-new-year-dismissed-" + year) === "1") hidden.push(year); } catch {}
    }
    setDismissed(hidden);
    void load();
    const changed = (e: Event) => setState((e as CustomEvent<NewYearState>).detail);
    window.addEventListener("someplace-new-year", changed);
    window.addEventListener("someplace-new-year-reload", load);
    return () => { live = false; window.removeEventListener("someplace-new-year", changed); window.removeEventListener("someplace-new-year-reload", load); };
  }, [pathname]);

  useEffect(() => {
    if (!state) return;
    const tick = () => setNow(Date.now() + offset);
    tick();
    const t = window.setInterval(tick, 1000);
    return () => window.clearInterval(t);
  }, [state, offset]);

  const event = now === null ? undefined : activeNewYearEvent(now);
  if (!event || !state) return null;
  const hide = dismissed.includes(String(seasonalKey(event)));
  const allClaimed = event.items.every((i) => state.owned.includes(i.id));
  const home = pathname === "/" || pathname === "/home";

  async function claim() {
    if (!event || !state || !isNewYearActive(event, Date.now() + offset)) return;
    if (!state.signedIn || allClaimed) { router.push("/new-year"); return; }
    setBusy(true); setError("");
    try {
      setState(await newYearRequest({ action: "claim-all", year: seasonalKey(event) }));
      router.push("/new-year");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't claim the items.");
    } finally { setBusy(false); }
  }

  return <>
    {!hide ? (
      <aside className={event.kind === "birthday" ? "ny-banner birthday-announcement" : "ny-banner"} aria-label={event.title}>
        <div className="ny-banner-inner">
          <div className="ny-banner-text">
            <strong>{event.kind === "birthday" ? "🎂 🎈 " : "🎆 "}{event.title}</strong>
            <span>{event.kind === "birthday" ? "Celebrate the founder’s birthday! " + (allClaimed ? "Your birthday cosmetics are yours forever!" : "Claim exclusive birthday cosmetics today, before " + formatNewYearEnd(event) + ".") : allClaimed ? "Your New Year cosmetics are yours forever!" : "Free limited-time cosmetics. Claim before " + formatNewYearEnd(event) + "."}</span>
            {error ? <span role="alert">{error}</span> : null}
          </div>
          <div className="ny-banner-actions">
            {allClaimed
              ? <Link className="ny-button" href="/new-year">My collection</Link>
              : state.signedIn
                ? <button type="button" className="ny-button ny-banner-claim" disabled={busy} onClick={claim}>{busy ? "Claiming..." : "Claim free set"}</button>
                : <Link className="ny-button ny-banner-claim" href="/new-year">Claim</Link>}
            <button type="button" className="ny-dismiss" aria-label={"Dismiss " + event.title} onClick={() => {
              try { localStorage.setItem("someplace-new-year-dismissed-" + seasonalKey(event), "1"); } catch {}
              setDismissed((d) => [...d, String(seasonalKey(event))]);
            }}>×</button>
          </div>
        </div>
      </aside>
    ) : null}
    {event.kind === "birthday" ? (
      <div className="birthday-site-decor" aria-hidden="true" data-testid="birthday-decorations">
        {["🎈","🎉","🎈","🎂","🎈","🎉","🎈","🎂"].map((emoji,i)=><span key={i} className="birthday-float" style={{left:i<4 ? "4px" : "auto",right:i<4 ? "auto" : "4px",top:(12+((i*17)%65))+"%",animationDelay:(-i*.7)+"s"}}>{emoji}</span>)}
        {Array.from({length:24},(_,i)=><i key={i} style={{left:((i*37)%100)+"%",background:event.colors[i%event.colors.length],animationDelay:(-((i*7)%12))+"s",animationDuration:(9+i%5)+"s"}}/>)}
      </div>
    ) : (
      <div className="ny-fireworks" aria-hidden="true" data-testid="new-year-fireworks">
        {[[12, 25], [82, 22], [50, 38], [28, 65], [88, 68]].map(([x, y], k) => (
          <div className="ny-burst" key={k} style={{ left: x + "%", top: y + "%", animationDelay: (-k * .65) + "s" }}>
            {Array.from({ length: 12 }, (_, i) => (
              <i key={i} style={{ transform: "rotate(" + i * 30 + "deg)", color: event.colors[(k + i % 2) % event.colors.length], animationDelay: (-k * .65) + "s" }} />
            ))}
          </div>
        ))}
      </div>
    )}
  </>;
}
