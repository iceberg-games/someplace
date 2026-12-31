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
  webm: { kind: "video", mime: "video/webm" },
  mp3: { kind: "audio", mime: "audio/mpeg" },
  wav: { kind: "audio", mime: "audio/wav" },
  ogg: { kind: "audio", mime: "audio/ogg" },
  m4a: { kind: "audio", mime: "audio/mp4" },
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

export function classifyUpload(filename: string, _declaredMime: string, size: number): { kind: UploadKind; mime: string } | { error: string } {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  const known = EXT[ext];
  if (!known) return { error: "That file type is not supported." };
  const limit = LIMITS[known.kind];
  if (size <= 0 || size > limit) return { error: `That ${known.kind} is over the size limit.` };
  return { kind: known.kind, mime: known.mime };
}

export function sniff(bytes: Buffer, kind: UploadKind, filename: string): boolean {
  if (bytes.length < 12) return false;
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  if (kind === "image") {
    if (ext === "jpg" || ext === "jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8;
    if (ext === "png") return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
    if (ext === "gif") return bytes.subarray(0, 3).toString() === "GIF";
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
    if (ext === "mp4" || ext === "mov") return bytes.subarray(4, 8).toString() === "ftyp";
    return false;
  }
  if (ext === "glb") return bytes.subarray(0, 4).toString() === "glTF";
  if (ext === "gltf") return bytes.subarray(0, 64).toString("utf8").includes("{");
  if (ext === "obj") return /^(#|v |o |mtllib|vn |vt |f )/m.test(bytes.subarray(0, 200).toString("utf8"));
  if (ext === "fbx") return bytes.length > 16;
  return false;
}

export function safeContentType(mime: string): string {
  return SAFE_SERVE.has(mime) ? mime : "application/octet-stream";
}

export function safeFilename(filename: string): string {
  return filename.replace(/[\r\n"]/g, "").slice(0, 120) || "download";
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
