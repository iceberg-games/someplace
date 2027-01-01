
"use client";
import { useEffect, useRef, useState } from "react";
import { activeNewYearFireworks } from "@/lib/new-year";

type Particle = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string };

export function NewYearLiveFireworks() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [year, setYear] = useState<number | null>(null);
  const [muted, setMuted] = useState(true);
  const mutedRef = useRef(true);
  const audio = useRef<AudioContext | null>(null);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    let live = true;
    const initial = () => {
      try { return sessionStorage.getItem("someplace-live-fireworks-skipped-2027") === "1"; } catch { return false; }
    };
    let skipped = initial();
    let offset = 0;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(media.matches);
    const updateMotion = () => setReduced(media.matches);
    media.addEventListener?.("change", updateMotion);

    const tick = () => {
      if (!live) return;
      const e = activeNewYearFireworks(Date.now() + offset);
      setYear(!skipped && e ? e.year : null);
    };
    // Use the server clock so changing the phone's clock doesn't extend the show.
    fetch("/api/new-year", { cache: "no-store", credentials: "same-origin" })
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (d && typeof d.now === "number") offset = d.now - Date.now(); tick(); })
      .catch(tick);

    const skip = () => { skipped = true; tick(); };
    window.addEventListener("someplace-skip-live-fireworks", skip);
    document.addEventListener("visibilitychange", tick);
    const timer = window.setInterval(tick, 1000);
    return () => {
      live = false;
      window.clearInterval(timer);
      window.removeEventListener("someplace-skip-live-fireworks", skip);
      document.removeEventListener("visibilitychange", tick);
      media.removeEventListener?.("change", updateMotion);
    };
  }, []);

  useEffect(() => {
    if (year === null) {
      document.documentElement.removeAttribute("data-live-fireworks");
      if (audio.current) { void audio.current.close().catch(() => {}); audio.current = null; }
      mutedRef.current = true;
      setMuted(true);
      return;
    }
    document.documentElement.setAttribute("data-live-fireworks", "true");
    const c = canvas.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;

    let width = 0, height = 0, frame = 0, last = 0, lastBurst = 0;
    let particles: Particle[] = [];
    const event = activeNewYearFireworks(Date.now());
    const colors = event?.colors ?? ["#ffd166", "#ff6eb4", "#6ee7ff", "#a78bfa", "#7bed9f"];
    const resize = () => {
      width = window.innerWidth; height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      c.width = Math.round(width * dpr); c.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    function sound() {
      const a = audio.current;
      if (mutedRef.current || !a || a.state !== "running") return;
      const buffer = a.createBuffer(1, Math.floor(a.sampleRate * .35), a.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 3);
      const source = a.createBufferSource();
      const filter = a.createBiquadFilter();
      const gain = a.createGain();
      filter.type = "lowpass"; filter.frequency.value = 900;
      gain.gain.value = .12;
      source.buffer = buffer;
      source.connect(filter); filter.connect(gain); gain.connect(a.destination);
      source.start();
    }

    function burst() {
      const mobile = width < 700;
      const x = width * (Math.random() < .5 ? .08 + Math.random() * .25 : .67 + Math.random() * .25);
      const y = height * (.12 + Math.random() * .43);
      const count = mobile ? 28 : 42;
      const color = colors[Math.floor(Math.random() * colors.length)];
      for (let i = 0; i < count; i++) {
        const angle = i / count * Math.PI * 2;
        const speed = (mobile ? 1.2 : 1.8) + Math.random() * (mobile ? 1.6 : 2.2);
        particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 0, max: 65 + Math.random() * 30, color });
      }
      if (particles.length > 160) particles = particles.slice(-160);
      sound();
    }

    function draw(t: number) {
      frame = requestAnimationFrame(draw);
      if (document.hidden) return;
      if (t - last < 32) return;
      const dt = last ? Math.min((t - last) / 16.667, 3) : 1;
      last = t;
      if (!reduced && t - lastBurst > 1100) { burst(); lastBurst = t; }
      ctx!.clearRect(0, 0, width, height);
      for (const p of particles) {
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.vy += .018 * dt;
        p.vx *= .995;
        p.life += dt;
        ctx!.globalAlpha = Math.max(0, 1 - p.life / p.max) * .85;
        ctx!.fillStyle = p.color;
        ctx!.beginPath();
        ctx!.arc(p.x, p.y, 2.1, 0, Math.PI * 2);
        ctx!.fill();
      }
      ctx!.globalAlpha = 1;
      particles = particles.filter(p => p.life < p.max);
    }
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      ctx.clearRect(0, 0, width, height);
      document.documentElement.removeAttribute("data-live-fireworks");
    };
  }, [year, reduced]);

  useEffect(() => () => {
    if (audio.current) { void audio.current.close().catch(() => {}); audio.current = null; }
  }, []);

  if (year === null) return null;

  async function toggleSound() {
    if (!mutedRef.current) {
      mutedRef.current = true;
      setMuted(true);
      if (audio.current) void audio.current.suspend().catch(() => {});
      return;
    }
    try {
      const w = window as Window & { webkitAudioContext?: typeof AudioContext };
      const AC = window.AudioContext || w.webkitAudioContext;
      if (!AC) return;
      audio.current ??= new AC();
      await audio.current.resume();
      mutedRef.current = false;
      setMuted(false);
      // A short chime confirms that sound is enabled.
      const a = audio.current;
      const osc = a.createOscillator();
      const gain = a.createGain();
      osc.frequency.value = 660;
      gain.gain.setValueAtTime(.06, a.currentTime);
      gain.gain.exponentialRampToValueAtTime(.001, a.currentTime + .25);
      osc.connect(gain); gain.connect(a.destination);
      osc.start(); osc.stop(a.currentTime + .26);
    } catch {
      mutedRef.current = true;
      setMuted(true);
    }
  }

  function skip() {
    try { sessionStorage.setItem("someplace-live-fireworks-skipped-2027", "1"); } catch {}
    window.dispatchEvent(new Event("someplace-skip-live-fireworks"));
  }

  return <>
    <canvas ref={canvas} className="ny-live-canvas" aria-hidden="true" data-testid="live-fireworks" />
    <div className="ny-live-controls" role="group" aria-label={"Live New Year " + year + " fireworks"}>
      <span className="ny-live-label">🎆 Live</span>
      <button type="button" onClick={() => void toggleSound()} aria-pressed={muted} aria-label={muted ? "Turn fireworks sound on" : "Mute fireworks sound"}>{muted ? "🔇 Sound off" : "🔊 Mute"}</button>
      <button type="button" onClick={skip} aria-label="Skip live fireworks">Skip</button>
    </div>
  </>;
}
