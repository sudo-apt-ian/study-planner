export const LIRIP_BAYBAYIN = 'ᜎᜒᜇᜒᜉ᜔';

interface LiripLogoProps {
  className?: string;
}

export function LiripLogo({ className = 'w-8 h-8' }: LiripLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* Heritage forest-green rounded tile */}
      <rect x="2" y="2" width="32" height="32" rx="9" fill="#1B6B52" />
      <rect
        x="3.25"
        y="3.25"
        width="29.5"
        height="29.5"
        rx="7.75"
        stroke="#FAF9F6"
        strokeOpacity="0.16"
        strokeWidth="1"
      />
      {/* Warm gold i-kudlit (ᜒ) above Baybayin La — forming Li (ᜎᜒ) */}
      <circle cx="18" cy="10.2" r="2.25" fill="#E59A3C" />
      {/* Stylized calligraphic Baybayin La (ᜎ) wave stroke */}
      <path
        d="M9.75 24.75C9.75 18.8 12.6 15.2 15.35 15.2C17.2 15.2 18 17.05 18 19.35C18 17.05 19.15 15.2 21.1 15.2C23.85 15.2 26.25 18.55 26.25 23.6C26.25 25.35 24.95 26.5 23.25 26.5C21.6 26.5 20.65 25.35 20.65 23.75"
        stroke="#FAF9F6"
        strokeWidth="2.55"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Subtle quill/page underline accent */}
      <path
        d="M11.5 28.4H17.5"
        stroke="#E59A3C"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeOpacity="0.85"
      />
    </svg>
  );
}
