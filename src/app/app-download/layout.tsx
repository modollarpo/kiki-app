import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Download Keekii App | Keekii™",
  description: "Download Keekii for iOS, Android, or install as a PWA. Full campaign management, AI agents, and SyncBrain voice.",
  robots: "index,follow",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
