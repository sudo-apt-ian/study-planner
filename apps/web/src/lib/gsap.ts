import { useGSAP } from '@gsap/react';
import gsap from 'gsap';

gsap.registerPlugin(useGSAP);

gsap.defaults({
  ease: 'power2.out',
  duration: 0.35,
});

export const MOTION_CONDITIONS = {
  reduceMotion: '(prefers-reduced-motion: reduce)',
} as const;

export { gsap, useGSAP };
