import { randomBytes } from "node:crypto";
import { hashPassword } from "./auth";
import { bannerPng, cubeGlb, photoPng, portraitPng, wavTone } from "./art";
import { query } from "./db";
import { CURATED_STYLES, DEFAULT_SECTIONS, DEFAULT_THEME } from "./theme";

type SeedUser = {
  username: string;
  display: string;
  bio: string;
  ticker: string;
  style: number;
  accent: [number, number, number];
};

const PEOPLE: SeedUser[] = [
  {
    username: "nova_sample",
    display: "Nova",
    bio: "Sample profile. Pixel sketches and late studio nights.",
    ticker: "sample account  ·  drawing in public  ·  not a real person",
    style: 0,
    accent: [224, 177, 90],
  },
  {
    username: "reed_sample",
    display: "Reed",
    bio: "Sample profile. I post small 3D models you can spin around.",
    ticker: "sample account  ·  orbit the cube  ·  downloads on",
    style: 2,
    accent: [125, 205, 192],
  },
  {
    username: "june_sample",
    display: "June",
    bio: "Sample profile. Short loops and profile songs.",
    ticker: "sample account  ·  press play  ·  made for the demo",
    style: 4,
    accent: [231, 160, 176],
  },
  {
    username: "kit_sample",
    display: "Kit",
    bio: "Sample profile. Photos from a made-up afternoon.",
    ticker: "sample account  ·  paper theme  ·  say hello",
    style: 1,
    accent: [138, 75, 18],
  },
];

