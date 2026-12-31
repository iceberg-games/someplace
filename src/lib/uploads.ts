import { LIMITS } from "./limits";

export type UploadKind = "image" | "video" | "audio" | "model";

const EXT: Record<string, { kind: UploadKind; mime: string }> = {
  jpg: { kind: "image", mime: "image/jpeg" },
  jpeg: { kind: "image", mime: "image/jpeg" },
  png: { kind: "image", mime: "image/png" },
  webp: { kind: "image", mime: "image/webp" },
  gif: { kind: "image", mime: "image/gif" },
  mp4: { kind: "video", mime: "video/mp4" },
  mov: { kind: "video", mime: "video/quicktime" },
  m4v: { kind: "video", mime: "video/mp4" },
  webm: { kind: "video", mime: "video/webm" },
  mp3: { kind: "audio", mime: "audio/mpeg" },
  wav: { kind: "audio", mime: "audio/wav" },
  ogg: { kind: "audio", mime: "audio/ogg" },
  m4a: { kind: "audio", mime: "audio/mp4" },
  heic: { kind: "image", mime: "image/heic" },
  heif: { kind: "image", mime: "image/heic" },
  glb: { kind: "model", mime: "model/gltf-binary" },
  gltf: { kind: "model", mime: "model/gltf+json" },
  obj: { kind: "model", mime: "model/obj" },
  fbx: { kind: "model", mime: "application/octet-stream" },
};

const SAFE_SERVE = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/heic",
  "video/mp4",
  "video/quicktime",
  "video/webm",
  "audio/mpeg",
  "audio/wav",
  "audio/ogg",
  "audio/mp4",
  "model/gltf-binary",
  "model/gltf+json",
  "model/obj",
  "application/octet-stream",
]);

export const USER_STORAGE_LIMIT = 200 * 1024 * 1024;
export const USER_UPLOADS_PER_HOUR = 40;

function extension(filename: string): string {
  const dot = filename.lastIndexOf(".");
  return dot >= 0 ? filename.slice(dot + 1).toLowerCase() : "";
}

function knownType(ext: string): { kind: UploadKind; mime: string } | undefined {
  return Object.prototype.hasOwnProperty.call(EXT, ext) ? EXT[ext] : undefined;
}

const MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/heic": "heic",
  "image/heif": "heif",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/webm": "webm",
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
};

function typeFromMime(mime: string): string | undefined {
  return Object.prototype.hasOwnProperty.call(MIME_EXT, mime.toLowerCase()) ? MIME_EXT[mime.toLowerCase()] : undefined;
}

export function classifyUpload(filename: string, declaredMime: string, size: number): { kind: UploadKind; mime: string } | { error: string } {
  const ext = extension(filename);
  const known = knownType(ext) ?? ((!ext || filename === "blob") ? knownType(typeFromMime(declaredMime) ?? "") : undefined);
  if (!known) {
    return { error: "That file type is not supported. Use a JPG, PNG, GIF, WebP or HEIC image, an MP4, MOV or WebM video, an MP3, WAV, OGG or M4A audio file, or a GLB, GLTF, OBJ or FBX 3D model." };
  }
  if (size <= 0) return { error: "That file is empty. Choose another file." };
  const limit = LIMITS[known.kind];
  if (size > limit) return { error: "File too big (max " + Math.round(limit / 1024 / 1024) + " MB for " + known.kind + ")." };
  return { kind: known.kind, mime: known.mime };
}

