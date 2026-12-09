import type { Metadata } from "next";

export const metadata: Metadata = { title: "Claim your character" };

export default function SegmentLayout({ children }: { children: React.ReactNode }) {
  return children;
}
