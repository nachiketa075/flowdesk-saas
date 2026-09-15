import { useMotionValue, useSpring, useTransform } from "framer-motion";
import type { PointerEvent } from "react";

/** Restrained pointer-responsive tilt for decorative (non-interactive) cards.
 * Disabled automatically for touch/pen input and respects the caller's
 * reduced-motion / fine-pointer gate via `enabled`. */
export function usePointerTilt(enabled: boolean) {
  const x = useMotionValue(0.5);
  const y = useMotionValue(0.5);
  const rotateX = useSpring(useTransform(y, [0, 1], [6, -6]), { stiffness: 300, damping: 28 });
  const rotateY = useSpring(useTransform(x, [0, 1], [-6, 6]), { stiffness: 300, damping: 28 });

  function onPointerMove(event: PointerEvent<HTMLElement>) {
    if (!enabled || event.pointerType !== "mouse") return;
    const rect = event.currentTarget.getBoundingClientRect();
    x.set((event.clientX - rect.left) / rect.width);
    y.set((event.clientY - rect.top) / rect.height);
  }

  function onPointerLeave() {
    x.set(0.5);
    y.set(0.5);
  }

  return { rotateX, rotateY, onPointerMove, onPointerLeave };
}
