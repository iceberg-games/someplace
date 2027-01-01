import Link from "next/link";
import { Shell } from "@/components/Shell";

export const metadata = { title: "Create · Someplace" };

export default function CreatePage() {
  return (
    <Shell>
      <div className="stack create-page">
        <h2 style={{ margin: 0 }}>✨ Create</h2>
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>Make GIFs and AI pictures for your posts and profile.</p>
        <Link className="card stack create-card" href="/create/gif">
          <strong>🎞️ GIF Maker</strong>
          <span className="muted">Turn a video clip or pictures into a GIF and add meme captions. Free, works right on your phone.</span>
        </Link>
        <Link className="card stack create-card" href="/create/ai">
          <strong>🤖 AI Picture Maker</strong>
          <span className="muted">Describe a picture and the AI draws it in pixel art, cartoon, realistic, anime or 3D.</span>
        </Link>
        <div className="card stack create-card coming-soon" aria-disabled="true">
          <strong>🎬 AI video — coming soon</strong>
          <span className="muted">AI video generation isn&apos;t available yet. For now, animate your pictures with the GIF Maker!</span>
        </div>
      </div>
    </Shell>
  );
}
