export function QuietArtwork({ small = false }: { small?: boolean }) {
  return (
    <svg className={small ? "quiet-art small" : "quiet-art"} viewBox="0 0 320 174" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={small ? "sky-small" : "sky"} x1="160" y1="0" x2="160" y2="170" gradientUnits="userSpaceOnUse"><stop stopColor="#DCE5DC" /><stop offset="1" stopColor="#EDF0E6" /></linearGradient>
        <clipPath id={small ? "arch-small" : "arch"}><path d="M76 170V85a84 84 0 0 1 168 0v85z" /></clipPath>
      </defs>
      <g clipPath={`url(#${small ? "arch-small" : "arch"})`}>
        <path d="M76 170V85a84 84 0 0 1 168 0v85z" fill={`url(#${small ? "sky-small" : "sky"})`} />
        <circle cx="178" cy="67" r="26" fill="#EDD5AD" />
        <path d="M53 159c38-53 68-54 106-26s70-9 103-6v52H53z" fill="#BCCDBD" />
        <path d="M43 170c65-33 92-11 139-34s68 9 85 10v38H43z" fill="#91AB9A" />
        <path d="M163 126c-33 24 37 20-3 47" stroke="#E9E7D6" strokeWidth="5" />
        <path d="M110 50h15m-23 6h21m82 30h18" stroke="#F5F5E9" strokeWidth="2" strokeLinecap="round" />
      </g>
      <path d="M76 169V85a84 84 0 0 1 168 0v84M64 170h192" stroke="#768F7C" strokeOpacity=".24" />
      <path d="M257 169c-10-30-11-62 3-88m-8 40c-24-1-18-16-18-16s17-3 18 16Zm0 16c23-8 18-21 18-21s-18 0-18 21Zm5-40c-18-8-10-21-10-21s14 3 10 21Z" stroke="#718975" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M53 155c-3-14 0-24 3-32m-3 20c-12-3-11-12-11-12s9 1 11 12Z" stroke="#90A18D" strokeWidth="1.4" />
      <circle cx="57" cy="62" r="2" fill="#CAA782" /><circle cx="269" cy="47" r="1.8" fill="#CAA782" />
      <path d="m37 89 3 3 3-3m224 58 3 3 3-3" stroke="#B7B8A6" strokeLinecap="round" />
    </svg>
  );
}

export function WaveMark({ className = "" }: { className?: string }) {
  return <span className={`wave-mark ${className}`} aria-hidden="true"><i /><i /><i /><i /><i /></span>;
}
