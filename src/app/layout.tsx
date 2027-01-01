import type { Metadata, Viewport } from "next";
import { Fraunces, IBM_Plex_Mono, Literata, Outfit, Press_Start_2P } from "next/font/google";
import { APP_DESCRIPTION, APP_NAME } from "@/lib/brand";
import { publicSiteUrl, shareMetadata } from "@/lib/share-metadata";
import "./globals.css";
import { MiniPlayer } from "@/components/MiniPlayer";
import "./personalization.css";
import { PersonalizationRuntime } from "@/components/PersonalizationRuntime";
import { SensitiveMediaGuard } from "@/components/GameViolence";
import { chosenAppIcon } from "@/lib/app-icon-server";
import { ConnectionStatus } from "@/components/ConnectionStatus";
import { BanStatus } from "@/components/BanStatus";
import { PixelConfetti } from "@/components/PixelConfetti";
import { NewYearBanner } from "@/components/NewYearBanner";
import { NewYearSiteTheme } from "@/components/NewYearSiteTheme";
import { activeNewYearEvent } from "@/lib/new-year";
import { NewYearLiveFireworks } from "@/components/NewYearLiveFireworks";
import "./new-year.css";
import "./new-year-site.css";

const outfit = Outfit({ subsets: ["latin"], variable: "--font-outfit" });
const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces" });
const literata = Literata({ subsets: ["latin"], variable: "--font-literata" });
const plex = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "600"], variable: "--font-plex" });
const pixel = Press_Start_2P({ subsets: ["latin"], weight: "400", variable: "--font-pixel" });

export async function generateMetadata(): Promise<Metadata> {
  const icon = await chosenAppIcon();
  const v = encodeURIComponent(icon);
  return {
  manifest: "/api/app-manifest?v=" + v,
  ...shareMetadata(APP_NAME, APP_DESCRIPTION, "/og.jpg"),
  metadataBase: new URL(publicSiteUrl()),
  title: APP_NAME,
  description: APP_DESCRIPTION,
  applicationName: APP_NAME,
  icons: {
    icon: [
      { url: "/api/app-icon?size=32&v=" + v, sizes: "32x32", type: "image/png" },
      { url: "/api/app-icon?size=192&v=" + v, sizes: "192x192", type: "image/png" },
    ],
    apple: "/api/app-icon?size=180&v=" + v,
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
    <html lang="en" data-new-year-site={activeNewYearEvent() ? String(activeNewYearEvent()!.year) : undefined} data-birthday-site={activeNewYearEvent()?.kind === "birthday" ? "true" : undefined} suppressHydrationWarning>
      <body className={`${outfit.variable} ${fraunces.variable} ${literata.variable} ${plex.variable} ${pixel.variable}`}>
        <ConnectionStatus />
        <NewYearSiteTheme />
        <NewYearBanner />
        <NewYearLiveFireworks />
        <BanStatus />
        <PixelConfetti />
        <PersonalizationRuntime />
        <SensitiveMediaGuard />
        <MiniPlayer />
        {children}
      </body>
    </html>
  );
}