async function insertMedia(
  ownerId: string,
  kind: string,
  mime: string,
  filename: string,
  bytes: Buffer,
  allowDownload: boolean,
): Promise<string> {
  const id = crypto.randomUUID();
  await query(
    `insert into media (id, owner_id, kind, mime, filename, bytes, byte_size, allow_download)
     values ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [id, ownerId, kind, mime, filename, bytes, bytes.length, allowDownload],
  );
  return id;
}

async function lockSampleAccounts(): Promise<void> {
  await query("update users set is_admin = false where is_sample = true");
  const samples = await query<{ id: string }>("select id from users where is_sample = true");
  for (const sample of samples) {
    const password = await hashPassword(randomBytes(24).toString("hex"));
    await query("update users set password_hash = $2 where id = $1", [sample.id, password]);
    await query("delete from sessions where user_id = $1", [sample.id]);
  }
}

export async function seedIfEmpty(): Promise<void> {
  const existing = await query<{ n: string }>("select count(*)::text as n from users");
  if (Number(existing[0]?.n ?? 0) > 0) {
    await lockSampleAccounts();
    await ensureJojo();
    return;
  }

  const ids: Record<string, string> = {};

  for (const person of PEOPLE) {
    const id = crypto.randomUUID();
    ids[person.username] = id;
    const password = await hashPassword(randomBytes(24).toString("hex"));
    await query(
      `insert into users (id, username, display_name, password_hash, bio, is_sample, is_admin)
       values ($1,$2,$3,$4,$5,true,false)`,
      [id, person.username, person.display, password, person.bio],
    );
    const avatar = await insertMedia(id, "image", "image/png", `${person.username}.png`, portraitPng(person.username.length * 17, person.accent), false);
    const banner = await insertMedia(
      id,
      "image",
      "image/png",
      `${person.username}-banner.png`,
      bannerPng(person.style * 9, person.accent, [18, 16, 28]),
      false,
    );
    const theme = CURATED_STYLES[person.style] ?? DEFAULT_THEME;
    await query(
      `insert into profiles (user_id, avatar_media_id, banner_media_id, ticker_text, ticker_speed, ticker_color, ticker_font, theme, sections, top_friend_ids, layout)
       values ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,'[]'::jsonb,'comfortable')`,
      [
        id,
        avatar,
        banner,
        person.ticker,
        18 + person.style * 2,
        theme.accent,
        person.style === 0 ? "pixel" : "ui",
        JSON.stringify(theme),
        JSON.stringify(DEFAULT_SECTIONS),
      ],
    );
  }

  const pairs: [string, string][] = [
    ["nova_sample", "reed_sample"],
    ["nova_sample", "june_sample"],
    ["reed_sample", "nova_sample"],
    ["june_sample", "kit_sample"],
    ["kit_sample", "nova_sample"],
  ];
  for (const [a, b] of pairs) {
    await query("insert into follows (follower_id, followee_id) values ($1,$2)", [ids[a], ids[b]]);
  }
  await query("update profiles set top_friend_ids = $2::jsonb where user_id = $1", [
    ids.nova_sample,
    JSON.stringify([ids.reed_sample, ids.june_sample, ids.kit_sample]),
  ]);

  const song = await insertMedia(ids.june_sample, "audio", "audio/wav", "june-loop.wav", wavTone(3, 262), true);
  await query("update profiles set song_media_id = $2 where user_id = $1", [ids.june_sample, song]);

  async function post(author: string, body: string, mediaId?: string) {
    const id = crypto.randomUUID();
    await query(
      `insert into posts (id, author_id, body, status, is_sample) values ($1,$2,$3,'published',true)`,
      [id, ids[author], body],
    );
    if (mediaId) await query("insert into post_media (post_id, media_id, position) values ($1,$2,0)", [id, mediaId]);
    return id;
  }

  const photo = await insertMedia(ids.kit_sample, "image", "image/png", "afternoon.png", photoPng(4), true);
  const model = await insertMedia(ids.reed_sample, "model", "model/gltf-binary", "studio-cube.glb", cubeGlb([0.88, 0.69, 0.35]), true);
  const locked = await insertMedia(ids.reed_sample, "model", "model/gltf-binary", "kept-cube.glb", cubeGlb([0.49, 0.8, 0.75]), false);
  const loop = await insertMedia(ids.june_sample, "audio", "audio/wav", "open-loop.wav", wavTone(2, 330), true);

  const p1 = await post("nova_sample", "Sample post. Welcome to Someplace. This account is demo content, not a real person.");
  const p2 = await post("kit_sample", "Sample post. A generated picture, marked so you can tell it apart from real uploads.", photo);
  const p3 = await post("reed_sample", "Sample post. Drag to orbit this cube. Downloads are allowed on this one.", model);
  await post("reed_sample", "Sample post. This model stays view-only because downloads are off.", locked);
  await post("june_sample", "Sample post. A short tone you can play, and download if you want.", loop);

  await query("insert into likes (user_id, post_id) values ($1,$2), ($3,$2)", [ids.reed_sample, p1, ids.june_sample]);
  await query("insert into comments (id, post_id, author_id, body) values ($1,$2,$3,$4)", [
    crypto.randomUUID(),
    p2,
    ids.nova_sample,
    "Sample comment. The light on this one is nice.",
  ]);
  await query("insert into likes (user_id, post_id) values ($1,$2)", [ids.kit_sample, p3]);
  await ensureJojo();
}

const JOJO_THEME = {
  id: "jojo",
  name: "Jojo",
  background: "#1a1024",
  surface: "#2a1838",
  text: "#fff4fb",
  muted: "#d2b8c8",
  accent: "#ff7ab8",
  button: "#7af0d2",
  buttonText: "#14201c",
  border: "#4a2d5c",
  fontUi: "outfit",
  fontDisplay: "fraunces",
  radius: 20,
  density: "comfortable",
};

async function ensureJojo(): Promise<void> {
  const existing = await query<{ id: string }>("select id from users where username = 'jojo_test'");
  if (existing[0]) return;
  const id = crypto.randomUUID();
  const password = await hashPassword(randomBytes(24).toString("hex"));
  await query(
    `insert into users (id, username, display_name, password_hash, bio, is_sample, is_admin)
     values ($1,'jojo_test','Jojo (test account)',$2,$3,false,false)`,
    [id, password, "Test account for Colin. Custom colors, a banner, an avatar, and moving profile text, so you can try reporting, hiding, and blocking."],
  );
  const avatar = await insertMedia(id, "image", "image/png", "jojo-avatar.png", portraitPng(91, [255, 122, 184]), false);
  const banner = await insertMedia(id, "image", "image/png", "jojo-banner.png", bannerPng(21, [255, 122, 184], [26, 16, 36]), false);
  const photo = await insertMedia(id, "image", "image/png", "jojo-hello.png", photoPng(18), true);
  await query(
    `insert into profiles (user_id, avatar_media_id, banner_media_id, ticker_text, ticker_speed, ticker_color, ticker_font, theme, sections, top_friend_ids, layout, apply_theme_to_app)
     values ($1,$2,$3,$4,16,$5,'pixel',$6::jsonb,$7::jsonb,'[]'::jsonb,'comfortable',false)`,
    [
      id,
      avatar,
      banner,
      "jojo test account  ·  hi colin  ·  try hide or block",
      "#ff7ab8",
      JSON.stringify(JOJO_THEME),
      JSON.stringify(DEFAULT_SECTIONS),
    ],
  );
  const postId = crypto.randomUUID();
  await query(
    `insert into posts (id, author_id, body, status, is_sample) values ($1,$2,$3,'published',false)`,
    [postId, id, "Hi Colin! This is a test post from Jojo. Try removing it or blocking me 👋"],
  );
  await query("insert into post_media (post_id, media_id, position) values ($1,$2,0)", [postId, photo]);
}
