import { Shell } from "@/components/Shell";
import { APP_NAME } from "@/lib/brand";

export default function StandardsPage() {
  return (
    <Shell>
      <div className="card stack">
        <h2>{APP_NAME} standards</h2>
        <p>This place is meant to be safe for teens. Do not post nudity or sexual content, harassment, or illegal material. Game footage, cartoon and game violence, memes, and fan content are allowed. Real extreme gore involving real people is not allowed.</p>
        <p>Uploads are checked before they go public. Characters that may be copyrighted are flagged for an admin to review, since they may be your own creations.</p>
        <p>If a check cannot finish, your upload is allowed and an admin may review it. If a violation is confirmed, you will see “Your video was terminated for violating our services.”</p>
        <p>GIF search sends the words you type to KLIPY or GIPHY when one of those keys is set. If an optional moderation key is set, an upload may also be sent to that moderation service for a second check.</p>
      </div>
    </Shell>
  );
}
