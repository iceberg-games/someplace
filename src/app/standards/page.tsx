import { Shell } from "@/components/Shell";
import { APP_NAME } from "@/lib/brand";

export default function StandardsPage() {
  return (
    <Shell>
      <div className="card stack">
        <h2>{APP_NAME} standards</h2>
        <p>This place is meant to be safe for teens. Do not post nudity or sexual content, gore, hate, harassment, or illegal material.</p>
        <p>Uploads are checked before they go public. Copyrighted characters get two separate checks. Something is blocked only when both checks agree. If you made the character, or you own the rights, say so and a person can review it.</p>
        <p>If a check cannot finish, you will see “Something went wrong.” If a violation is confirmed, you will see “Your video was terminated for violating our services.”</p>
        <p>GIF search sends the words you type to KLIPY or GIPHY when one of those keys is set. If an optional moderation key is set, an upload may also be sent to that moderation service for a second check.</p>
      </div>
    </Shell>
  );
}
