"use client";

import Link from "next/link";

const SPLIT_RE = /((?:^|[^a-zA-Z0-9_@/])@[a-zA-Z0-9_]{3,20}(?![a-zA-Z0-9_]))/g;

/** Renders text with @mentions turned into profile links. */
export function MentionText({ text }: { text: string }) {
  const parts = text.split(SPLIT_RE);
  return (
    <>
      {parts.map((part, i) => {
        const m = part.match(/^(.*?)@([a-zA-Z0-9_]{3,20})$/);
        if (!m || i % 2 === 0) return <span key={i}>{part}</span>;
        return (
          <span key={i}>
            {m[1]}
            <Link className="mention-link" href={`/u/${m[2].toLowerCase()}`} onClick={(e) => e.stopPropagation()}>
              @{m[2]}
            </Link>
          </span>
        );
      })}
    </>
  );
}
