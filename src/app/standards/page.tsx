import { Shell } from "@/components/Shell";
import { APP_NAME } from "@/lib/brand";

export default function StandardsPage() {
  return (
    <Shell>
      <div className="card stack">
        <h2>{APP_NAME} standards</h2>
        <p>Someplace should be a friendly place for everyone, including kids. Be kind, and mark content that some people may not want to see.</p>
        <ul>
          <li>Nudity, pornography, and explicit sexual acts are not allowed. Anything sexual involving minors is always blocked.</li>
          <li>Normal creator content is allowed, including crude humor, swearing, romance and kissing, swimwear, and suggestive jokes where people are clothed.</li>
          <li>Real-life graphic gore involving real people or animals is not allowed.</li>
          <li>Video game footage with violence, blood, or gore is allowed, but it is labeled <strong>Game violence</strong> and blurred until the viewer taps to view. Uploaders can add this label, and our checks add it when they detect blood or gore. In Settings, viewers can choose to show Game violence without blur or hide it entirely.</li>
          <li>No bullying, threats, or harassment, and nothing illegal.</li>
          <li>Keep personal information private, like your full name, address, school, phone number, and passwords.</li>
        </ul>
        <p>Cartoons, pixel art, and memes are welcome. The AI Picture Maker can create monsters, zombies, spooky horror scenes, and non-graphic action, including characters holding weapons. It does not create sexual or nude pictures, or pictures with blood, gore, dismemberment, or graphic injuries.</p>
        <p>AI checks each post before it goes public. If a post breaks these rules, only that post is blocked and you will see a message. A blocked post never bans, suspends, gives a strike to, or otherwise penalizes your account, because accounts can be hacked. Only an admin can ban an account manually. Characters that may be copyrighted are flagged for an admin to review, since they may be your own creations.</p>
        <p>If a check cannot finish, your upload is allowed and an admin may review it. If a post is found to break the rules, that post may be blocked or removed.</p>
        <p>GIF search sends the words you type to KLIPY or GIPHY when one of those keys is set. If an optional moderation key is set, an upload may also be sent to that moderation service for a second check.</p>
      </div>
    </Shell>
  );
}
