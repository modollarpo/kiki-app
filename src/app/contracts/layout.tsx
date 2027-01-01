import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Contracts & Downloads | Keekii™",
  description: "Keekii contract templates, PDF downloads, sub-processor list, DPA, and compliance documentation.",
  robots: "index,follow",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
