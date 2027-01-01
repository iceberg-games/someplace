// Passes creations (GIFs, AI pictures) between the create pages and compose/profile pages.
// Uses IndexedDB so files up to the 8 MB GIF limit survive navigation, including on iPhone Safari.

export type CreationFile = { blob: Blob; name: string; type: string };
export type Creation = { files: CreationFile[]; caption?: string; mode?: string; createdAt: number };

const DB_NAME = "someplace-creations";
const STORE = "items";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB unavailable"));
  });
}

export async function saveCreation(key: string, value: Creation): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Could not save"));
    });
    db.close();
  } catch {
    // Fallback for private modes where IndexedDB is blocked.
    try {
      const files = await Promise.all(
        value.files.map(
          (f) =>
            new Promise<{ data: string; name: string; type: string }>((resolve) => {
              const reader = new FileReader();
              reader.onload = () => resolve({ data: String(reader.result), name: f.name, type: f.type });
              reader.readAsDataURL(f.blob);
            }),
        ),
      );
      sessionStorage.setItem("creation:" + key, JSON.stringify({ files, caption: value.caption, mode: value.mode, createdAt: value.createdAt }));
    } catch {
      throw new Error("Your browser couldn't hold onto that file. Try downloading it instead.");
    }
  }
}

export async function takeCreation(key: string): Promise<Creation | null> {
  let found: Creation | null = null;
  try {
    const db = await openDb();
    found = await new Promise<Creation | null>((resolve) => {
      const tx = db.transaction(STORE, "readwrite");
      const store = tx.objectStore(STORE);
      const get = store.get(key);
      get.onsuccess = () => {
        const value = (get.result as Creation | undefined) ?? null;
        if (value) store.delete(key);
        resolve(value);
      };
      get.onerror = () => resolve(null);
    });
    db.close();
  } catch {
    found = null;
  }
  if (found) return found;
  try {
    const raw = sessionStorage.getItem("creation:" + key);
    if (!raw) return null;
    sessionStorage.removeItem("creation:" + key);
    const parsed = JSON.parse(raw) as { files: { data: string; name: string; type: string }[]; caption?: string; mode?: string; createdAt: number };
    const files = parsed.files.map((f) => {
      const [head, b64] = f.data.split(",");
      const bin = atob(b64 ?? "");
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const type = f.type || /data:([^;]+)/.exec(head)?.[1] || "application/octet-stream";
      return { blob: new Blob([bytes], { type }), name: f.name, type };
    });
    return { files, caption: parsed.caption, mode: parsed.mode, createdAt: parsed.createdAt };
  } catch {
    return null;
  }
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
