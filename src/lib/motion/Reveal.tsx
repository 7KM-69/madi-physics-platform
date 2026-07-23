"use client";

import { useEffect, useRef, type ElementType, type ReactNode } from "react";
import { gsap } from "./gsap";
import { useReducedMotion } from "./useReducedMotion";

interface RevealProps {
  children: ReactNode;
  as?: ElementType;
  className?: string;
  /** Seconds of entrance delay. */
  delay?: number;
  /** Upward travel distance in px. */
  y?: number;
  /** Stagger direct children instead of animating the wrapper as one block. */
  stagger?: boolean;
}

/**
 * Scroll-reveal entrance. SSR renders content fully visible; the hidden start
 * state is applied client-side only when motion is allowed, so a failed script
 * or a reduced-motion user never sees a blank section.
 */
export function Reveal({
  children,
  as,
  className,
  delay = 0,
  y = 16,
  stagger = false,
}: RevealProps) {
  const Tag = (as ?? "div") as ElementType;
  const ref = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el || reduced) return;

    const ctx = gsap.context(() => {
      const targets = stagger
        ? gsap.utils.toArray<HTMLElement>(":scope > *", el)
        : [el];

      gsap.fromTo(
        targets,
        { autoAlpha: 0, y },
        {
          autoAlpha: 1,
          y: 0,
          duration: 0.7,
          delay,
          ease: "power3.out",
          stagger: stagger ? 0.08 : 0,
          scrollTrigger: {
            trigger: el,
            start: "top 88%",
            once: true,
          },
        },
      );
    }, el);

    return () => ctx.revert();
  }, [reduced, delay, y, stagger]);

  return (
    <Tag ref={ref} className={className}>
      {children}
    </Tag>
  );
}
