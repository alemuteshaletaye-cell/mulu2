import React, { useEffect, useRef } from 'react';
import sanctuaryHeroImg from '../../assets/images/bole_sanctuary_hero_1797402533852.jpg';
import worshipFellowshipImg from '../../assets/images/bole_worship_fellowship_1797402533465.jpg';
import { AmbianceTheme } from '../../types';

interface SpatialBackdropProps {
  ambiance: AmbianceTheme;
  darkMode: boolean;
  brightness: number; // 1–100
  lightsOn: boolean;
  videoUrl?: string;
  sceneVariant?: 'sanctuary' | 'fellowship';
  parallaxRef?: React.MutableRefObject<{ x: number; y: number }>;
}

/**
 * Full-bleed HAVEN-inspired spatial living sanctuary background.
 * Features gentle mouse parallax, optional looping worship video,
 * warm sunlit radial glow tied to live brightness, edge vignette,
 * and a real #1b1a14 dim layer controlled directly by the brightness slider & lights switch.
 */
export const SpatialBackdrop: React.FC<SpatialBackdropProps> = ({
  ambiance,
  darkMode,
  brightness,
  lightsOn,
  videoUrl,
  sceneVariant = 'sanctuary',
  parallaxRef,
}) => {
  const layerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isDesktop = () => window.innerWidth > 900;

    if (prefersReduced) return;

    let rafId = 0;
    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;

    const handleMove = (e: MouseEvent) => {
      if (!isDesktop()) return;
      targetX = (e.clientX / window.innerWidth) * 2 - 1;
      targetY = (e.clientY / window.innerHeight) * 2 - 1;
    };

    const tick = () => {
      if (isDesktop()) {
        curX += (targetX - curX) * 0.05;
        curY += (targetY - curY) * 0.05;
        if (parallaxRef) {
          parallaxRef.current.x = curX;
          parallaxRef.current.y = curY;
        }
        if (layerRef.current) {
          layerRef.current.style.transform = `scale(1.06) translate3d(${(curX * 16).toFixed(2)}px, ${(curY * 10).toFixed(2)}px, 0)`;
        }
      } else if (layerRef.current) {
        layerRef.current.style.transform = 'scale(1.03)';
      }
      rafId = requestAnimationFrame(tick);
    };

    window.addEventListener('mousemove', handleMove, { passive: true });
    rafId = requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('mousemove', handleMove);
      cancelAnimationFrame(rafId);
    };
  }, [parallaxRef]);

  const effectiveBrightness = lightsOn ? brightness : 12;
  const dimOpacity = lightsOn
    ? Math.max(0.08, Math.min(0.68, ((100 - brightness) / 100) * 0.56 + (darkMode ? 0.22 : 0.08)))
    : darkMode
    ? 0.72
    : 0.62;

  const sunGlowOpacity =
    lightsOn && ambiance !== 'evening' && !darkMode
      ? Math.max(0.08, (effectiveBrightness / 100) * 0.85)
      : lightsOn
      ? Math.max(0.04, (effectiveBrightness / 100) * 0.35)
      : 0.04;

  const bgImage = sceneVariant === 'fellowship' ? worshipFellowshipImg : sanctuaryHeroImg;

  return (
    <div
      aria-hidden="true"
      className="fixed -inset-[3%] pointer-events-none z-0 overflow-hidden bg-[#141714]"
    >
      {/* Parallax Sanctuary Media Layer */}
      <div
        ref={layerRef}
        className="w-full h-full will-change-transform transition-[filter] duration-700"
        style={{
          transform: 'scale(1.05)',
          filter: lightsOn
            ? `brightness(${(0.72 + (brightness / 100) * 0.38).toFixed(2)}) saturate(${darkMode ? '0.92' : '1.08'})`
            : 'brightness(0.45) saturate(0.72)',
        }}
      >
        <img
          src={bgImage}
          alt=""
          className="w-full h-full object-cover object-center"
        />
        {videoUrl && (
          <video
            src={videoUrl}
            poster={bgImage}
            autoPlay
            muted
            loop
            playsInline
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
        )}
      </div>

      {/* Morning Warm Sun Radial Glow (follows live brightness) */}
      <div
        className="absolute inset-0 mix-blend-soft-light transition-opacity duration-700"
        style={{
          opacity: sunGlowOpacity,
          background:
            ambiance === 'evening' || darkMode
              ? 'radial-gradient(48% 55% at 18% 24%, rgba(126, 232, 208, 0.42), transparent 72%)'
              : 'radial-gradient(46% 54% at 18% 26%, rgba(255, 236, 190, 0.65), transparent 72%)',
        }}
      />

      {/* Mint-teal subtle sanctuary rim atmospheric bloom */}
      <div
        className="absolute inset-0 transition-opacity duration-700"
        style={{
          opacity: lightsOn ? 0.32 : 0.14,
          background:
            'radial-gradient(42% 45% at 82% 18%, rgba(126, 232, 208, 0.24), transparent 70%)',
        }}
      />

      {/* Subtle architectural edge vignette */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(75% 70% at 50% 48%, rgba(0, 0, 0, 0.04) 0%, rgba(14, 16, 13, 0.56) 100%)',
        }}
      />

      {/* REAL ROOM DIM LAYER controlled by brightness slider & lights toggle */}
      <div
        className="spatial-dim-overlay absolute inset-0 bg-[#1b1a14]"
        style={{ opacity: dimOpacity }}
      />
    </div>
  );
};
