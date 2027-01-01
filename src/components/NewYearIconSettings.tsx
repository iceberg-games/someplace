
"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { activeNewYearEvent, findNewYearItem } from "@/lib/new-year";
import { iconAsset } from "@/lib/personalization";
import { newYearRequest, type NewYearState } from "@/lib/new-year-client";

export function useNewYearCollection() {
  const [state, setState] = useState<NewYearState | null>(null);
  useEffect(() => {
    let live = true;
    newYearRequest().then(d => { if (live) setState(d); }).catch(() => {});
    const changed = (e: Event) => setState((e as CustomEvent<NewYearState>).detail);
    window.addEventListener("someplace-new-year", changed);
    return () => { live = false; window.removeEventListener("someplace-new-year", changed); };
  }, []);
  return state;
}

export function NewYearIconSettings({ selected, disabled, onSelect }: { selected: string; disabled: boolean; onSelect: (id: string) => void }) {
  const state = useNewYearCollection();
  const icons = (state?.owned ?? []).map(id => findNewYearItem(id)).filter(i => i !== undefined && i.slot === "icon");
  return <>
    {icons.map(i => i ? <button key={i.id} type="button" className={"app-icon-option" + (selected === i.id ? " selected" : "")} aria-pressed={selected === i.id} disabled={disabled} onClick={() => onSelect(i.id)}>
      <img src={iconAsset(i.id, 192)} alt="" width={72} height={72} />
      <span>{i.name} ({i.label})</span>
    </button> : null)}
  </>;
}

export function NewYearIconLink() {
  const state = useNewYearCollection();
  return state && (activeNewYearEvent(state.now) || state.owned.length) ? <Link href="/new-year">🎉 New Year limited app icons and banners</Link> : null;
}
