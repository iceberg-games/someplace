"use client";

import { useEffect, useState } from "react";

export type GifChoice = { url: string; preview: string; source: string; title: string };

export function GifPicker({ onPick }: { onPick: (gif: GifChoice) => void }) {
  const [q, setQ] = useState("");
  const [note, setNote] = useState("");
  const [items, setItems] = useState<GifChoice[]>([]);

  useEffect(() => {
    const handle = setTimeout(() => {
      fetch(`/api/gifs?q=${encodeURIComponent(q)}`)
        .then((res) => res.json())
        .then((data) => {
          setNote(data.note ?? "");
          setItems(data.items ?? []);
        })
        .catch(() => setNote("Couldn't load GIFs. Check your connection and try again."));
    }, 200);
    return () => clearTimeout(handle);
  }, [q]);

  return (
    <div className="stack">
      <input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Search GIFs" />
      <p className="muted">{note}</p>
      <p className="muted">Search words are sent to the GIF provider when live search is on.</p>
      <div className="gifgrid">
        {items.map((item) => (
          <button key={item.url} type="button" onClick={() => onPick(item)} aria-label={item.title}>
            <img src={item.preview} alt={item.title} />
          </button>
        ))}
      </div>
    </div>
  );
}
