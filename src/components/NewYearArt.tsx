
"use client";
import type { ReactNode } from "react";
import { BirthdayArt } from "./BirthdayArt";
import { NEW_YEAR_EVENTS, findNewYearItem, type NewYearItem } from "@/lib/new-year";

function star(x: number, y: number, r: number): string {
  const p: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const d = i % 2 === 0 ? r : r * 0.45;
    p.push((x + Math.cos(a) * d).toFixed(2) + "," + (y + Math.sin(a) * d).toFixed(2));
  }
  return p.join(" ");
}

export function NewYearArt({ item: value, label = true }: { item: string | NewYearItem; label?: boolean }) {
  const item = typeof value === "string" ? findNewYearItem(value) : value;
  if (!item) return null;
  if (item.art.startsWith("birthday-")) return <BirthdayArt item={item} />;
  const c = NEW_YEAR_EVENTS[String(item.year)]?.colors ?? ["#ffd166", "#ff6eb4", "#6ee7ff", "#a78bfa", "#7bed9f"];
  let content: ReactNode = null;
  if (item.art === "firework") {
    const bursts = [[20, 23, 18, 0], [99, 22, 18, 1], [105, 72, 12, 2], [14, 73, 12, 3]];
    content = <>
      <rect x="19" y="19" width="82" height="82" rx="18" fill="none" stroke={c[0]} strokeWidth="2.5" />
      {bursts.map(([x, y, r, k]) => (
        <g key={k} className="ny-twinkle" style={{ animationDelay: (-k * 0.4) + "s" }}>
          {Array.from({ length: 12 }, (_, i) => {
            const a = i * Math.PI / 6;
            return <g key={i}>
              <line x1={x + Math.cos(a) * r * .3} y1={y + Math.sin(a) * r * .3} x2={x + Math.cos(a) * r * .8} y2={y + Math.sin(a) * r * .8} stroke={c[(k + i % 2) % c.length]} strokeWidth="2.6" strokeLinecap="round" />
              <circle cx={x + Math.cos(a) * r} cy={y + Math.sin(a) * r} r="1.7" fill={c[k % c.length]} />
            </g>;
          })}
          <circle cx={x} cy={y} r="3" fill="#fff8dc" />
        </g>
      ))}
    </>;
  } else if (item.art === "confetti") {
    content = <>
      <circle cx="60" cy="59" r="46" fill="none" stroke={c[3]} strokeWidth="3" strokeDasharray="5 4" />
      <g className="ny-ring">
        {Array.from({ length: 24 }, (_, i) => {
          const a = i * Math.PI * 2 / 24;
          const r = i % 2 ? 43 : 53;
          const x = 60 + Math.cos(a) * r, y = 59 + Math.sin(a) * r;
          return i % 3 === 0
            ? <circle key={i} cx={x} cy={y} r="2.8" fill={c[i % c.length]} />
            : <rect key={i} x={x - 2} y={y - 4} width="4" height="8" rx="1" fill={c[i % c.length]} transform={"rotate(" + (i * 47) + " " + x + " " + y + ")"} />;
        })}
      </g>
    </>;
  } else if (item.art === "hat") {
    content = <>
      <rect x="19" y="19" width="82" height="82" rx="18" fill="none" stroke={c[1]} strokeWidth="3" />
      <g className="ny-bob" transform="rotate(-12 60 20)">
        <path d="M38 29 L61 -1 L83 28 Q61 38 38 29Z" fill="#7c3aed" stroke="#ffe08a" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M52 11 L70 12 L74 18 L48 17Z M44 23 L79 23 L82 28 L40 28Z" fill="#ff6eb4" />
        <polygon points={star(61, 20, 4)} fill="#fff" />
        <circle cx="61" cy="2" r="5" fill="#6ee7ff" stroke="#fff" strokeWidth="1.5" />
      </g>
      <g className="ny-twinkle"><polygon points={star(12, 35, 8)} fill={c[0]} /><polygon points={star(107, 43, 9)} fill={c[2]} /></g>
      <rect x="8" y="62" width="5" height="10" rx="1" fill={c[4]} transform="rotate(25 10 67)" />
      <circle cx="109" cy="70" r="4" fill={c[1]} />
    </>;
  } else if (item.art === "crown" || item.art === "badge") {
    if (item.art === "badge") {
      content = <g>
        <path d="M38 65 L29 113 L48 103 L60 115 L70 100 L90 113 L81 65Z" fill="#7c3aed" stroke="#c4b5fd" strokeWidth="2" />
        <circle cx="60" cy="55" r="43" fill="#ffd166" stroke="#fff3b0" strokeWidth="4" />
        <circle cx="60" cy="55" r="34" fill="#29204f" stroke="#e9a825" strokeWidth="3" />
        <polygon points={star(60, 35, 12)} fill="#ffd166" />
        <text x="60" y="59" textAnchor="middle" fontSize="12" fontWeight="800" fill="#fff">NEW YEAR</text>
        <text x="60" y="78" textAnchor="middle" fontSize="20" fontWeight="900" fill="#ffd166">{item.year}</text>
      </g>;
    } else {
      content = <>
        <rect className="ny-glow" x="18" y="18" width="84" height="84" rx="18" fill="none" stroke="#ffd166" strokeWidth="4" />
        <g className="ny-glow ny-bob">
          <path d="M28 34 L23 8 L43 19 L60 1 L77 19 L97 8 L92 34Z" fill="#ffc93c" stroke="#fff4b8" strokeWidth="2.5" strokeLinejoin="round" />
          <circle cx="23" cy="7" r="3.5" fill="#ff6eb4" /><circle cx="60" cy="3" r="3.5" fill="#6ee7ff" /><circle cx="97" cy="7" r="3.5" fill="#ff6eb4" />
          <path d="M29 30 H91" stroke="#a855f7" strokeWidth="5" />
          <text x="60" y="25" textAnchor="middle" fontSize="16" fontWeight="900" fill="#42236e">{item.year}</text>
        </g>
        <g className="ny-twinkle"><polygon points={star(12, 52, 8)} fill="#ffe58a" /><polygon points={star(108, 52, 8)} fill="#ffe58a" /></g>
      </>;
    }
  } else if (item.art === "clock") {
    content = <>
      <rect x="19" y="19" width="82" height="82" rx="18" fill="none" stroke={c[2]} strokeWidth="3" />
      <g className="ny-twinkle"><polygon points={star(12, 25, 9)} fill={c[0]} /><polygon points={star(14, 82, 6)} fill={c[1]} /></g>
      <g>
        <path d="M81 10 Q83 -1 91 6Z M105 6 Q114 -1 113 12Z" fill="#ffd166" />
        <rect x="95" y="0" width="5" height="6" rx="1" fill="#ffd166" />
        <circle cx="97" cy="27" r="21" fill="#ffd166" stroke="#fff4c2" strokeWidth="2" />
        <circle cx="97" cy="27" r="17" fill="#fff8ec" stroke="#5b3b88" strokeWidth="1.5" />
        {Array.from({ length: 12 }, (_, i) => {
          const a = i * Math.PI / 6;
          return <circle key={i} cx={97 + Math.sin(a) * 13.5} cy={27 - Math.cos(a) * 13.5} r={i % 3 === 0 ? 1.5 : .9} fill="#29204f" />;
        })}
        <g className="ny-clock-hand"><line x1="97" y1="27" x2="97" y2="16" stroke="#29204f" strokeWidth="2.3" strokeLinecap="round" /></g>
        <line x1="97" y1="29" x2="95.5" y2="18" stroke="#e0458e" strokeWidth="2.8" strokeLinecap="round" />
        <circle cx="97" cy="27" r="2" fill="#29204f" />
      </g>
      <g fill="none" stroke={c[0]} strokeWidth="2" strokeLinecap="round" className="ny-twinkle"><path d="M69 15 Q65 27 69 38 M63 12 Q57 27 63 41" /></g>
      {label ? <text x="16" y="58" textAnchor="middle" fontSize="9" fontWeight="800" fill="#fff8ec" stroke="#29204f" strokeWidth="2.5" paintOrder="stroke">12</text> : null}
    </>;
  } else if (item.art === "sparkler") {
    content = <>
      <rect x="19" y="19" width="82" height="82" rx="18" fill="none" stroke="#ffca62" strokeWidth="2.5" strokeDasharray="2 5" strokeLinecap="round" />
      <path d="M112 90 L97 29" stroke="#4b4560" strokeWidth="6" strokeLinecap="round" />
      <path d="M112 90 L97 29" stroke="#e8e5f2" strokeWidth="3" strokeLinecap="round" />
      <path d="M8 87 L20 46" stroke="#4b4560" strokeWidth="6" strokeLinecap="round" />
      <path d="M8 87 L20 46" stroke="#e8e5f2" strokeWidth="3" strokeLinecap="round" />
      {[[97, 27, 20], [21, 44, 15]].map(([x, y, r], k) => (
        <g key={k} className="ny-spark" style={{ animationDelay: (-k * .3) + "s" }}>
          {Array.from({ length: 16 }, (_, i) => {
            const a = i * Math.PI / 8 + k;
            const d = i % 2 ? r * .55 : r;
            return <line key={i} x1={x + Math.cos(a) * 3} y1={y + Math.sin(a) * 3} x2={x + Math.cos(a) * d} y2={y + Math.sin(a) * d} stroke={i % 3 === 0 ? "#fff" : c[i % 3 === 1 ? 0 : 2]} strokeWidth={i % 2 ? 1.5 : 2.3} strokeLinecap="round" />;
          })}
          <circle cx={x} cy={y} r="5" fill="#fff9d6" />
        </g>
      ))}
    </>;
  } else if (item.art === "frame") {
    content = <g>
      <rect x="4" y="5" width="112" height="108" rx="14" fill="#241b49" stroke="#ffd166" strokeWidth="5" />
      <rect x="12" y="13" width="96" height="92" rx="9" fill="none" stroke="#ff6eb4" strokeWidth="2" />
      <rect x="24" y="27" width="72" height="48" rx="10" fill="#4c3b85" />
      <circle cx="60" cy="42" r="10" fill="#fff8ec" />
      <path d="M42 68 Q44 52 60 53 Q76 52 78 68Z" fill="#fff8ec" />
      <rect x="10" y="82" width="100" height="22" rx="6" fill="#17112f" stroke="#ffd166" strokeWidth="1.5" />
      <text x="60" y="97" textAnchor="middle" fontSize="13" fontWeight="800" fill="#ffe58a">{item.year - 1} → {item.year}</text>
      <polygon points={star(15, 15, 8)} fill="#6ee7ff" /><polygon points={star(105, 15, 8)} fill="#ff6eb4" />
    </g>;
  }
  return (
    <svg className="ny-art" data-new-year={item.id} viewBox="0 0 120 120" aria-hidden="true" focusable="false" overflow="visible">
      {content}
      {item.slot === "avatar" ? (
        <g>
          <rect x="29" y="101" width="62" height="17" rx="8.5" fill="#21183f" stroke={c[0]} strokeWidth="1.8" />
          <text x="60" y="113.5" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#fff8dc">{"NY " + item.year}</text>
        </g>
      ) : null}
    </svg>
  );
}
