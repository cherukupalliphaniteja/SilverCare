/** Aria's face, the same cartoon nurse as in the phone app. */
export function AriaFace({ size = 48 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="10 20 140 110" role="img" aria-label="Aria" className="aria-face">
      <circle cx="80" cy="68" r="44" fill="#5A3825" />
      <circle cx="80" cy="72" r="35" fill="#F6CDA8" />
      <path d="M44 64 C48 38 70 30 84 32 C100 34 114 44 116 64 C104 52 90 48 78 50 C64 52 52 58 44 64 Z" fill="#5A3825" />
      <path d="M50 40 L56 18 H104 L110 40 C96 33 64 33 50 40 Z" fill="#FFFFFF" />
      <rect x="77" y="20" width="6" height="14" fill="#E5484D" />
      <rect x="73" y="24" width="14" height="6" fill="#E5484D" />
      <circle cx="61" cy="84" r="6" fill="#F59AA0" opacity="0.7" />
      <circle cx="99" cy="84" r="6" fill="#F59AA0" opacity="0.7" />
      <g className="aria-blink">
        <ellipse cx="67" cy="72" rx="4" ry="5" fill="#2B2140" />
        <ellipse cx="93" cy="72" rx="4" ry="5" fill="#2B2140" />
      </g>
      <path d="M70 89 Q80 99 90 89 Q80 94 70 89 Z" fill="#B33A4A" />
    </svg>
  );
}
