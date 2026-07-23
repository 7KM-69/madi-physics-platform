"use client";

import { useEffect, useRef } from "react";
import { gsap } from "@/lib/motion/gsap";
import { useReducedMotion } from "@/lib/motion/useReducedMotion";

/**
 * Signature moment: a projectile-motion trajectory that draws itself on load,
 * like a line sketched on a board. Motivated by the subject (physics motion).
 * Renders fully drawn by default; the draw-on animation is layered only when
 * motion is allowed, so reduced-motion users see the complete diagram.
 */
export function ProjectileSketch() {
  const arcRef = useRef<SVGPathElement>(null);
  const ballRef = useRef<SVGCircleElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    const arc = arcRef.current;
    const ball = ballRef.current;
    if (!arc || !ball || reduced) return;

    const len = arc.getTotalLength();
    const ctx = gsap.context(() => {
      gsap.set(arc, { strokeDasharray: len, strokeDashoffset: len });
      gsap.set(ball, { autoAlpha: 0 });
      const tl = gsap.timeline({ delay: 0.35 });
      tl.to(arc, { strokeDashoffset: 0, duration: 1.8, ease: "power2.inOut" });
      tl.to(ball, { autoAlpha: 1, duration: 0.3 }, "-=0.2");
      tl.fromTo(
        ".sketch-label",
        { autoAlpha: 0, y: 6 },
        { autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.12, ease: "power2.out" },
        "-=1.4",
      );
    });
    return () => ctx.revert();
  }, [reduced]);

  return (
    <svg
      viewBox="0 0 400 260"
      className="h-auto w-full text-brand"
      role="img"
      aria-label="مخطّط الحركة المقذوفة: مسار مكافئ لجسم منطلق بزاوية"
      fill="none"
    >
      {/* axes */}
      <path d="M40 30V220H370" stroke="currentColor" strokeOpacity="0.28" strokeWidth="1.4" strokeLinecap="round" />
      {/* tick marks */}
      {[80, 120, 160, 200, 240, 280, 320].map((x) => (
        <line key={x} x1={x} y1="218" x2={x} y2="224" stroke="currentColor" strokeOpacity="0.22" strokeWidth="1.2" />
      ))}
      {/* angle arc */}
      <path d="M40 220 A 26 26 0 0 1 66 214" stroke="currentColor" strokeOpacity="0.5" strokeWidth="1.4" />
      {/* launch vector */}
      <path d="M40 220 76 174" stroke="currentColor" strokeWidth="1.6" strokeOpacity="0.55" markerEnd="url(#arrow)" />
      <defs>
        <marker id="arrow" markerWidth="8" markerHeight="8" refX="5" refY="4" orient="auto">
          <path d="M1 1 6 4 1 7" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </marker>
      </defs>
      {/* trajectory */}
      <path
        ref={arcRef}
        d="M40 220 Q 205 -55 360 220"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeDasharray="4 7"
      />
      {/* projectile */}
      <circle ref={ballRef} cx="360" cy="220" r="5.5" fill="currentColor" />
      {/* labels */}
      <g className="sketch-label" fontFamily="var(--font-mono)" fill="currentColor" fontSize="13">
        <text x="80" y="168">v₀</text>
      </g>
      <g className="sketch-label" fontFamily="var(--font-mono)" fill="currentColor" fillOpacity="0.7" fontSize="12">
        <text x="70" y="212">θ</text>
      </g>
      <g className="sketch-label" fontFamily="var(--font-mono)" fill="currentColor" fillOpacity="0.65" fontSize="11.5">
        <text x="196" y="52">ymax</text>
      </g>
    </svg>
  );
}
