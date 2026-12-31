import { createPublicKey, createVerify } from "node:crypto";

export type GoogleTokenPayload = {
  sub: string;
  email: string;
  email_verified: boolean;
  name?: string;
  picture?: string;
  aud: string;
  iss: string;
  exp: number;
};

type GoogleJwk = Record<string, unknown> & { kid?: string; alg?: string; use?: string };

let cachedKeys: { keys: GoogleJwk[]; fetchedAt: number } | null = null;
const CACHE_TTL_MS = 3600 * 1000;

export function getGoogleClientId(): string | null {
  const id = process.env.GOOGLE_CLIENT_ID?.trim() ?? "";
  return id.length > 0 ? id : null;
}

export function getOwnerGoogleEmails(): string[] {
  const raw = process.env.OWNER_GOOGLE_EMAILS?.trim();
  const list = raw && raw.length > 0 ? raw : "cadavis84@gmail.com";
  return list
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

export function isOwnerGoogleEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return getOwnerGoogleEmails().includes(email.trim().toLowerCase());
}

async function fetchGoogleJwks(forceRefresh = false): Promise<GoogleJwk[]> {
  if (!forceRefresh && cachedKeys && Date.now() - cachedKeys.fetchedAt < CACHE_TTL_MS) {
    return cachedKeys.keys;
  }
  const res = await fetch("https://www.googleapis.com/oauth2/v3/certs", { cache: "no-store" });
  if (!res.ok) throw new Error("Could not fetch Google signing keys.");
  const data = (await res.json()) as { keys?: GoogleJwk[] };
  const keys = Array.isArray(data.keys) ? data.keys : [];
  cachedKeys = { keys, fetchedAt: Date.now() };
  return keys;
}

function decodeBase64Url(segment: string): Buffer {
  const padded = segment.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((segment.length + 3) % 4);
  return Buffer.from(padded, "base64");
}

export async function verifyGoogleIdToken(credential: string): Promise<GoogleTokenPayload> {
  const clientId = getGoogleClientId();
  if (!clientId) throw new Error("Google sign-in is not configured.");

  const parts = credential.split(".");
  if (parts.length !== 3) throw new Error("Invalid Google credential.");

  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(decodeBase64Url(headerB64).toString("utf8")) as { alg?: string; kid?: string };
  const payload = JSON.parse(decodeBase64Url(payloadB64).toString("utf8")) as GoogleTokenPayload;

  if (header.alg !== "RS256" || !header.kid) {
    throw new Error("Unsupported Google token header.");
  }

  let keys = await fetchGoogleJwks(false);
  let jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) {
    keys = await fetchGoogleJwks(true);
    jwk = keys.find((k) => k.kid === header.kid);
  }
  if (!jwk) throw new Error("Google signing key not found.");

  const publicKey = createPublicKey({ key: jwk as JsonWebKey, format: "jwk" });
  const verifier = createVerify("RSA-SHA256");
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const signature = decodeBase64Url(sigB64);
  if (!verifier.verify(publicKey, signature)) {
    throw new Error("Google token signature verification failed.");
  }

  const now = Math.floor(Date.now() / 1000);
  if (payload.aud !== clientId) throw new Error("Google token audience mismatch.");
  if (payload.iss !== "https://accounts.google.com" && payload.iss !== "accounts.google.com") {
    throw new Error("Google token issuer mismatch.");
  }
  if (!payload.exp || payload.exp < now - 60) throw new Error("Google token expired.");
  if (!payload.sub || !payload.email || !payload.email_verified) {
    throw new Error("Google account email must be verified.");
  }

  return payload;
}
