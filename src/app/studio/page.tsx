"use client";

import { Avatar, refreshAvatars } from "@/components/Avatar";
import { StudioLockNotice } from "@/components/StudioLockNotice";
import { AvatarOverlayPicker } from "@/components/AvatarOverlayPicker";
import { GifPicker, type GifChoice } from "@/components/GifPicker";

import Link from "next/link";
import { NewYearSiteNote } from "@/components/NewYearSiteTheme";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Shell } from "@/components/Shell";
import { api, applyTheme } from "@/lib/client";
import { paletteFromImage } from "@/lib/palette";
import {
  CURATED_STYLES,
  DEFAULT_CUSTOMIZATION,
  DEFAULT_SECTIONS,
  DEFAULT_THEME,
  DEFAULT_WIDGETS,
  FONT_CHOICES,
  PROFILE_BADGES,
  REACTION_EMOJIS,
  decodeThemeCode,
  encodeThemeCode,
  mergeSections,
  themeCss,
  type AvatarFrame,
  type ButtonStyle,
  type ColorMode,
  type FontSize,
  type NameEffect,
  type ProfileCustomization,
  type ProfileSection,
  type ProfileWidgets,
  type Theme,
  type UiDensity,
} from "@/lib/theme";

type AnimationPerk = { unlocked: boolean; followers: number; required: number; reason: string };

type StudioProfile = {
  avatarId: string | null;
  bannerId: string | null;
  isOwner?: boolean;
  isTester?: boolean;
  profileLocked?: boolean;
  username: string;
  displayName: string;
  bio: string;
  tickerText: string;
  tickerSpeed: number;
  tickerColor: string;
  tickerFont: string;
  theme: Theme;
  customization: ProfileCustomization;
  widgets: ProfileWidgets;
  badges: string[];
  customReactions: string[];
  pinnedPostId: string | null;
  featuredPostId: string | null;
  channelAccent: string;
  allowFriendDecorations: boolean;
  savedStyles: Theme[];
  applyThemeToApp: boolean;
  sections: ProfileSection[];
  topFriends: { username: string }[];
  playlistTracks: { id: string; filename: string }[];
  layout: string;
  posts: { id: string; title: string; body: string; status: string }[];
};

type GalleryTheme = {
  id: string;
  name: string;
  description: string;
  theme: Theme;
  customization: ProfileCustomization;
  usesCount: number;
  authorUsername: string;
};

