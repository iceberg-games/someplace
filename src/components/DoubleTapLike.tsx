"use client";

import { useRef, useState } from "react";

const HEART = [
  ".XX.XX.",
  "XXXXXXX",
  "XXXXXXX",
  ".XXXXX.",
  "..XXX..",
  "...X...",
];
const SPARK = ["..X..", "XXXXX", "..X.."];

function PixelArt({ rows, color }: { rows: string[]; color: string }) {
  const w = rows[0].length;
  return (
    <svg viewBox={`0 0 ${w} ${rows.length}`} width="100%" height="100%" shapeRendering="crispEdges" aria-hidden="true">
      {rows.flatMap((row, y) =>
        row.split("").map((c, x) => (c === "X" ? <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={color} /> : null)),
      )}
    </svg>
  );
}

/** Wraps post media: double-tap / double-click likes the post and bursts a pixel heart. */
export function DoubleTapLike({ onLike, children, className }: { onLike: () => void; children: React.ReactNode; className?: string }) {
  const lastTap = useRef(0);
  const [burst, setBurst] = useState(0);

  function trigger() {
    setBurst((b) => b + 1);
    onLike();
  }

  return (
    <div
      className={"dt-wrap" + (className ? " " + className : "")}
      onPointerUp={(event) => {
        if (event.pointerType === "mouse") return;
        const now = Date.now();
        if (now - lastTap.current < 320) {
          lastTap.current = 0;
          trigger();
        } else {
          lastTap.current = now;
        }
      }}
      onDoubleClick={(event) => {
        event.preventDefault();
        trigger();
      }}
    >
      {children}
      {burst > 0 ? (
        <span key={burst} className="dt-burst" aria-hidden="true" onAnimationEnd={() => setBurst(0)}>
          <span className="dt-heart"><PixelArt rows={HEART} color="#ff3b6b" /></span>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <span key={i} className={"dt-spark dt-spark-" + i}>
              <PixelArt rows={SPARK} color={["#ffd23f", "#3fd1ff", "#ff6bd6", "#7dff6b", "#ff9f3f", "#b98cff"][i]} />
            </span>
          ))}
        </span>
      ) : null}
    </div>
  );
}
