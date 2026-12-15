"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { prefersReducedMotion } from "./reduced-motion";

/** 滚动进入视口时才播放入场动画，避免首屏之外的段落提前播完。 */
export function HomeReveal({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (prefersReducedMotion(window)) {
      node.querySelectorAll("[data-reveal]").forEach((child) => child.classList.add("in-view"));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          node.querySelectorAll("[data-reveal]").forEach((child) => child.classList.add("in-view"));
          observer.disconnect();
        }
      },
      { threshold: 0.14 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return <div ref={ref} className={className}>{children}</div>;
}
