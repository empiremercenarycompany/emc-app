import type { Metadata } from "next";

export const metadata: Metadata = { title: "Session loot" };

export default function SegmentLayout({ children }: { children: React.ReactNode }) {
  return children;
}
