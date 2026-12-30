"use client";

import { useState } from "react";

export function LootImage({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <p className="sheet-note">Image link did not load.</p>;
  return (
    <p>
      <img
        src={src}
        alt=""
        style={{ maxWidth: "100%", height: "auto" }}
        onError={() => setFailed(true)}
      />
    </p>
  );
}
