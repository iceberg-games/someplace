export async function api(path: string, init?: RequestInit) {
  const response = await fetch(path, { ...init, credentials: "same-origin" });
  const data = await response.json().catch(() => ({}));
  if (response.status === 403 && (path === "/api/auth/login" || path === "/api/auth/google")) {
    window.dispatchEvent(new Event("someplace-check-ban"));
  }
  if (!response.ok) throw new Error(data.error || "Something went wrong");
  return data;
}

export function applyTheme(theme: Record<string, string> | null) {
  const root = document.documentElement;
  if (!theme) return;
  for (const [key, value] of Object.entries(theme)) root.style.setProperty(key, value);
}
