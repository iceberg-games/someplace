"use client";
import { APP_NAME } from "@/lib/brand";
import { siteNow, useNewYearSite } from "./NewYearSiteTheme";
import { activeNewYearEvent } from "@/lib/new-year";

export function Logo({ large = false, variant = "transparent" }: { large?: boolean; variant?: "transparent" | "light" | "dark" }) {
  const src = variant === "light" ? "/logo-light.png" : variant === "dark" ? "/logo-dark.png" : "/logo-transparent.png";
  const year = useNewYearSite();
  const birthday = year ? activeNewYearEvent(siteNow())?.kind === "birthday" : false;
  const img = <img className={`logo pixel${large ? " logo-lg" : ""}`} src={src} alt={APP_NAME} />;
  if (!year) return img;
  return <span className={"ny-logo" + (large ? " ny-logo-large" : "")}>{img}<span className="ny-logo-label" aria-hidden="true">{birthday ? "🎂" : "✨"} {year}</span></span>;
}
