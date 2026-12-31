import Link from "next/link";
import { APP_NAME, APP_TAGLINE } from "@/lib/brand";
import { Logo } from "@/components/Logo";

export default function LandingPage() {
  return (
    <div className="shell">
      <header className="top">
        <Logo />
        <Link className="btn primary" href="/login">Log in</Link>
      </header>
      <div className="wrap hero">
        <Logo large />
        <h1>{APP_TAGLINE}</h1>
        <p className="muted">{APP_NAME} is a social place with profiles you can actually restyle: colors, moving text, top friends, songs, photos, video, audio, and 3D models.</p>
        <div className="row">
          <Link className="btn primary" href="/signup">Create an account</Link>
          <Link className="btn" href="/discover">Look around</Link>
        </div>
        <img className="pixel" src="/logo-dark.png" alt="" style={{ width: "min(100%, 520px)", height: "auto", borderRadius: 18 }} />
        <div className="card stack">
          <strong>Sample accounts</strong>
          <p className="muted">Look around as nova_sample, reed_sample, june_sample, or kit_sample. They are marked Sample and are not real people.</p>
        </div>
      </div>
    </div>
  );
}
