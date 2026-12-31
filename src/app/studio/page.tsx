"use client";

import { useEffect, useState } from "react";
import { Shell } from "@/components/Shell";
import { api, applyTheme } from "@/lib/client";
import { paletteFromImage } from "@/lib/palette";
import { CURATED_STYLES, DEFAULT_SECTIONS, FONT_CHOICES, sanitizeTheme, themeCss, type Theme } from "@/lib/theme";

type Profile = {
  displayName: string;
  bio: string;
  tickerText: string;
  tickerSpeed: number;
  tickerColor: string;
  tickerFont: string;
  theme: Theme;
  savedStyles: Theme[];
  applyThemeToApp: boolean;
  sections: { id: string; label: string; visible: boolean }[];
  topFriends: { username: string }[];
  layout: string;
};

export default function StudioPage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [theme, setTheme] = useState<Theme>(CURATED_STYLES[0]);
  const [sections, setSections] = useState(DEFAULT_SECTIONS);
  const [saved, setSaved] = useState<Theme[]>([]);
  const [message, setMessage] = useState("");

  useEffect(() => {
    api("/api/me").then((data) => {
      if (!data.profile) {
        window.location.href = "/login";
        return;
      }
      setProfile(data.profile);
      setTheme(sanitizeTheme(data.profile.theme));
      setSections(data.profile.sections?.length ? data.profile.sections : DEFAULT_SECTIONS);
      setSaved(data.profile.savedStyles ?? []);
    });
  }, []);

  useEffect(() => { applyTheme(themeCss(theme)); }, [theme]);

  if (!profile) return <Shell><p className="muted">Loading</p></Shell>;

  function setColor(key: keyof Theme, value: string) {
    setTheme((current) => sanitizeTheme({ ...current, [key]: value, id: "custom", name: current.name === "Midnight" ? "Custom" : current.name }));
  }

  return (
    <Shell>
      <form className="stack" onSubmit={async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        form.set("theme", JSON.stringify(theme));
        form.set("sections", JSON.stringify(sections));
        form.set("savedStyles", JSON.stringify(saved));
        form.set("applyThemeToApp", form.get("applyThemeToApp") ? "true" : "false");
        const friends = String(form.get("topFriends") ?? "").split(",").map((item) => item.trim()).filter(Boolean);
        form.set("topFriends", JSON.stringify(friends));
        const response = await fetch("/api/profile", { method: "POST", body: form, credentials: "same-origin" });
        const payload = await response.json().catch(() => ({}));
        setMessage(response.ok ? "Saved." : payload.error || "Something went wrong");
      }}>
        <h2>Your style</h2>
        <div className="card stack">
          <strong>Curated styles</strong>
          <div className="row">
            {CURATED_STYLES.map((style) => (
              <button key={style.id} className="btn" type="button" onClick={() => setTheme(style)}>{style.name}</button>
            ))}
            {saved.map((style) => (
              <button key={style.name + style.background} className="btn" type="button" onClick={() => setTheme(style)}>{style.name}</button>
            ))}
          </div>
        </div>
        <div className="card stack">
          <strong>Build a style</strong>
          {(["background", "surface", "text", "accent", "button", "border"] as const).map((key) => (
            <label key={key} className="row">{key}
              <input type="color" value={theme[key]} onChange={(event) => setColor(key, event.target.value)} />
            </label>
          ))}
          <label>Interface font
            <select value={theme.fontUi} onChange={(event) => setTheme(sanitizeTheme({ ...theme, fontUi: event.target.value }))}>
              {FONT_CHOICES.map((font) => <option key={font.id} value={font.id}>{font.label}</option>)}
            </select>
          </label>
          <label>Display font
            <select value={theme.fontDisplay} onChange={(event) => setTheme(sanitizeTheme({ ...theme, fontDisplay: event.target.value }))}>
              {FONT_CHOICES.map((font) => <option key={font.id} value={font.id}>{font.label}</option>)}
            </select>
          </label>
          <label>Corner roundness
            <input type="range" min={4} max={28} value={theme.radius} onChange={(event) => setTheme(sanitizeTheme({ ...theme, radius: Number(event.target.value) }))} />
          </label>
          <label>Layout
            <select name="layout" defaultValue={profile.layout}>
              <option value="comfortable">Comfortable</option>
              <option value="compact">Compact</option>
            </select>
          </label>
          <label className="row"><input type="checkbox" name="applyThemeToApp" defaultChecked={profile.applyThemeToApp} /> Use this style for the whole app</label>
          <label>Style from a photo
            <input type="file" accept="image/*" onChange={async (event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              const next = await paletteFromImage(file);
              setTheme(next);
            }} />
          </label>
          <p className="muted">The photo scan runs in your browser with median-cut color grouping. It does not use an AI service.</p>
          <button className="btn" type="button" onClick={() => setSaved((current) => [...current, { ...theme, name: theme.name || "Saved style" }].slice(0, 12))}>Save this style</button>
        </div>
        <div className="card stack">
          <strong>Profile</strong>
          <input name="displayName" defaultValue={profile.displayName} />
          <textarea name="bio" defaultValue={profile.bio} />
          <input name="avatar" type="file" accept="image/*" />
          <input name="banner" type="file" accept="image/*" />
          <input name="song" type="file" accept="audio/*" />
          <input name="tickerText" defaultValue={profile.tickerText} placeholder="Moving text" />
          <label>Ticker speed
            <input name="tickerSpeed" type="range" min={8} max={40} defaultValue={profile.tickerSpeed} />
          </label>
          <label>Ticker color
            <input name="tickerColor" type="color" defaultValue={profile.tickerColor || theme.accent} />
          </label>
          <label>Ticker font
            <select name="tickerFont" defaultValue={profile.tickerFont}>
              <option value="ui">Match profile</option>
              <option value="pixel">Pixel</option>
            </select>
          </label>
          <input name="topFriends" defaultValue={profile.topFriends.map((friend) => friend.username).join(", ")} placeholder="Top friends, comma separated usernames" />
          <label className="row"><input type="checkbox" name="declaredOriginal" value="true" /> Uploaded art is my original character</label>
          <div className="stack">
            <strong>Profile sections</strong>
            {sections.map((section, index) => (
              <div key={section.id} className="row">
                <label className="row"><input type="checkbox" checked={section.visible} onChange={(event) => {
                  setSections((current) => current.map((item) => item.id === section.id ? { ...item, visible: event.target.checked } : item));
                }} /> {section.label}</label>
                <button className="btn" type="button" onClick={() => {
                  if (index === 0) return;
                  setSections((current) => {
                    const next = [...current];
                    [next[index - 1], next[index]] = [next[index], next[index - 1]];
                    return next;
                  });
                }}>Up</button>
              </div>
            ))}
          </div>
        </div>
        {message ? <p>{message}</p> : null}
        <button className="btn primary" type="submit">Save profile</button>
      </form>
    </Shell>
  );
}
