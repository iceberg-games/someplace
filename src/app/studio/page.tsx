"use client";

import { useEffect, useState } from "react";
import { Shell } from "@/components/Shell";
import { api, applyTheme } from "@/lib/client";
import { paletteFromImage } from "@/lib/palette";
import {
  CURATED_STYLES,
  DEFAULT_CUSTOMIZATION,
  DEFAULT_SECTIONS,
  DEFAULT_THEME,
  FONT_CHOICES,
  PROFILE_BADGES,
  themeCss,
  type ProfileCustomization,
  type Theme,
} from "@/lib/theme";

type StudioProfile = {
  username: string;
  displayName: string;
  bio: string;
  tickerText: string;
  tickerSpeed: number;
  tickerColor: string;
  tickerFont: string;
  theme: Theme;
  customization: ProfileCustomization;
  badges: string[];
  pinnedPostId: string | null;
  allowFriendDecorations: boolean;
  savedStyles: Theme[];
  applyThemeToApp: boolean;
  sections: { id: string; label: string; visible: boolean }[];
  topFriends: { username: string }[];
  posts: { id: string; body: string }[];
};

export default function StudioPage() {
  const [profile, setProfile] = useState<StudioProfile | null>(null);
  const [theme, setTheme] = useState<Theme>(DEFAULT_THEME);
  const [custom, setCustom] = useState<ProfileCustomization>(DEFAULT_CUSTOMIZATION);
  const [badges, setBadges] = useState<string[]>([]);
  const [pinnedPostId, setPinnedPostId] = useState<string>("");
  const [allowFriendDec, setAllowFriendDec] = useState(true);
  const [saved, setSaved] = useState<Theme[]>([]);
  const [sections, setSections] = useState(DEFAULT_SECTIONS);
  const [message, setMessage] = useState("");

  useEffect(() => {
    api("/api/me")
      .then((data) => {
        if (!data.user) {
          window.location.href = "/login";
          return;
        }
        const p: StudioProfile = data.profile;
        setProfile(p);
        setTheme(p.theme);
        setCustom(p.customization ?? DEFAULT_CUSTOMIZATION);
        setBadges(p.badges ?? []);
        setPinnedPostId(p.pinnedPostId ?? "");
        setAllowFriendDec(p.allowFriendDecorations !== false);
        setSaved(p.savedStyles ?? []);
        // Ensure "wall" section is included for existing profiles
        const secs = p.sections?.length ? [...p.sections] : [...DEFAULT_SECTIONS];
        if (!secs.some((s) => s.id === "wall")) {
          secs.splice(Math.max(0, secs.length - 1), 0, { id: "wall", label: "Friend stickers & wall", visible: true });
        }
        setSections(secs);
        applyTheme(themeCss(p.theme, p.customization));
      })
      .catch(() => {
        window.location.href = "/login";
      });
  }, []);

  useEffect(() => {
    applyTheme(themeCss(theme, custom));
  }, [theme, custom]);

  if (!profile) return <Shell><p className="muted">Loading style studio...</p></Shell>;

  return (
    <Shell>
      <form
        className="stack"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          form.set("theme", JSON.stringify(theme));
          form.set("customization", JSON.stringify(custom));
          form.set("badges", JSON.stringify(badges));
          form.set("pinnedPostId", pinnedPostId);
          form.set("allowFriendDecorations", String(allowFriendDec));
          form.set("savedStyles", JSON.stringify(saved));
          form.set("sections", JSON.stringify(sections));
          const friends = String(form.get("topFriends") ?? "")
            .split(",")
            .map((s) => s.trim().replace(/^@/, ""))
            .filter(Boolean);
          form.set("topFriends", JSON.stringify(friends));
          try {
            await api("/api/profile", { method: "POST", body: form });
            setMessage("Profile saved! Visit your profile to see it live.");
          } catch (err) {
            setMessage(err instanceof Error ? err.message : "Something went wrong");
          }
        }}
      >
        <h2>Style Studio</h2>

        <div className="card stack">
          <h3>Theme presets</h3>
          <div className="row">
            {CURATED_STYLES.map((style) => (
              <button
                key={style.id}
                type="button"
                className={`btn sm${theme.id === style.id ? " primary" : ""}`}
                onClick={() => setTheme(style)}
              >
                <span className="swatch" style={{ background: style.background, borderColor: style.accent, width: 16, height: 16 }} />
                {style.name}
              </button>
            ))}
          </div>
          <label>
            Make a theme from a photo (runs in your browser)
            <input
              type="file"
              accept="image/*"
              onChange={async (event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                const extracted = await paletteFromImage(file);
                setTheme((current) => ({ ...current, ...extracted, id: "photo", name: "From photo" }));
              }}
            />
          </label>
          <div className="row">
            {(["background", "surface", "text", "muted", "accent", "button", "border"] as const).map((field) => (
              <label key={field} className="row" style={{ gap: 6 }}>
                <span>{field}</span>
                <input
                  type="color"
                  value={theme[field]}
                  onChange={(event) => setTheme((current) => ({ ...current, id: "custom", [field]: event.target.value }))}
                />
              </label>
            ))}
          </div>

          <div className="row">
            <label className="row">
              <input
                type="checkbox"
                checked={custom.bgGradient}
                onChange={(e) => setCustom((c) => ({ ...c, bgGradient: e.target.checked }))}
              />
              Background gradient
            </label>
            {custom.bgGradient ? (
              <>
                <label className="row">
                  <span>Second color</span>
                  <input
                    type="color"
                    value={custom.bgGradientTo}
                    onChange={(e) => setCustom((c) => ({ ...c, bgGradientTo: e.target.value }))}
                  />
                </label>
                <label className="row">
                  <span>Angle ({custom.bgGradientAngle}°)</span>
                  <input
                    type="range"
                    min={0}
                    max={360}
                    value={custom.bgGradientAngle}
                    onChange={(e) => setCustom((c) => ({ ...c, bgGradientAngle: Number(e.target.value) }))}
                  />
                </label>
              </>
            ) : null}
          </div>

          <div className="row">
            <label style={{ flex: 1 }}>
              UI font
              <select value={theme.fontUi} onChange={(e) => setTheme((c) => ({ ...c, fontUi: e.target.value }))}>
                {FONT_CHOICES.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
              </select>
            </label>
            <label style={{ flex: 1 }}>
              Display font
              <select value={theme.fontDisplay} onChange={(e) => setTheme((c) => ({ ...c, fontDisplay: e.target.value }))}>
                {FONT_CHOICES.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
              </select>
            </label>
          </div>

          <div className="row">
            <label style={{ flex: 1 }}>
              Card style
              <select
                value={custom.cardStyle}
                onChange={(e) => setCustom((c) => ({ ...c, cardStyle: e.target.value as ProfileCustomization["cardStyle"] }))}
              >
                <option value="solid">Solid</option>
                <option value="glass">Glass</option>
                <option value="outline">Outline</option>
                <option value="elevated">Elevated</option>
              </select>
            </label>
            <label style={{ flex: 1 }}>
              Background pattern
              <select
                value={custom.bgPattern}
                onChange={(e) => setCustom((c) => ({ ...c, bgPattern: e.target.value as ProfileCustomization["bgPattern"] }))}
              >
                <option value="none">None</option>
                <option value="dots">Dots</option>
                <option value="grid">Grid</option>
                <option value="stripes">Diagonal stripes</option>
                <option value="stars">Starfield</option>
                <option value="animated-gradient">Animated gradient</option>
              </select>
            </label>
            <label style={{ flex: 1 }}>
              Cursor effect
              <select
                value={custom.cursorEffect}
                onChange={(e) => setCustom((c) => ({ ...c, cursorEffect: e.target.value as ProfileCustomization["cursorEffect"] }))}
              >
                <option value="none">None</option>
                <option value="sparkles">Sparkles ✨</option>
                <option value="stars">Stars ⭐</option>
                <option value="hearts">Hearts 💜</option>
                <option value="pixels">Pixels ▪</option>
              </select>
            </label>
          </div>

          <div className="row">
            <label style={{ flex: 1 }}>
              Corner roundness ({theme.radius}px)
              <input
                type="range"
                min={4}
                max={28}
                value={theme.radius}
                onChange={(e) => setTheme((c) => ({ ...c, radius: Number(e.target.value) }))}
              />
            </label>
            <label style={{ flex: 1 }}>
              Density
              <select
                value={theme.density}
                onChange={(e) => setTheme((c) => ({ ...c, density: e.target.value === "compact" ? "compact" : "comfortable" }))}
              >
                <option value="comfortable">Comfortable</option>
                <option value="compact">Compact</option>
              </select>
            </label>
          </div>

          <div className="row">
            <label className="row">
              <input type="checkbox" name="applyThemeToApp" value="true" defaultChecked={profile.applyThemeToApp} />
              Apply my theme across the whole app
            </label>
            <button
              className="btn sm"
              type="button"
              onClick={() => setSaved((curr) => [...curr.slice(0, 11), { ...theme, id: `saved-${Date.now()}` }])}
            >
              Save preset
            </button>
          </div>
          {saved.length > 0 ? (
            <div className="row">
              {saved.map((s) => (
                <button key={s.id} type="button" className="btn sm" onClick={() => setTheme(s)}>
                  {s.name}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="card stack">
          <h3>Profile details & media</h3>
          <input name="displayName" defaultValue={profile.displayName} placeholder="Display name" />
          <textarea name="bio" defaultValue={profile.bio} placeholder="Bio" />
          <label>Avatar image <input type="file" name="avatar" accept="image/*" /></label>
          <label>Banner image or video <input type="file" name="banner" accept="image/*,video/*" /></label>
          <label>Profile background image <input type="file" name="backgroundImage" accept="image/*" /></label>
          <label className="row"><input type="checkbox" name="clearBackgroundImage" value="true" /> Clear background image</label>
          <label>Profile song (audio) <input type="file" name="song" accept="audio/*" /></label>
          <label className="row"><input type="checkbox" name="declaredOriginal" value="true" /> Uploaded art is my original work</label>
        </div>

        <div className="card stack">
          <h3>Moving text (ticker)</h3>
          <input name="tickerText" defaultValue={profile.tickerText} placeholder="Moving text on your profile..." />
          <div className="row">
            <label style={{ flex: 1 }}>
              Speed
              <input name="tickerSpeed" type="range" min={8} max={40} defaultValue={profile.tickerSpeed} />
            </label>
            <label className="row">
              Color
              <input name="tickerColor" type="color" defaultValue={profile.tickerColor || theme.accent} />
            </label>
            <label style={{ flex: 1 }}>
              Font
              <select name="tickerFont" defaultValue={profile.tickerFont}>
                <option value="ui">Match profile</option>
                <option value="pixel">Pixel</option>
                <option value="plex">Mono</option>
              </select>
            </label>
          </div>
          <div className="row">
            <label style={{ flex: 1 }}>
              Direction
              <select
                value={custom.tickerDirection}
                onChange={(e) => setCustom((c) => ({ ...c, tickerDirection: e.target.value === "right" ? "right" : "left" }))}
              >
                <option value="left">Left</option>
                <option value="right">Right</option>
              </select>
            </label>
            <label style={{ flex: 1 }}>
              Effect
              <select
                value={custom.tickerEffect}
                onChange={(e) => setCustom((c) => ({ ...c, tickerEffect: e.target.value as ProfileCustomization["tickerEffect"] }))}
              >
                <option value="scroll">Smooth scroll</option>
                <option value="bounce">Bounce</option>
                <option value="glow">Neon glow</option>
                <option value="wave">Wave</option>
              </select>
            </label>
          </div>
        </div>

        <div className="card stack">
          <h3>Badges, pinned post & friends</h3>
          <div>
            <strong>Profile badges (pick up to 8)</strong>
            <div className="row" style={{ marginTop: 6 }}>
              {PROFILE_BADGES.map((b) => {
                const active = badges.includes(b.id);
                return (
                  <button
                    key={b.id}
                    type="button"
                    className={`react-pill${active ? " active" : ""}`}
                    onClick={() =>
                      setBadges((curr) =>
                        curr.includes(b.id) ? curr.filter((x) => x !== b.id) : curr.length < 8 ? [...curr, b.id] : curr,
                      )
                    }
                  >
                    {b.emoji} {b.label}
                  </button>
                );
              })}
            </div>
          </div>

          <label>
            Pinned post
            <select value={pinnedPostId} onChange={(e) => setPinnedPostId(e.target.value)}>
              <option value="">None</option>
              {(profile.posts ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {(p.body || "Media post").slice(0, 60)}
                </option>
              ))}
            </select>
          </label>

          <input
            name="topFriends"
            defaultValue={profile.topFriends.map((friend) => friend.username).join(", ")}
            placeholder="Top friends, comma separated usernames"
          />

          <label className="row">
            <input
              type="checkbox"
              checked={allowFriendDec}
              onChange={(e) => setAllowFriendDec(e.target.checked)}
            />
            Allow accepted friends to decorate my profile (stickers, wall notes, suggested themes)
          </label>

          <div className="stack">
            <strong>Profile section order</strong>
            {sections.map((section, index) => (
              <div key={section.id} className="row" style={{ justifyContent: "space-between" }}>
                <label className="row">
                  <input
                    type="checkbox"
                    checked={section.visible}
                    onChange={(event) => {
                      setSections((current) =>
                        current.map((item) => (item.id === section.id ? { ...item, visible: event.target.checked } : item)),
                      );
                    }}
                  />
                  {section.label}
                </label>
                <button
                  className="btn sm"
                  type="button"
                  onClick={() => {
                    if (index === 0) return;
                    setSections((current) => {
                      const next = [...current];
                      [next[index - 1], next[index]] = [next[index], next[index - 1]];
                      return next;
                    });
                  }}
                >
                  Move up
                </button>
              </div>
            ))}
          </div>
        </div>

        {message ? <p className="notice">{message}</p> : null}
        <button className="btn primary" type="submit">Save profile</button>
      </form>
    </Shell>
  );
}
