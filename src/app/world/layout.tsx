import type { Metadata } from "next";

export const metadata: Metadata = { title: "World" };

export default function WorldLayout({ children }: { children: React.ReactNode }) {
  return children;
}
