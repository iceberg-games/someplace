declare module "jpeg-js" {
  export function decode(
    data: Buffer | Uint8Array,
    opts?: { useTArray?: boolean; maxMemoryUsageInMB?: number },
  ): { width: number; height: number; data: Uint8Array };
  export function encode(
    imgData: { data: Buffer | Uint8Array; width: number; height: number },
    quality?: number,
  ): { data: Buffer; width: number; height: number };
}

declare module "pngjs" {
  export class PNG {
    width: number;
    height: number;
    data: Buffer;
    static sync: {
      read(buffer: Buffer): PNG;
      write(png: PNG): Buffer;
    };
    constructor(options: { width: number; height: number });
  }
}
