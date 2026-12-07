export function BrandMark({ size = 26 }: { size?: number }) {
  return (
    <svg
      className="brand-logo"
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
    >
      <rect className="logo-bg" x="1" y="1" width="62" height="62" rx="14" strokeWidth="2" />
      <rect className="logo-rail" x="14" y="14" width="5.5" height="36" rx="2.75" />
      <rect className="logo-rail" x="25" y="14.5" width="25" height="6.5" rx="3.25" />
      <rect className="logo-rail-dim" x="25" y="28.75" width="7.5" height="6.5" rx="3.25" />
      <rect className="logo-mask" x="35.5" y="28" width="15.5" height="8" rx="3.6" />
      <rect className="logo-rail" x="25" y="43" width="19" height="6.5" rx="3.25" />
    </svg>
  )
}
