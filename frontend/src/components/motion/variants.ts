import type { Variants } from "framer-motion";

const easeOut = [0.22, 1, 0.36, 1] as const;

export const pageEnter: Variants = {
  hidden: { opacity: 0, y: 16, scale: 0.99 },
  visible: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.28, ease: easeOut } },
};
export const fadeIn: Variants = { hidden: { opacity: 0 }, visible: { opacity: 1, transition: { duration: 0.25 } } };
export const fadeUp: Variants = { hidden: { opacity: 0, y: 10 }, visible: { opacity: 1, y: 0, transition: { duration: 0.32, ease: easeOut } } };
export const staggerContainer: Variants = { hidden: {}, visible: { transition: { staggerChildren: 0.06, delayChildren: 0.02 } } };
export const staggerItem: Variants = fadeUp;
export const cardEnter: Variants = { hidden: { opacity: 0, y: 14, scale: 0.97 }, visible: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.35, ease: easeOut } } };
export const cardHover = { y: -5, scale: 1.012, transition: { duration: 0.2, ease: easeOut } } as const;
export const cardTap = { scale: 0.985, transition: { duration: 0.12 } } as const;
export const modalVariants: Variants = {
  hidden: { opacity: 0, scale: 0.93, y: 18 },
  visible: { opacity: 1, scale: 1, y: 0, transition: { duration: 0.26, ease: easeOut } },
  exit: { opacity: 0, scale: 0.95, y: 10, transition: { duration: 0.16 } },
};
export const dropdownVariants: Variants = {
  hidden: { opacity: 0, scale: 0.94, y: -8 },
  visible: { opacity: 1, scale: 1, y: 0, transition: { duration: 0.2, ease: easeOut } },
  exit: { opacity: 0, scale: 0.96, y: -4, transition: { duration: 0.14 } },
};
export const toastVariants: Variants = {
  hidden: { opacity: 0, y: 10, scale: 0.96 },
  visible: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.24, ease: easeOut } },
  exit: { opacity: 0, scale: 0.96, transition: { duration: 0.15 } },
};
