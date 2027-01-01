"use client";

import Image from "next/image";
import { useTheme } from "@/components/providers/ThemeProvider";

// Theme-aware Keekii logo SVG (k-arrow variant, light/dark aware).
export function Wordmark({ width = 110, height = 38 }: { width?: number; height?: number }) {
  const { theme } = useTheme();
  const src = theme === "light"
    ? "/images/k-arrow-dark.svg"
    : "/images/k-arrow-white.svg";

  return (
    <Image
      src={src}
      alt="Keekii"
      width={width}
      height={height}
      style={{ flexShrink: 0 }}
    />
  );
}
