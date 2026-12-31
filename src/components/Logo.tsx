import { APP_NAME } from "@/lib/brand";

export function Logo({ large = false, variant = "transparent" }: { large?: boolean; variant?: "transparent" | "light" | "dark" }) {
  const src = variant === "light" ? "/logo-light.png" : variant === "dark" ? "/logo-dark.png" : "/logo-transparent.png";
  return <img className={`logo pixel${large ? " logo-lg" : ""}`} src={src} alt={APP_NAME} />;
}