function StudioInner() {
  const sp = useSearchParams();
  const [tab, setTab] = useState<"theme" | "effects" | "channel" | "gallery">("theme");
  const [profile, setProfile] = useState<StudioProfile | null>(null);
  const [theme, setTheme] = useState<Theme>(DEFAULT_THEME);
  const [custom, setCustom] = useState<ProfileCustomization>(DEFAULT_CUSTOMIZATION);
  const [widgets, setWidgets] = useState<ProfileWidgets>(DEFAULT_WIDGETS);
  const [badges, setBadges] = useState<string[]>([]);
  const [customReactions, setCustomReactions] = useState<string[]>([]);
  const [pinnedPostId, setPinnedPostId] = useState("");
  const [featuredPostId, setFeaturedPostId] = useState("");
  const [channelAccent, setChannelAccent] = useState("");
  const [allowFriendDec, setAllowFriendDec] = useState(true);
  const [saved, setSaved] = useState<Theme[]>([]);
  const [sections, setSections] = useState<ProfileSection[]>(DEFAULT_SECTIONS);
  const [playlistTracks, setPlaylistTracks] = useState<{ id: string; filename: string }[]>([]);
  const [gallery, setGallery] = useState<GalleryTheme[]>([]);
  const [importCode, setImportCode] = useState("");
  const [shareName, setShareName] = useState("");
  const [shareDesc, setShareDesc] = useState("");
  const [message, setMessage] = useState("");
  const [perk, setPerk] = useState<AnimationPerk | null>(null);
  const [pickedGifs, setPickedGifs] = useState<{ avatar?: GifChoice; banner?: GifChoice }>({});
  const [picker, setPicker] = useState<"avatar" | "banner" | null>(null);
  const [localImages, setLocalImages] = useState<{ avatar?: string; banner?: string }>({});

  useEffect(() => {
    const refresh = () => api("/api/profile/perks").then(setPerk).catch(() => {});
    refresh();
    const timer = window.setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  useEffect(() => {
    return () => {
      for (const url of Object.values(localImages)) if (url) URL.revokeObjectURL(url);
    };
  }, [localImages]);

  useEffect(() => {
    api("/api/me")
      .then((data) => {
        if (!data.user) {
          window.location.href = "/login";
          return;
        }
        const p = data.profile as StudioProfile;
        setProfile(p);
        setTheme(p.theme);
        setCustom({ ...DEFAULT_CUSTOMIZATION, ...(p.customization ?? {}) });
        setWidgets({ ...DEFAULT_WIDGETS, ...(p.widgets ?? {}) });
        setBadges(p.badges ?? []);
        setCustomReactions(p.customReactions ?? []);
        setPinnedPostId(p.pinnedPostId ?? "");
        setFeaturedPostId(p.featuredPostId ?? "");
        setChannelAccent(p.channelAccent ?? "");
        setAllowFriendDec(p.allowFriendDecorations !== false);
        setSaved(p.savedStyles ?? []);
        setSections(mergeSections(p.sections));
        setPlaylistTracks(p.playlistTracks ?? []);

        const fromUrl = sp.get("importTheme");
        if (fromUrl) {
          const decoded = decodeThemeCode(fromUrl);
          if (decoded) {
            setTheme(decoded.theme);
            const imported = decoded.customization;
            setCustom(imported.avatarFrame === "owner" && !(p.isOwner && p.username.toLowerCase() === "spof") ? { ...imported, avatarFrame: "none" } : imported);
            setMessage(`Loaded shared theme "${decoded.theme.name}"! Click Save Profile to keep it.`);
          }
        }
      })
      .catch(() => {
        window.location.href = "/login";
      });

    api("/api/themes")
      .then((d) => setGallery(d.themes ?? []))
      .catch(() => {});
  }, [sp]);

  useEffect(() => {
    applyTheme(themeCss(theme, custom));
    document.documentElement.dataset.btnStyle = custom.buttonStyle;
  }, [theme, custom]);

  const moveSection = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= sections.length) return;
    const next = [...sections];
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    setSections(next);
  };

  if (!profile) return <Shell><p className="muted">Loading Style Studio...</p></Shell>;

  const canUseOwnerFrame = Boolean(profile.isOwner && profile.username.toLowerCase() === "spof");
  const safeShared = (c: ProfileCustomization): ProfileCustomization =>
    c.avatarFrame === "owner" && !canUseOwnerFrame ? { ...c, avatarFrame: "none" } : c;
  const exportedCode = encodeThemeCode(theme, custom.avatarFrame === "owner" ? { ...custom, avatarFrame: "none" } : custom);

  async function chooseImage(slot: "avatar" | "banner", file: File | undefined) {
    if (!file) return;
    setLocalImages((prev) => ({ ...prev, [slot]: URL.createObjectURL(file) }));
    setPickedGifs((prev) => ({ ...prev, [slot]: undefined }));
  }

  return (
    <Shell>
      <div className="card"><Link className="btn primary" href="/settings">⚙️ Settings, app icons, and more customization</Link></div>
      <form
        className="stack"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          for (const slot of ["avatar", "banner"] as const) {
            const gif = pickedGifs[slot];
            if (gif) {
              form.delete(slot);
              form.set(slot + "GifUrl", gif.url);
            }
          }
          form.set("theme", JSON.stringify(theme));
          form.set("customization", JSON.stringify(custom));
          form.set("widgets", JSON.stringify(widgets));
          form.set("badges", JSON.stringify(badges));
          form.set("customReactions", JSON.stringify(customReactions));
          form.set("pinnedPostId", pinnedPostId);
          form.set("featuredPostId", featuredPostId);
          form.set("channelAccent", channelAccent);
          form.set("allowFriendDecorations", String(allowFriendDec));
          form.set("savedStyles", JSON.stringify(saved));
          form.set("sections", JSON.stringify(sections));
          form.set("playlistMediaIds", JSON.stringify(playlistTracks.map((t) => t.id)));
          const friends = String(form.get("topFriends") ?? "")
            .split(",")
            .map((s) => s.trim().replace(/^@/, ""))
            .filter(Boolean);
          form.set("topFriends", JSON.stringify(friends));
          try {
            await api("/api/profile", { method: "POST", body: form });
            refreshAvatars();
            api("/api/me").then((d) => { if (d.profile) setProfile(d.profile as StudioProfile); }).catch(() => {});
            setMessage("Saved! Visit your channel to see everything live.");
          } catch (err) {
            setMessage(err instanceof Error ? err.message : "Something went wrong");
          }
        }}
      >
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2>Style Studio</h2>
          <Link className="btn sm" href={`/u/${profile.username}`}>View Channel</Link>
        </div>

        <StudioLockNotice initialLocked={Boolean(profile.profileLocked)} />

        <div className="chip-row">
          <button type="button" className={`chip${tab === "theme" ? " active" : ""}`} onClick={() => setTab("theme")}>🎨 Colors & Display</button>
          <button type="button" className={`chip${tab === "effects" ? " active" : ""}`} onClick={() => setTab("effects")}>✨ Frames, Effects & CSS-Lite</button>
          <button type="button" className={`chip${tab === "channel" ? " active" : ""}`} onClick={() => setTab("channel")}>📺 Channel, Widgets & Layout</button>
          <button type="button" className={`chip${tab === "gallery" ? " active" : ""}`} onClick={() => setTab("gallery")}>🌐 Share & Theme Gallery</button>
        </div>

          <div className="card stack" hidden={tab !== "theme"}>
            <h3>Theme Presets</h3>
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
              Generate a theme from any photo (runs locally, free)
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
                Mode (Dark / Light / Auto)
                <select value={custom.colorMode} onChange={(e) => setCustom((c) => ({ ...c, colorMode: e.target.value as ColorMode }))}>
                  <option value="dark">Dark</option>
                  <option value="light">Light</option>
                  <option value="auto">Auto (system)</option>
                </select>
              </label>
              <label style={{ flex: 1 }}>
                UI Density
                <select value={custom.uiDensity} onChange={(e) => setCustom((c) => ({ ...c, uiDensity: e.target.value as UiDensity }))}>
                  <option value="compact">Compact</option>
                  <option value="comfortable">Comfortable</option>
                  <option value="spacious">Spacious</option>
                </select>
              </label>
              <label style={{ flex: 1 }}>
                Font Size
                <select value={custom.fontSize} onChange={(e) => setCustom((c) => ({ ...c, fontSize: e.target.value as FontSize }))}>
                  <option value="small">Small</option>
                  <option value="medium">Medium</option>
                  <option value="large">Large</option>
                </select>
              </label>
            </div>

            <label>
              Corner roundness ({theme.radius}px)
              <input
                type="range"
                min={0}
                max={28}
                value={theme.radius}
                onChange={(e) => setTheme((t) => ({ ...t, radius: Number(e.target.value) }))}
              />
            </label>

            <label className="row">
              <input type="checkbox" name="applyThemeToApp" value="true" defaultChecked={profile.applyThemeToApp} onClick={(e) => { if (document.documentElement.dataset.newYearSite) e.preventDefault(); }} />
              Apply my theme across the whole app
            </label>
