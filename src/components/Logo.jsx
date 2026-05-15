export function Logo({ size = 36 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-label="TeraSEO">
      <defs>
        <linearGradient id="logoGrad" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop stopColor="#01696f" />
          <stop offset="1" stopColor="#006494" />
        </linearGradient>
      </defs>
      <rect width="36" height="36" rx="10" fill="url(#logoGrad)" />
      <path d="M8 13h20M12 18h16M16 23h12" stroke="white" strokeWidth="2.3" strokeLinecap="round" />
    </svg>
  )
}
