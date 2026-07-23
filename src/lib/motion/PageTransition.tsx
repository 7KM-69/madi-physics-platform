"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { gsap } from "./gsap";
import { useReducedMotion } from "./useReducedMotion";

/** Gentle enter for each navigated view. Mounted from app template.tsx. */
export function PageTransition({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el || reduced) return;
    const tween = gsap.fromTo(
      el,
      { autoAlpha: 0, y: 10 },
      { autoAlpha: 1, y: 0, duration: 0.5, ease: "power2.out" },
    );
    return () => {
      tween.kill();
      gsap.set(el, { clearProps: "all" });
    };
  }, [reduced]);

  return (
    <div ref={ref} className="flex flex-1 flex-col">
      {children}
    </div>
  );
}
