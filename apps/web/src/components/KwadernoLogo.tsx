interface KwadernoLogoProps {
  className?: string;
}

export function KwadernoLogo({ className = 'w-8 h-8' }: KwadernoLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect x="2" y="2" width="32" height="32" rx="9" fill="#1B6B52" />
      <rect x="8.5" y="7.5" width="19" height="21" rx="3" fill="#FAF9F6" />
      <path d="M13 7.5V28.5" stroke="#1B6B52" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M21 7.5H24.5V14.5L22.75 13L21 14.5V7.5Z" fill="#C97A1A" />
      <path
        d="M16 17.5H24"
        stroke="#1B6B52"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.85"
      />
      <path
        d="M16 21.5H22"
        stroke="#1B6B52"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.55"
      />
    </svg>
  );
}
