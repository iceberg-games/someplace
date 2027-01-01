export const AVATAR_OVERLAYS = [{"id":"none","name":"None"},{"id":"cat","name":"Cat ears"},{"id":"devil","name":"Devil horns"},{"id":"halo","name":"Angel halo"},{"id":"crown","name":"Crown"},{"id":"flames","name":"Flames"},{"id":"snow","name":"Snowfall"},{"id":"hearts","name":"Floating hearts"},{"id":"headphones","name":"Headphones"},{"id":"sparkles","name":"Sparkles"},{"id":"mascot","name":"Peeking mascot"},{"id":"owner-rainbow","name":"Rainbow Sovereign (owner only)"}] as const;
export type AvatarOverlay = typeof AVATAR_OVERLAYS[number]['id'];
export function sanitizeAvatarOverlay(value: unknown): AvatarOverlay {
  return AVATAR_OVERLAYS.some((item) => item.id === value) ? value as AvatarOverlay : 'none';
}