export function sniff(bytes: Buffer, kind: UploadKind, filename: string): boolean {
  if (bytes.length < 12) return false;
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  if (kind === "image") {
    if (ext === "jpg" || ext === "jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8;
    if (ext === "png") return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
    if (ext === "gif") return ["GIF87a", "GIF89a"].includes(bytes.subarray(0, 6).toString());
    if (ext === "heic" || ext === "heif") return detectMedia(bytes, "") === "heic";
    if (ext === "webp") return bytes.subarray(0, 4).toString() === "RIFF" && bytes.subarray(8, 12).toString() === "WEBP";
    return false;
  }
  if (kind === "audio") {
    if (ext === "wav") return bytes.subarray(0, 4).toString() === "RIFF";
    if (ext === "mp3") return bytes.subarray(0, 3).toString() === "ID3" || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0);
    if (ext === "ogg") return bytes.subarray(0, 4).toString() === "OggS";
    if (ext === "m4a") return bytes.subarray(4, 8).toString() === "ftyp";
    return false;
  }
  if (kind === "video") {
    if (ext === "webm") return bytes[0] === 0x1a && bytes[1] === 0x45;
    if (ext === "mp4" || ext === "mov" || ext === "m4v") {
      const box = bytes.subarray(4, 8).toString();
      return box === "ftyp" || (ext === "mov" && ["moov", "mdat", "wide", "free", "skip"].includes(box));
    }
    return false;
  }
  if (ext === "glb") return bytes.subarray(0, 4).toString() === "glTF";
  if (ext === "gltf") return bytes.subarray(0, 64).toString("utf8").includes("{");
  if (ext === "obj") return /^(#|v |o |mtllib|vn |vt |f )/m.test(bytes.subarray(0, 200).toString("utf8"));
  if (ext === "fbx") return bytes.length > 16;
  return false;
}

/** Detect safe browser media by its contents, since phones sometimes omit or misname extensions. */
function detectMedia(bytes: Buffer, declaredMime: string): string | null {
  if (bytes.length < 12) return null;
  const head = bytes.subarray(0, 6).toString("ascii");
  if (head === "GIF87a" || head === "GIF89a") return "gif";
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpg";
  if (bytes.subarray(0, 4).toString() === "RIFF") {
    const format = bytes.subarray(8, 12).toString();
    if (format === "WEBP") return "webp";
    if (format === "WAVE") return "wav";
  }
  if (bytes.subarray(4, 8).toString() === "ftyp") {
    const brand = bytes.subarray(8, 12).toString();
    if (["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1"].includes(brand)) return "heic";
    if (brand === "avif" || brand === "avis") return null;
    if (["M4A ", "M4B "].includes(brand) || declaredMime.toLowerCase().startsWith("audio/")) return "m4a";
    if (brand === "qt  ") return "mov";
    return "mp4";
  }
  if (bytes.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))) return "webm";
  if (bytes.subarray(0, 4).toString() === "OggS") return "ogg";
  if (bytes.subarray(0, 3).toString() === "ID3") return "mp3";
  if (declaredMime.toLowerCase() === "audio/mpeg" && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) return "mp3";
  return null;
}

export function isEmptyPickerFile(file: File): boolean {
  return file.size === 0 && (file.name === "" || file.name === "undefined");
}

export function inspectUpload(file: File, bytes: Buffer):
  | { kind: UploadKind; mime: string; filename: string }
  | { error: string } {
  let filename = file.name || "upload";
  const ext = extension(filename);
  let candidate = classifyUpload(filename, file.type, bytes.length);
  const detected = detectMedia(bytes, file.type);

  if (!("error" in candidate) && sniff(bytes, candidate.kind, knownType(ext) ? filename : filename + "." + (typeFromMime(file.type) ?? ""))) {
    if (!knownType(ext)) filename += "." + (typeFromMime(file.type) ?? "");
    return { ...candidate, filename };
  }

  // Recover missing or incorrect extensions only when the bytes are a supported media format.
  const obviouslyUnsupported = ["svg", "html", "htm", "js", "exe", "pdf", "zip"].includes(ext);
  if (detected && !obviouslyUnsupported && (!ext || filename === "upload" || !knownType(ext) || knownType(ext)?.kind !== "model")) {
    const base = knownType(ext) ? filename.slice(0, filename.lastIndexOf(".")) : filename;
    filename = base + "." + detected;
    candidate = classifyUpload(filename, file.type, bytes.length);
    if ("error" in candidate) return candidate;
    return { ...candidate, filename };
  }
  if ("error" in candidate) return candidate;
  return { error: "This file could not be read as the selected file type. It may be damaged or renamed. Try exporting it again as JPG, PNG, GIF, MP4 or MP3." };
}

export function safeContentType(mime: string): string {
  return SAFE_SERVE.has(mime) ? mime : "application/octet-stream";
}

export function safeFilename(filename: string): string {
  return filename.replace(/[^\x20-\x7e]|["\\]/g, "_").slice(0, 120) || "download";
}

export function imageDimensions(bytes: Buffer): { width: number; height: number } | null {
  if (bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50) {
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  }
  if (bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < bytes.length) {
      if (bytes[offset] !== 0xff) break;
      const marker = bytes[offset + 1];
      const size = bytes.readUInt16BE(offset + 2);
      if (marker >= 0xc0 && marker <= 0xc3) {
        return { height: bytes.readUInt16BE(offset + 5), width: bytes.readUInt16BE(offset + 7) };
      }
      offset += 2 + size;
    }
  }
  if (bytes.length >= 10 && bytes.subarray(0, 3).toString() === "GIF") {
    return { width: bytes.readUInt16LE(6), height: bytes.readUInt16LE(8) };
  }
  return null;
}

export function imageTooLarge(bytes: Buffer): boolean {
  const size = imageDimensions(bytes);
  if (!size) return false;
  if (size.width < 1 || size.height < 1) return true;
  return size.width > 4096 || size.height > 4096 || size.width * size.height > 4096 * 4096;
}
