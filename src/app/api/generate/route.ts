import { currentUser } from "@/lib/auth";
import { searchGifs, type GifItem } from "@/lib/gifs";
import { assertSameOrigin, bad, json, rateLimit } from "@/lib/http";
import { textViolation } from "@/lib/moderation";

type Draft = { title: string; caption: string; hashtags: string[]; gifQuery: string };

const HF_MODELS = ["meta-llama/Llama-3.2-3B-Instruct", "meta-llama/Llama-3.1-8B-Instruct"];

function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !["the", "and", "for", "with", "about", "that", "this", "post", "make", "funny"].includes(w))
    .slice(0, 4);
}

function templateDraft(idea: string): Draft {
  const topic = idea.replace(/\s+/g, " ").trim().slice(0, 80);
  const keys = words(topic);
  const openers = [
    "Okay but " + topic + "?? I can't stop thinking about it ✨",
    topic.charAt(0).toUpperCase() + topic.slice(1) + " hits different today 🎮",
    "Just vibing with " + topic + " 🌈 Who else?",
    "POV: " + topic + " 😎",
  ];
  return {
    title: topic.charAt(0).toUpperCase() + topic.slice(1),
    caption: openers[Math.floor(Math.random() * openers.length)],
    hashtags: [...new Set([...keys, "someplace"])].slice(0, 4),
    gifQuery: keys.join(" ") || topic,
  };
}

function parseDraft(text: string, idea: string): Draft | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const obj = JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;
    const caption = typeof obj.caption === "string" ? obj.caption.trim() : "";
    if (!caption) return null;
    const hashtags = Array.isArray(obj.hashtags)
      ? obj.hashtags.map((h) => String(h).replace(/[^a-zA-Z0-9_]/g, "").toLowerCase()).filter(Boolean).slice(0, 5)
      : [];
    const title = typeof obj.title === "string" ? obj.title.trim().slice(0, 120) : "";
    const gifQuery = typeof obj.gifQuery === "string" && obj.gifQuery.trim() ? obj.gifQuery.trim().slice(0, 60) : idea;
    return { title, caption: caption.slice(0, 600), hashtags, gifQuery };
  } catch {
    return null;
  }
}

async function hfDraft(idea: string): Promise<Draft | null> {
  const token = process.env.HF_TOKEN?.trim();
  if (!token) return null;
  const deadline = Date.now() + 14000;
  for (const model of HF_MODELS) {
    const left = deadline - Date.now();
    if (left < 2500) break;
    try {
      const res = await fetch("https://router.huggingface.co/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          messages: [
            {
              role: "system",
              content:
                "You write short, fun, friendly social media posts for a colorful pixel-art site called Someplace. Reply with JSON only, no markdown: {\"title\": \"short title\", \"caption\": \"1-3 fun sentences\", \"hashtags\": [\"tag1\", \"tag2\", \"tag3\"], \"gifQuery\": \"2-3 words to search a GIF\"}",
            },
            { role: "user", content: "Write a post about: " + idea },
          ],
          max_tokens: 220,
          temperature: 0.8,
        }),
        signal: AbortSignal.timeout(Math.min(left, 9000)),
      });
      if (!res.ok) continue;
      const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      const draft = parseDraft(data.choices?.[0]?.message?.content ?? "", idea);
      if (draft) return draft;
    } catch {
      // try the next model, then fall back to templates
    }
  }
  return null;
}

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user) return bad("Sign in to generate posts.", 401);
  if (!rateLimit("generate:" + user.id, 10, 60 * 60_000)) {
    return bad("You've used all 10 generates for this hour. Try again later!", 429);
  }
  const body = (await request.json().catch(() => null)) as { idea?: string } | null;
  const idea = (body?.idea ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
  if (idea.length < 2) return bad("Type an idea first, like \"a funny post about my cat\".");
  if (textViolation(idea)) return bad("That idea isn't allowed on Someplace. Try a different one.");

  let source: "ai" | "template" = "ai";
  let draft = await hfDraft(idea);
  if (!draft || textViolation(draft.title + " " + draft.caption + " " + draft.hashtags.join(" "))) {
    draft = templateDraft(idea);
    source = "template";
  }
  if (textViolation(draft.title + " " + draft.caption)) draft = { ...draft, title: "", caption: "Something fun for Someplace ✨" };

  const tags = draft.hashtags.filter((h) => !textViolation(h));
  const hashtagLine = tags.map((h) => "#" + h).join(" ");
  const text = hashtagLine && !draft.caption.includes("#") ? draft.caption + "\n\n" + hashtagLine : draft.caption;

  let gif: GifItem | null = null;
  try {
    const found = await searchGifs(draft.gifQuery, user.id);
    const pool = found.items.slice(0, 6);
    gif = pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
  } catch {
    gif = null;
  }

  return json({ ok: true, source, title: draft.title, body: text, tags: tags.join(", "), gif });
}
