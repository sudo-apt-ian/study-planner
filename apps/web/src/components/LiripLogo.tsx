import { useId } from 'react';

interface LiripLogoProps {
  className?: string;
}

export function LiripLogo({ className = 'w-8 h-8' }: LiripLogoProps) {
  const clipId = useId();

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      role="img"
      aria-label="Lirip the Alamid mascot"
      className={className}
    >
      <defs>
        <clipPath id={clipId}>
          <circle cx="32" cy="32" r="30" />
        </clipPath>
      </defs>

      {/* Monochrome circular badge (flips cleanly between Light & Dark mode) */}
      <circle cx="32" cy="32" r="30" fill="var(--color-ink)" />

      <g clipPath={`url(#${clipId})`}>
        {/* Curled Palm Civet tail sweeping up the right edge (Octocat-style silhouette) */}
        <path
          d="M41 56 C51 54 56 46.5 54.5 39.5 C53.5 35.5 50 35 49.5 37.8"
          stroke="var(--color-surface-elevated)"
          strokeWidth="4.8"
          strokeLinecap="round"
        />

        {/* Alamid bust anchored smoothly to bottom edge */}
        <path
          d="M17.5 64 C18 52.5 21.5 45 26 42.5 L38 42.5 C42.5 45 46 52.5 46.5 64 Z"
          fill="var(--color-surface-elevated)"
        />

        {/* Alamid head with rounded-pointed palm civet ears and tapered snout */}
        <path
          d="M18.2 26.2
             C15.8 20.6 15.2 14.4 17.4 12.6
             C19.6 10.8 24.2 14.5 26.8 18.8
             C28.5 18.1 30.2 17.8 32 17.8
             C33.8 17.8 35.5 18.1 37.2 18.8
             C39.8 14.5 44.4 10.8 46.6 12.6
             C48.8 14.4 48.2 20.6 45.8 26.2
             C47.6 28.4 48.5 31 48.2 33.8
             C47.7 38.2 43.2 41.8 38.2 43.2
             C36.2 43.8 34.1 44.2 32 44.2
             C29.9 44.2 27.8 43.8 25.8 43.2
             C20.8 41.8 16.3 38.2 15.8 33.8
             C15.5 31 16.4 28.4 18.2 26.2 Z"
          fill="var(--color-surface-elevated)"
        />

        {/* Inner ear cutouts */}
        <path
          d="M18.9 16.4 C19.8 15.8 22.1 17.6 23.2 19.9 C21.2 20.7 19.6 22 18.8 23.2 C18 20.4 18 17.1 18.9 16.4 Z"
          fill="var(--color-ink)"
        />
        <path
          d="M45.1 16.4 C44.2 15.8 41.9 17.6 40.8 19.9 C42.8 20.7 44.4 22 45.2 23.2 C46 20.4 46 17.1 45.1 16.4 Z"
          fill="var(--color-ink)"
        />

        {/* Signature Alamid forehead stripe / subtle coffee-bean mark */}
        <ellipse cx="32" cy="23.2" rx="1.6" ry="3.2" fill="var(--color-ink)" />

        {/* Signature Palm Civet bandit eye-masks */}
        <ellipse
          cx="24.6"
          cy="31"
          rx="5.1"
          ry="4.3"
          transform="rotate(-10 24.6 31)"
          fill="var(--color-ink)"
        />
        <ellipse
          cx="39.4"
          cy="31"
          rx="5.1"
          ry="4.3"
          transform="rotate(10 39.4 31)"
          fill="var(--color-ink)"
        />

        {/* Bright focused eyes */}
        <circle cx="25.2" cy="30.8" r="2.1" fill="var(--color-surface-elevated)" />
        <circle cx="38.8" cy="30.8" r="2.1" fill="var(--color-surface-elevated)" />

        {/* Dainty civet nose and subtle smile */}
        <path
          d="M29.8 36.1 C29.8 35.3 30.8 34.9 32 34.9 C33.2 34.9 34.2 35.3 34.2 36.1 C34.2 37.1 32.9 38.2 32 38.2 C31.1 38.2 29.8 37.1 29.8 36.1 Z"
          fill="var(--color-ink)"
        />
        <path
          d="M29.4 39.8 Q32 41.7 34.6 39.8"
          stroke="var(--color-ink)"
          strokeWidth="1.65"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}
