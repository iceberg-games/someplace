
"use client";
import type { NewYearItem } from "@/lib/new-year";

export function BirthdayCake({ x = 0, y = 0, scale = 1 }: { x?: number; y?: number; scale?: number }) {
  return <g transform={'translate(' + x + ' ' + y + ') scale(' + scale + ')'}>
    <path d="M30 21 C24 15 30 10 30 7 C36 14 36 18 30 21Z" fill="#ffe066" className="ny-twinkle" />
    <path d="M50 18 C44 12 50 7 50 4 C56 11 56 15 50 18Z" fill="#ffe066" className="ny-twinkle" />
    <path d="M70 21 C64 15 70 10 70 7 C76 14 76 18 70 21Z" fill="#ffe066" className="ny-twinkle" />
    <path d="M30 23V34 M50 20V34 M70 23V34" stroke="#fff8ec" strokeWidth="5" strokeLinecap="round" />
    <rect x="16" y="33" width="68" height="40" rx="7" fill="#ff8bc4" stroke="#fff0f7" strokeWidth="2" />
    <path d="M16 47V40Q16 32 25 32H75Q84 32 84 40V47Q78 55 73 45Q67 57 60 46Q52 58 45 46Q37 57 31 46Q23 56 16 47Z" fill="#fff8ec" />
    <path d="M17 61H83" stroke="#b69cff" strokeWidth="6" />
    <ellipse cx="50" cy="74" rx="44" ry="6" fill="#7dd3fc" />
    <g fill="#ffe066"><circle cx="28" cy="53" r="2"/><circle cx="51" cy="54" r="2"/><circle cx="73" cy="53" r="2"/></g>
  </g>;
}

function Balloon({ x, y, color, r = 12 }: { x: number; y: number; color: string; r?: number }) {
  return <g className="ny-bob">
    <path d={'M' + x + ' ' + (y + r * 1.2) + ' Q' + (x - 6) + ' ' + (y + r * 2) + ' ' + (x + 2) + ' ' + (y + r * 2.8)} fill="none" stroke="#fff4dc" strokeWidth="1.5" />
    <ellipse cx={x} cy={y} rx={r} ry={r * 1.2} fill={color} stroke="#fff8ec" strokeWidth="1.5" />
    <path d={'M' + x + ' ' + (y + r * 1.1) + ' l-3 5 h6Z'} fill={color} />
    <ellipse cx={x - r * .35} cy={y - r * .4} rx={r * .18} ry={r * .35} fill="#ffffffb3" />
  </g>;
}

export function BirthdayArt({ item }: { item: NewYearItem }) {
  const colors = ["#ff8bc4", "#ffe066", "#7dd3fc", "#b69cff", "#86efac"];
  return <svg className="ny-art" data-new-year={item.id} viewBox="0 0 120 120" aria-hidden="true" focusable="false" overflow="visible">
    {item.art === "birthday-balloons" ? <>
      <rect x="19" y="19" width="82" height="82" rx="18" fill="none" stroke="#ff8bc4" strokeWidth="3" strokeDasharray="5 3" />
      <Balloon x={18} y={28} color={colors[0]} r={12} />
      <Balloon x={37} y={15} color={colors[1]} r={10} />
      <Balloon x={99} y={28} color={colors[2]} r={13} />
      <Balloon x={81} y={14} color={colors[3]} r={10} />
      <Balloon x={12} y={73} color={colors[4]} r={8} />
      <Balloon x={108} y={73} color={colors[0]} r={8} />
    </> : item.art === "birthday-frame" ? <>
      <rect x="5" y="22" width="110" height="92" rx="14" fill="#35245e" stroke="#ff8bc4" strokeWidth="6" />
      <path d="M8 31Q8 23 18 23H102Q112 23 112 31V38Q105 48 98 37Q90 49 81 37Q72 49 62 37Q53 49 44 37Q35 49 26 37Q17 48 8 38Z" fill="#fff8ec" />
      <circle cx="60" cy="57" r="11" fill="#fff8ec" />
      <path d="M40 84Q43 69 60 70Q77 69 80 84Z" fill="#fff8ec" />
      <BirthdayCake x={36} y={-2} scale={.48} />
      <g fill="#ffe066"><circle cx="15" cy="62" r="3"/><circle cx="105" cy="72" r="3"/><circle cx="15" cy="91" r="3"/><circle cx="105" cy="98" r="3"/></g>
    </> : <>
      <path d="M37 73L28 116L48 106L60 118L72 105L92 116L82 72Z" fill="#8b5cf6" />
      <circle cx="60" cy="53" r="47" fill="#ffe066" stroke="#fff8ec" strokeWidth="3" />
      <circle cx="60" cy="53" r="40" fill="#35245e" stroke="#ff8bc4" strokeWidth="3" />
      <BirthdayCake x={29} y={15} scale={.62} />
      <text x="60" y="83" textAnchor="middle" fontSize="17" fontWeight="900" fill="#fff8ec">{item.year}</text>
    </>}
    <rect x="5" y="99" width="110" height="19" rx="8" fill="#28204f" stroke="#ffe066" strokeWidth="1.5" />
    <text x="60" y="111.5" textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#fff8ec">{item.label}</text>
  </svg>;
}

export function BirthdayBanner({ item, compact = false }: { item: NewYearItem; compact?: boolean }) {
  return <svg className={compact ? "ny-scene ny-scene-compact" : "ny-scene"} viewBox="0 0 1200 320" preserveAspectRatio="xMidYMid meet" role="img" aria-label={item.label} data-profile-banner={item.id} style={{ background: "linear-gradient(120deg,#56276f,#a13d83 50%,#294b8c)" }}>
    <g className="ny-scene-confetti">
      {Array.from({ length: 45 }, (_, i) => <rect key={i} x={(i * 173 + 30) % 1200} y={(i * 67 + 15) % 300} width="9" height="16" rx="2" fill={["#ff8bc4","#ffe066","#7dd3fc","#b69cff","#86efac"][i % 5]} transform={'rotate(' + (i * 37 % 180) + ' ' + ((i * 173 + 30) % 1200) + ' ' + ((i * 67 + 15) % 300) + ')'} />)}
    </g>
    <g transform="translate(440 0)">
      <Balloon x={-310} y={90} color="#ff8bc4" r={38} />
      <Balloon x={-220} y={65} color="#7dd3fc" r={32} />
      <Balloon x={-350} y={190} color="#ffe066" r={28} />
    </g>
    <BirthdayCake x={850} y={45} scale={2.5} />
    <text x="600" y="140" textAnchor="middle" fontFamily="Arial, sans-serif" fontSize="65" fontWeight="900" fill="#fff8ec" stroke="#35245e" strokeWidth="4" paintOrder="stroke">Happy Birthday!</text>
    <rect x="365" y="175" width="470" height="62" rx="31" fill="#35245e" stroke="#ffe066" strokeWidth="2" />
    <text x="600" y="217" textAnchor="middle" fontFamily="Arial, sans-serif" fontSize="32" fontWeight="800" fill="#ffe066">{item.label}</text>
  </svg>;
}