<NewYearSiteNote />
          </div>

          <div className="card stack" hidden={tab !== "effects"}>
            <h3>Animated Avatar Frame & Name Effect</h3>
            <div className="row">
              <label style={{ flex: 1 }}>
                Avatar frame
                <select value={custom.avatarFrame} onChange={(e) => setCustom((c) => ({ ...c, avatarFrame: e.target.value as AvatarFrame }))}>
                  <option value="none">None</option>
                  <option value="neon">Neon Pulse</option>
                  <option value="rainbow">Rainbow Spin</option>
                  <option value="pixel">Pixel Arcade</option>
                  <option value="gold">Gold Shimmer</option>
                  <option value="cyber">Cyber Glow</option>
                  <option value="holo">Hologram</option>
                  <option value="fire">Fire Aura</option>
                  {canUseOwnerFrame ? <option value="owner">👑 Owner Exclusive</option> : null}
                </select>
              </label>
              <label style={{ flex: 1 }}>
                Name effect
                <select value={custom.nameEffect} onChange={(e) => setCustom((c) => ({ ...c, nameEffect: e.target.value as NameEffect }))}>
                  <option value="none">Normal</option>
                  <option value="gradient">Gradient</option>
                  <option value="rainbow">Animated Rainbow</option>
                  <option value="sparkle">Sparkle Glow</option>
                  <option value="neon">Neon</option>
                  <option value="glitch">Glitch</option>
                  <option value="fire">Fire</option>
                </select>
              </label>
            </div>

            <div className="row" style={{ alignItems: "center", padding: 10, borderRadius: 12, background: "var(--bg)" }}>
              <Avatar
                key="studio-preview"
                large
                preview
                username={profile.username}
                frame={custom.avatarFrame}
                overlay={custom.avatarOverlay}
                tester={Boolean(profile.isTester)}
                src={pickedGifs.avatar?.url ?? localImages.avatar ?? (profile.avatarId ? "/api/media/" + profile.avatarId : null)}
              />
              <div>
                <div className={custom.nameEffect !== "none" ? `name-${custom.nameEffect}` : ""} style={{ fontSize: 22, fontWeight: 700 }}>
                  {profile.displayName}
                </div>
                <div className="muted">Live preview of your frame & name effect</div>
              </div>
            </div>

            <AvatarOverlayPicker
              value={custom.avatarOverlay}
              onChange={(avatarOverlay) => setCustom((c) => ({ ...c, avatarOverlay }))}
              username={profile.username}
              frame={custom.avatarFrame}
              src={pickedGifs.avatar?.url ?? localImages.avatar ?? (profile.avatarId ? "/api/media/" + profile.avatarId : null)}
            />

            <h3>Visual Style & Safe CSS-Lite Controls</h3>
            <div className="row">
              <label style={{ flex: 1 }}>
                Card style
                <select value={custom.cardStyle} onChange={(e) => setCustom((c) => ({ ...c, cardStyle: e.target.value as ProfileCustomization["cardStyle"] }))}>
                  <option value="solid">Solid</option>
                  <option value="glass">Glass</option>
                  <option value="outline">Outline</option>
                  <option value="elevated">Elevated</option>
                </select>
              </label>
              <label style={{ flex: 1 }}>
                Button style
                <select value={custom.buttonStyle} onChange={(e) => setCustom((c) => ({ ...c, buttonStyle: e.target.value as ButtonStyle }))}>
                  <option value="pill">Pill</option>
                  <option value="rounded">Rounded</option>
                  <option value="sharp">Sharp</option>
                  <option value="retro">Retro Shadow</option>
                  <option value="neon">Neon Glow</option>
                </select>
              </label>
              <label style={{ flex: 1 }}>
                Background pattern
                <select value={custom.bgPattern} onChange={(e) => setCustom((c) => ({ ...c, bgPattern: e.target.value as ProfileCustomization["bgPattern"] }))}>
                  <option value="none">None</option>
                  <option value="dots">Dots</option>
                  <option value="grid">Grid</option>
                  <option value="stripes">Diagonal stripes</option>
                  <option value="stars">Starfield</option>
                  <option value="animated-gradient">Animated gradient</option>
                </select>
              </label>
              <label style={{ flex: 1 }}>
                Cursor trail
                <select value={custom.cursorEffect} onChange={(e) => setCustom((c) => ({ ...c, cursorEffect: e.target.value as ProfileCustomization["cursorEffect"] }))}>
                  <option value="none">None</option>
                  <option value="sparkles">Sparkles</option>
                  <option value="stars">Stars</option>
                  <option value="hearts">Hearts</option>
                  <option value="pixels">Pixels</option>
                </select>
              </label>
            </div>

            <div className="row">
              <label style={{ flex: 1 }}>
                Border width ({custom.borderWidth}px)
                <input type="range" min={1} max={6} value={custom.borderWidth} onChange={(e) => setCustom((c) => ({ ...c, borderWidth: Number(e.target.value) }))} />
              </label>
              <label style={{ flex: 1 }}>
                Accent glow ({custom.glowIntensity}px)
                <input type="range" min={0} max={30} value={custom.glowIntensity} onChange={(e) => setCustom((c) => ({ ...c, glowIntensity: Number(e.target.value) }))} />
              </label>
            </div>
            <div className="row">
              <label style={{ flex: 1 }}>
                Card opacity ({custom.cardOpacity}%)
                <input type="range" min={40} max={100} value={custom.cardOpacity} onChange={(e) => setCustom((c) => ({ ...c, cardOpacity: Number(e.target.value) }))} />
              </label>
              <label style={{ flex: 1 }}>
                Backdrop blur ({custom.cardBlur}px)
                <input type="range" min={0} max={24} value={custom.cardBlur} onChange={(e) => setCustom((c) => ({ ...c, cardBlur: Number(e.target.value) }))} />
              </label>
            </div>
            <div className="row">
              <label style={{ flex: 1 }}>
                Shadow depth ({custom.shadowDepth}px)
                <input type="range" min={0} max={40} value={custom.shadowDepth} onChange={(e) => setCustom((c) => ({ ...c, shadowDepth: Number(e.target.value) }))} />
              </label>
              <label style={{ flex: 1 }}>
                Letter spacing ({custom.letterSpacing})
                <input type="range" min={-1} max={4} value={custom.letterSpacing} onChange={(e) => setCustom((c) => ({ ...c, letterSpacing: Number(e.target.value) }))} />
              </label>
              <label style={{ flex: 1 }}>
                BG animation speed ({custom.bgAnimSpeed}s)
                <input type="range" min={4} max={24} value={custom.bgAnimSpeed} onChange={(e) => setCustom((c) => ({ ...c, bgAnimSpeed: Number(e.target.value) }))} />
              </label>
            </div>

            <h3>Custom Emoji Reactions for Your Posts</h3>
            <p className="muted" style={{ margin: 0, fontSize: 13 }}>Pick up to 8 reactions people see first on your posts:</p>
            <div className="row">
              {REACTION_EMOJIS.map((em) => {
                const active = customReactions.includes(em);
                return (
                  <button
                    key={em}
                    type="button"
                    className={`btn sm${active ? " primary" : ""}`}
                    onClick={() =>
                      setCustomReactions((prev) =>
                        active ? prev.filter((x) => x !== em) : [...prev, em].slice(0, 8),
                      )
                    }
                  >
                    {em}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="stack" hidden={tab !== "channel"}>
            <div className="card stack">
              <h3>Channel Identity & Media</h3>
              <label>Display name <input name="displayName" defaultValue={profile.displayName} maxLength={40} /></label>
              <label>About / Bio <textarea name="bio" defaultValue={profile.bio} maxLength={280} /></label>
              <div className="row">
                <label className="row" style={{ gap: 8 }}>
                  <span>Channel accent override</span>
                  <input type="color" value={channelAccent || theme.accent} onChange={(e) => setChannelAccent(e.target.value)} />
                </label>
                {channelAccent ? (
                  <button className="btn sm" type="button" onClick={() => setChannelAccent("")}>Reset accent</button>
                ) : null}
              </div>
              <label>Avatar image <input type="file" name="avatar" accept="image/*" onChange={(e) => void chooseImage("avatar", e.target.files?.[0])} /></label>
              <label>Channel banner (image or video) <input type="file" name="banner" accept="image/*,video/*" onChange={(e) => void chooseImage("banner", e.target.files?.[0])} /></label>

              <div className="animated-perk stack">
                <h3 style={{ margin: 0 }}>{perk?.unlocked ? "✨ Animated profiles unlocked" : "🔒 Animated profiles"}</h3>
                {perk ? (
                  perk.unlocked ? (
                    <p style={{ margin: 0 }}>
                      {perk.reason === "owner" ? "Included for the owner." : perk.reason === "tester" ? "Included with your tester role." : "Unlocked with 100+ followers."}{" "}
                      Choose a GIF or upload your own animated avatar or banner (up to 8 MB).
                    </p>
                  ) : (
                    <>
                      <p style={{ margin: 0 }}>Animated profiles unlock at 100 followers. Progress: <strong>{Math.min(perk.followers, perk.required)}/{perk.required} followers</strong></p>
                      <div className="perk-progress" role="progressbar" aria-label="Animated profile progress" aria-valuemin={0} aria-valuemax={perk.required} aria-valuenow={Math.min(perk.followers, perk.required)}>
                        <span style={{ width: Math.min(100, perk.followers / perk.required * 100) + "%" }} />
                      </div>
                    </>
                  )
                ) : <p className="muted">Checking animated profile access...</p>}
                <div className="row">
                  {(["avatar", "banner"] as const).map((slot) => (
                    <button key={slot} type="button" className="btn sm" disabled={!perk?.unlocked}
                      onClick={() => setPicker(picker === slot ? null : slot)}>
                      {perk?.unlocked ? "Choose GIF for " + slot : "🔒 GIF " + slot}
                    </button>
                  ))}
                </div>
                {(["avatar", "banner"] as const).map((slot) => {
                  const gif = pickedGifs[slot];
                  return gif ? (
                    <div key={slot} className="row">
                      {slot === "avatar" ? (
                        <Avatar large preview username={profile.username} frame={custom.avatarFrame} overlay={custom.avatarOverlay} tester={Boolean(profile.isTester)} src={gif.url} />
                      ) : <img src={gif.url} alt="Selected banner GIF" style={{ width: 160, height: 70, objectFit: "cover", borderRadius: 10 }} />}
                      <span>GIF selected for {slot}. Click Save Profile to apply.</span>
                      <button type="button" className="btn sm" onClick={() => setPickedGifs((prev) => ({ ...prev, [slot]: undefined }))}>Remove selection</button>
                    </div>
                  ) : null;
                })}
                {picker && perk?.unlocked ? (
                  <GifPicker
                    key={picker}
                    onPick={(gif) => {
                      setPickedGifs((prev) => ({ ...prev, [picker]: gif }));
                      setPicker(null);
                    }}
                  />
                ) : null}
              </div>
              <label>Channel trailer video <input type="file" name="trailer" accept="video/*" /></label>
              <label className="row"><input type="checkbox" name="clearTrailer" value="true" /> Remove channel trailer</label>
              <label>Profile background image <input type="file" name="backgroundImage" accept="image/*" /></label>
              <label className="row"><input type="checkbox" name="clearBackgroundImage" value="true" /> Remove background image</label>
              <label>Main profile song (audio) <input type="file" name="song" accept="audio/*" /></label>
              <label>Add tracks to visitor music playlist (multiple audio files) <input type="file" name="playlistTracks" accept="audio/*" multiple /></label>
              {playlistTracks.length > 0 ? (
                <div className="stack" style={{ gap: 6 }}>
                  <strong style={{ fontSize: 13 }}>Current playlist tracks ({playlistTracks.length})</strong>
                  {playlistTracks.map((t) => (
                    <div key={t.id} className="row" style={{ justifyContent: "space-between" }}>
                      <span style={{ fontSize: 13 }}>🎵 {t.filename}</span>
                      <button
                        className="btn sm"
                        type="button"
                        onClick={() => setPlaylistTracks((prev) => prev.filter((x) => x.id !== t.id))}
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              ) : null}

              <div className="row">
                <label style={{ flex: 1 }}>
                  Featured video on channel
                  <select value={featuredPostId} onChange={(e) => setFeaturedPostId(e.target.value)}>
                    <option value="">None</option>
                    {profile.posts.filter((p) => p.status === "published").map((p) => (
                      <option key={p.id} value={p.id}>{p.title || p.body.slice(0, 40) || p.id.slice(0, 8)}</option>
                    ))}
                  </select>
                </label>
                <label style={{ flex: 1 }}>
                  Pinned post
                  <select value={pinnedPostId} onChange={(e) => setPinnedPostId(e.target.value)}>
                    <option value="">None</option>
                    {profile.posts.filter((p) => p.status === "published").map((p) => (
                      <option key={p.id} value={p.id}>{p.title || p.body.slice(0, 40) || p.id.slice(0, 8)}</option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            <div className="card stack">
              <h3>Profile Widgets (Clock, Mood, Now Playing, Counters)</h3>
              <label className="row">
                <input type="checkbox" checked={widgets.showClock} onChange={(e) => setWidgets((w) => ({ ...w, showClock: e.target.checked }))} />
                Show live clock widget
              </label>
              <label className="row">
                <input type="checkbox" checked={widgets.showCounters} onChange={(e) => setWidgets((w) => ({ ...w, showCounters: e.target.checked }))} />
                Show channel counters (subscribers, views, visits, streak)
              </label>
              <div className="row">
                <label style={{ width: 90 }}>
                  Mood emoji
                  <input value={widgets.moodEmoji} onChange={(e) => setWidgets((w) => ({ ...w, moodEmoji: e.target.value }))} maxLength={8} />
                </label>
                <label style={{ flex: 1 }}>
                  Mood status
                  <input value={widgets.moodText} onChange={(e) => setWidgets((w) => ({ ...w, moodText: e.target.value }))} placeholder="Making a new game!" maxLength={60} />
                </label>
              </div>
              <label>
                Now Playing widget
                <input value={widgets.nowPlaying} onChange={(e) => setWidgets((w) => ({ ...w, nowPlaying: e.target.value }))} placeholder="Artist - Track name" maxLength={80} />
              </label>
            </div>

            <div className="card stack">
              <h3>Moving Text Ticker, Badges & Top Friends</h3>
              <label>Moving text <input name="tickerText" defaultValue={profile.tickerText} maxLength={140} placeholder="Welcome to my channel!" /></label>
              <div className="row">
                <label style={{ flex: 1 }}>
                  Ticker effect
                  <select value={custom.tickerEffect} onChange={(e) => setCustom((c) => ({ ...c, tickerEffect: e.target.value as ProfileCustomization["tickerEffect"] }))}>
                    <option value="scroll">Scroll</option>
                    <option value="bounce">Bounce</option>
                    <option value="glow">Glow</option>
                    <option value="wave">Wave</option>
                  </select>
                </label>
                <label style={{ flex: 1 }}>
                  Speed (seconds)
                  <input type="number" name="tickerSpeed" min={8} max={40} defaultValue={profile.tickerSpeed} />
                </label>
              </div>
              <label>Top friends (usernames, comma separated) <input name="topFriends" defaultValue={profile.topFriends.map((f) => f.username).join(", ")} /></label>
              <label className="row">
                <input type="checkbox" checked={allowFriendDec} onChange={(e) => setAllowFriendDec(e.target.checked)} />
                Let friends decorate my wall & suggest themes
              </label>
              <div className="row">
                {PROFILE_BADGES.filter((b) => (b.id !== "owner" && b.id !== "founder") || profile.username.toLowerCase() === "spof").map((b) => {
                  const active = badges.includes(b.id);
                  return (
                    <button
                      key={b.id}
                      type="button"
                      className={`btn sm${active ? " primary" : ""}`}
                      onClick={() => setBadges((prev) => (active ? prev.filter((x) => x !== b.id) : [...prev, b.id].slice(0, 8)))}
                    >
                      {b.emoji} {b.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="card stack">
              <h3>Reorder Channel Sections</h3>
              <p className="muted" style={{ margin: 0, fontSize: 13 }}>Choose what shows on your channel and arrange the order:</p>
              {sections.map((sec, idx) => (
                <div key={sec.id} className="row" style={{ justifyContent: "space-between", padding: "6px 10px", background: "var(--bg)", borderRadius: 10 }}>
                  <label className="row" style={{ gap: 8 }}>
                    <input
                      type="checkbox"
                      checked={sec.visible}
                      onChange={(e) => {
                        const next = [...sections];
                        next[idx] = { ...sec, visible: e.target.checked };
                        setSections(next);
                      }}
                    />
                    <span>{sec.label}</span>
                  </label>
                  <div className="row" style={{ gap: 4 }}>
                    <button className="btn sm" type="button" disabled={idx === 0} onClick={() => moveSection(idx, -1)}>↑</button>
                    <button className="btn sm" type="button" disabled={idx === sections.length - 1} onClick={() => moveSection(idx, 1)}>↓</button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="stack" hidden={tab !== "gallery"}>
            <div className="card stack">
              <h3>Export & Import Theme Code</h3>
              <textarea readOnly value={exportedCode} style={{ minHeight: 72, fontSize: 12 }} />
              <div className="row">
                <button
                  className="btn sm primary"
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(exportedCode);
                    setMessage("Theme code copied!");
                  }}
                >
                  Copy Theme Code
                </button>
                <button
                  className="btn sm"
                  type="button"
                  onClick={() => {
                    const url = `${window.location.origin}/studio?importTheme=${encodeURIComponent(exportedCode)}`;
                    navigator.clipboard?.writeText(url);
                    setMessage("Shareable theme link copied!");
                  }}
                >
                  Copy Shareable Link
                </button>
              </div>
              <div className="row">
                <input
                  value={importCode}
                  onChange={(e) => setImportCode(e.target.value)}
                  placeholder="Paste an SP1:... theme code to import"
                  style={{ flex: 1 }}
                />
                <button
                  className="btn sm primary"
                  type="button"
                  onClick={() => {
                    const decoded = decodeThemeCode(importCode);
                    if (!decoded) {
                      setMessage("That theme code was not valid.");
                      return;
                    }
                    setTheme(decoded.theme);
                    setCustom(safeShared(decoded.customization));
                    setImportCode("");
                    setMessage(`Imported "${decoded.theme.name}"! Click Save Profile below to keep it.`);
                  }}
                >
                  Import
                </button>
              </div>
            </div>

            <div className="card stack">
              <h3>Publish to Theme Gallery</h3>
              <input value={shareName} onChange={(e) => setShareName(e.target.value)} placeholder="Theme name (e.g. Neon Vaporwave)" maxLength={40} />
              <input value={shareDesc} onChange={(e) => setShareDesc(e.target.value)} placeholder="Short description (optional)" maxLength={140} />
              <button
                className="btn sm primary"
                type="button"
                style={{ alignSelf: "flex-start" }}
                onClick={async () => {
                  if (!shareName.trim()) {
                    setMessage("Enter a name for your shared theme.");
                    return;
                  }
                  try {
                    await api("/api/themes", {
                      method: "POST",
                      headers: { "content-type": "application/json" },
                      body: JSON.stringify({ action: "publish", name: shareName.trim(), description: shareDesc.trim(), theme, customization: custom }),
                    });
                    setShareName("");
                    setShareDesc("");
                    setMessage("Published to the Theme Gallery!");
                    const d = await api("/api/themes");
                    setGallery(d.themes ?? []);
                  } catch (err) {
                    setMessage(err instanceof Error ? err.message : "Could not publish theme.");
                  }
                }}
              >
                Publish My Current Theme
              </button>
            </div>

            <div className="card stack">
              <h3>Community Theme Gallery ({gallery.length})</h3>
              {gallery.length === 0 ? <p className="muted" style={{ margin: 0 }}>Be the first to publish a theme above!</p> : null}
              {gallery.map((g) => (
                <div key={g.id} className="row" style={{ justifyContent: "space-between", padding: 10, borderRadius: 12, background: "var(--bg)" }}>
                  <div className="row">
                    <span className="swatch" style={{ background: g.theme.background, borderColor: g.theme.accent }} />
                    <span className="swatch" style={{ background: g.theme.accent, borderColor: g.theme.border }} />
                    <div>
                      <strong>{g.name}</strong> <span className="muted" style={{ fontSize: 12 }}>by @{g.authorUsername} · {g.usesCount} uses</span>
                      {g.description ? <div className="muted" style={{ fontSize: 12 }}>{g.description}</div> : null}
                    </div>
                  </div>
                  <div className="row" style={{ gap: 6 }}>
                    <button
                      className="btn sm"
                      type="button"
                      onClick={() => {
                        setTheme(g.theme);
                        setCustom(safeShared(g.customization));
                        setMessage(`Previewing "${g.name}"! Click Save Profile or Apply to keep it.`);
                      }}
                    >
                      Preview
                    </button>
                    <button
                      className="btn sm primary"
                      type="button"
                      onClick={async () => {
                        const d = await api("/api/themes", {
                          method: "POST",
                          headers: { "content-type": "application/json" },
                          body: JSON.stringify({ action: "use", id: g.id }),
                        });
                        setTheme(d.theme);
                        setCustom(d.customization);
                        setMessage(`Applied "${g.name}" to your profile!`);
                      }}
                    >
                      Apply
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

        {message ? <p className="notice">{message}</p> : null}
        <button className="btn primary" type="submit">Save Profile & Customization</button>
      </form>
    </Shell>
  );
}

export default function StudioPage() {
  return (
    <Suspense fallback={<Shell><p className="muted">Loading Style Studio...</p></Shell>}>
      <StudioInner />
    </Suspense>
  );
}
