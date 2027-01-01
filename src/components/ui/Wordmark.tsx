"use client";

import Image from "next/image";
import { useTheme } from "@/components/providers/ThemeProvider";

// Theme-aware Keekii wordmark SVG.
// The standalone K icon (kiki.png) is intentionally left untouched.
export function Wordmark({ width = 110, height = 38 }: { width?: number; height?: number }) {
  const { theme } = useTheme();
  const src = theme === "light"
    ? "/images/kiki-wordmark-dark.svg"
    : "/images/kiki-wordmark-white.svg";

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
