import type { Metadata } from "next";
import { postShareMetadata } from "@/lib/share-metadata";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return postShareMetadata(id, "watch");
}

export default function SharedPostLayout({ children }: { children: React.ReactNode }) {
  return children;
}
