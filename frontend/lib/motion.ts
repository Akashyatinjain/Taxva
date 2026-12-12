import type { Variants } from 'framer-motion';

export const MOTION_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const fadeUpTransition = {
  duration: 0.22,
  ease: MOTION_EASE,
};

export const subtleFadeUp: Variants = {
  hidden: { opacity: 0, y: 10 },
  visible: { opacity: 1, y: 0, transition: fadeUpTransition },
};

export const subtlePanel: Variants = {
  hidden: { opacity: 0, y: 6, scale: 0.99 },
  visible: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.18, ease: MOTION_EASE } },
  exit: { opacity: 0, y: 4, scale: 0.99, transition: { duration: 0.14, ease: MOTION_EASE } },
};
