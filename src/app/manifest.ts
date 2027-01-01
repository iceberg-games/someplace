import type { MetadataRoute } from "next";
import { chosenAppIcon, dynamicManifest } from "@/lib/app-icon-server";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  return dynamicManifest(await chosenAppIcon());
}
