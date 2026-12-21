"use client";

import { useEffect, useRef, useState } from "react";

export function AnimatedLabel({
  label,
  suffix = "",
}: {
  label: string;
  suffix?: string;
}) {
  const [{ current, previous }, setLabels] = useState<{
    current: string;
    previous?: string;
  }>({ current: label });

  if (label !== current) {
    setLabels({ current: label, previous: current });
  }

  const container = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!previous || !container.current) return;

    // Reduced motion yields an empty list. A newer transition owns its own cleanup.
    const animations = container.current.getAnimations({ subtree: true });
    let cancelled = false;
    Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
      if (!cancelled) setLabels({ current });
    });
    return () => {
      cancelled = true;
    };
  }, [current, previous, suffix]);

  return (
    <span ref={container} className="relative block overflow-hidden">
      <span className="sr-only">{label + suffix}</span>
      {[previous, current].map((text) => {
        if (!text) return null;
        const exiting = text === previous;
        const letters = Array.from(exiting ? text : text + suffix);
        const animation = exiting
          ? "animate-out fade-out slide-out-to-top-[10px]"
          : "animate-in fade-in slide-in-from-bottom-[10px]";

        return (
          <span
            key={text}
            aria-hidden
            className={
              exiting
                ? "absolute inset-0 truncate motion-reduce:hidden"
                : "block truncate"
            }
          >
            {letters.map((letter, index) => (
              <span
                key={index}
                className={`inline-block whitespace-pre ${
                  previous
                    ? `${animation} duration-150 ease-out fill-mode-both motion-reduce:animate-none`
                    : ""
                }`}
                style={{ animationDelay: `${index * 8}ms` }}
              >
                {letter}
              </span>
            ))}
          </span>
        );
      })}
    </span>
  );
}
