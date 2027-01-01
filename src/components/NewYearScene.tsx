
"use client";
import { useId } from "react";
import { BirthdayBanner } from "./BirthdayArt";
import type { NewYearItem } from "@/lib/new-year";

export function NewYearScene({ item, compact = false }: { item: NewYearItem; compact?: boolean }) {
  const uid = useId().replace(/:/g, "");
  if (item.slot === "icon") {
    return (
      <div className={compact ? "ny-icon-scene" : "ny-icon-art"}>
        <img src={"/app-icons/" + item.id + "-192.png"} alt={item.label + " app icon"} width={144} height={144} />
      </div>
    );
  }
  if (item.art === "birthday-banner") return <BirthdayBanner item={item} compact={compact} />;
  const city = item.art === "banner-city";
  const colors = city ? ["#ffe58a", "#ff8ac4", "#8be9fd", "#c4b5fd"] : ["#ffd166", "#ff6eb4", "#6ee7ff", "#7bed9f"];
  return (
    <svg className={compact ? "ny-scene ny-scene-compact" : "ny-scene"} viewBox="0 0 1200 320" preserveAspectRatio="xMidYMid slice" role="img" aria-label={"Animated New Year banner, " + item.label} data-profile-banner={item.id}>
      <defs>
        <linearGradient id={"sky-" + uid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={city ? "#101a46" : "#17113f"} />
          <stop offset="1" stopColor={city ? "#8d3c86" : "#164b83"} />
        </linearGradient>
      </defs>
      <rect width="1200" height="320" fill={"url(#sky-" + uid + ")"} />
      {Array.from({ length: 35 }, (_, i) => <circle key={i} cx={(i * 173 + 29) % 1200} cy={(i * 47 + 13) % 270} r={i % 3 === 0 ? 2 : 1.2} fill="#fff" opacity=".6" />)}
      {[[180, 110, 85], [390, 70, 52], [820, 80, 62], [1020, 130, 95], [600, 45, 35]].map(([x, y, r], k) => (
        <g key={k} className="ny-scene-burst" style={{ animationDelay: (-k * .7) + "s" }}>
          {Array.from({ length: 16 }, (_, i) => {
            const a = i * Math.PI / 8;
            return <g key={i}>
              <line x1={x + Math.cos(a) * r * .35} y1={y + Math.sin(a) * r * .35} x2={x + Math.cos(a) * r * .85} y2={y + Math.sin(a) * r * .85} stroke={colors[k % colors.length]} strokeWidth="4" strokeLinecap="round" />
              <circle cx={x + Math.cos(a) * r} cy={y + Math.sin(a) * r} r="3.5" fill={colors[(k + 1) % colors.length]} />
            </g>;
          })}
        </g>
      ))}
      {city ? <g fill="#171536">
        {Array.from({ length: 24 }, (_, i) => {
          const h = 45 + ((i * 37) % 110);
          return <g key={i}>
            <rect x={i * 50} y={320 - h} width="46" height={h} />
            {Array.from({ length: 3 }, (_, j) => <rect key={j} x={i * 50 + 12} y={320 - h + 12 + j * 18} width="8" height="8" fill={j % 2 ? "#ffd166" : "#7dd3fc"} opacity=".75" />)}
          </g>;
        })}
      </g> : <path d="M0 290 Q300 220 600 285 T1200 265 V320 H0Z" fill="#101333" />}
      <g className="ny-scene-title" textAnchor="middle" fontFamily="Arial, sans-serif" fontWeight="900">
        <text x="600" y="133" fontSize="104" fill="#ffe58a" stroke="#21163f" strokeWidth="7" paintOrder="stroke">{item.year}</text>
        <rect x="435" y="160" width="330" height="58" rx="29" fill="#21163f" stroke="#ffd166" strokeWidth="2" />
        <text x="600" y="201" fontSize="34" fill="#fff8ec">{item.label}</text>
      </g>
      <g className="ny-scene-confetti">
        {Array.from({ length: 18 }, (_, i) => <rect key={i} x={(i * 211 + 70) % 1200} y={(i * 61 + 20) % 280} width="7" height="14" rx="2" fill={colors[i % colors.length]} transform={"rotate(" + (i * 39 % 90) + " " + ((i * 211 + 70) % 1200) + " " + ((i * 61 + 20) % 280) + ")"} />)}
      </g>
    </svg>
  );
}
