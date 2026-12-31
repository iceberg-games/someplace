export const LIMITS = {
  image: 8 * 1024 * 1024,
  video: 32 * 1024 * 1024,
  audio: 12 * 1024 * 1024,
  model: 16 * 1024 * 1024,
  text: 2000,
  comment: 500,
  bio: 280,
  ticker: 140,
} as const;

export const BLOCK_VIOLATION = "Your video was terminated for violating our services";
export const BLOCK_FAILURE = "Something went wrong";
export const CHECKING = "Checking your upload...";
