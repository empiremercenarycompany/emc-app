/** Original House Greenmantle masthead mark. Forest mantle, gold rules, no EMC logo reuse. */
export function GazetteCrest({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 640 176" role="img" aria-label="Greenmantle Gazette">
      <rect width="640" height="176" fill="#1B3A2A" />
      <rect x="8" y="8" width="624" height="160" fill="none" stroke="#C4A35A" strokeWidth="2" />
      <rect x="14" y="14" width="612" height="148" fill="none" stroke="#C4A35A" strokeWidth="0.75" />
      <path d="M48 52h176M416 52h176M48 124h176M416 124h176" stroke="#C4A35A" strokeWidth="1" />
      <path
        d="M248 46c18-16 42-24 72-24s54 8 72 24c-10 6-18 16-22 30 14 8 24 22 28 40-22-8-42-12-78-12s-56 4-78 12c4-18 14-32 28-40-4-14-12-24-22-30z"
        fill="#2F6B45"
        stroke="#C4A35A"
        strokeWidth="1.5"
      />
      <path
        d="M286 78c10 22 18 40 34 52 16-12 24-30 34-52-12 8-22 12-34 12s-22-4-34-12z"
        fill="#1B3A2A"
        stroke="#C4A35A"
        strokeWidth="1.25"
      />
      <path d="M320 40v28" stroke="#C4A35A" strokeWidth="1.25" />
      <path d="M304 54c8-10 24-10 32 0" fill="none" stroke="#C4A35A" strokeWidth="1.25" />
      <text
        x="320"
        y="154"
        textAnchor="middle"
        fill="#F4F1E8"
        fontFamily="EB Garamond, Georgia, serif"
        fontSize="22"
        letterSpacing="3"
      >
        GREENMANTLE GAZETTE
      </text>
    </svg>
  );
}
