import type { Metadata, Viewport } from "next";
import { Fraunces, IBM_Plex_Mono, Literata, Outfit, Press_Start_2P } from "next/font/google";
import { APP_DESCRIPTION, APP_NAME } from "@/lib/brand";
import { publicSiteUrl, shareMetadata } from "@/lib/share-metadata";
import "./globals.css";
import { ConnectionStatus } from "@/components/ConnectionStatus";
import { BanStatus } from "@/components/BanStatus";
import { PixelConfetti } from "@/components/PixelConfetti";

const outfit = Outfit({ subsets: ["latin"], variable: "--font-outfit" });
const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces" });
const literata = Literata({ subsets: ["latin"], variable: "--font-literata" });
const plex = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "600"], variable: "--font-plex" });
const pixel = Press_Start_2P({ subsets: ["latin"], weight: "400", variable: "--font-pixel" });

export async function generateMetadata(): Promise<Metadata> {
  return {
  ...shareMetadata(APP_NAME, APP_DESCRIPTION, "/og.jpg"),
  metadataBase: new URL(publicSiteUrl()),
  title: APP_NAME,
  description: APP_DESCRIPTION,
  applicationName: APP_NAME,
  icons: {
    icon: [
      { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
  appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: "black-translucent" },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#12101c",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${outfit.variable} ${fraunces.variable} ${literata.variable} ${plex.variable} ${pixel.variable}`}>
        <ConnectionStatus />
        <BanStatus />
        <PixelConfetti />
        {children}
      </body>
    </html>
  );
}
