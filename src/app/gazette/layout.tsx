import type { Metadata } from "next";
import "@/components/gazette/gazette.css";

export const metadata: Metadata = { title: "Greenmantle Gazette" };

export default function GazetteLayout({ children }: { children: React.ReactNode }) {
  return children;
}
