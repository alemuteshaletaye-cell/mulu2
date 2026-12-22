import React, { useEffect, useRef } from 'react';

interface SpatialWindowFrameProps {
  children: React.ReactNode;
  parallaxRef?: React.MutableRefObject<{ x: number; y: number }>;
  className?: string;
}

/**
 * Floating visionOS frosted-glass container that gently tilts in 3D with mouse parallax
 * on desktop (>900px) and flattens cleanly for touch/scroll on mobile and reduced-motion.
 */
export const SpatialWindowFrame: React.FC<SpatialWindowFrameProps> = ({
  children,
  parallaxRef,
  className = '',
}) => {
  const frameRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!parallaxRef) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let rafId = 0;
    const tick = () => {
      if (frameRef.current) {
        if (window.innerWidth > 900) {
          const sx = parallaxRef.current.x;
          const sy = parallaxRef.current.y;
          // Gentle, comfortable 3D tilt (stays crisp & readable)
          frameRef.current.style.transform = `perspective(1600px) rotateY(${(sx * 2.2).toFixed(2)}deg) rotateX(${(-sy * 1.6).toFixed(2)}deg) translate3d(${(sx * -8).toFixed(2)}px, ${(sy * -6).toFixed(2)}px, 0)`;
        } else {
          frameRef.current.style.transform = 'none';
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [parallaxRef]);

  return (
    <div
      ref={frameRef}
      className={`glass spatial-enter rounded-[32px] sm:rounded-[42px] will-change-transform ${className}`}
    >
      {children}
    </div>
  );
};
