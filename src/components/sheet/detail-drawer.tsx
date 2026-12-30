"use client";

import { useEffect, useRef, type ReactNode } from "react";

export function DetailDrawer({
  title,
  eyebrow,
  onClose,
  children,
}: {
  title: string;
  eyebrow?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const startY = useRef<number | null>(null);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="sheet-backdrop sheet-play-backdrop" onClick={onClose}>
      <div
        className="sheet-panel-pop sheet-play-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sheet-play-drawer-title"
        onClick={(event) => event.stopPropagation()}
        onPointerDown={(event) => {
          startY.current = event.clientY;
        }}
        onPointerUp={(event) => {
          if (startY.current != null && event.clientY - startY.current > 70) onClose();
          startY.current = null;
        }}
      >
        <div className="sheet-grab" aria-hidden="true" />
        <div className="sheet-head">
          <div>
            {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
            <h2 id="sheet-play-drawer-title">{title}</h2>
          </div>
          <button type="button" className="sheet-close" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </div>
        {children}
        <p className="sheet-hint">Tap outside, swipe down or press Esc to close</p>
      </div>
    </div>
  );
}
