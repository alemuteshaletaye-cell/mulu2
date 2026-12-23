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

    if (prefersReduced || typeof window === 'undefined' || window.innerWidth <= 900) {
      if (layerRef.current) {
        layerRef.current.style.transform = 'scale(1.03)';
      }
      return;
    }

    let rafId = 0;
    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;

    const tick = () => {
      const dx = targetX - curX;
      const dy = targetY - curY;
      curX += dx * 0.08;
      curY += dy * 0.08;
      if (parallaxRef) {
        parallaxRef.current.x = curX;
        parallaxRef.current.y = curY;
      }
      if (layerRef.current) {
        layerRef.current.style.transform = `scale(1.06) translate3d(${(curX * 16).toFixed(2)}px, ${(curY * 10).toFixed(2)}px, 0)`;
      }
      if (Math.abs(dx) > 0.002 || Math.abs(dy) > 0.002) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };

    const handleMove = (e: MouseEvent) => {
      if (window.innerWidth <= 900) return;
      targetX = (e.clientX / window.innerWidth) * 2 - 1;
      targetY = (e.clientY / window.innerHeight) * 2 - 1;
      if (!rafId) {
        rafId = requestAnimationFrame(tick);
      }
    };

    window.addEventListener('mousemove', handleMove, { passive: true });
    return () => {
      window.removeEventListener('mousemove', handleMove);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [parallaxRef]);

  const effectiveBrightness = lightsOn ? brightness : 12;
  const isEveningMode = ambiance === 'evening' || darkMode;
  const isCrispMode = ambiance === 'crisp' && !darkMode;

  const dimOpacity = !lightsOn
    ? isEveningMode
      ? 0.78
      : 0.64
    : isEveningMode
    ? Math.max(0.42, Math.min(0.76, ((100 - brightness) / 100) * 0.42 + 0.38))
    : isCrispMode
    ? Math.max(0.02, Math.min(0.36, ((100 - brightness) / 100) * 0.34))
    : Math.max(0.08, Math.min(0.56, ((100 - brightness) / 100) * 0.48 + 0.06));

  const sunGlowOpacity = !lightsOn
    ? 0.05
    : isEveningMode
    ? Math.max(0.28, (effectiveBrightness / 100) * 0.52)
    : isCrispMode
    ? Math.max(0.35, (effectiveBrightness / 100) * 0.92)
    : Math.max(0.32, (effectiveBrightness / 100) * 0.95);

  const imageFilter = !lightsOn
    ? 'brightness(0.42) saturate(0.7) contrast(1.04)'
    : isEveningMode
    ? `brightness(${(0.52 + (brightness / 100) * 0.24).toFixed(2)}) saturate(0.84) contrast(1.08) hue-rotate(8deg)`
    : isCrispMode
    ? `brightness(${(0.92 + (brightness / 100) * 0.34).toFixed(2)}) saturate(1.16) contrast(1.04)`
    : `brightness(${(0.78 + (brightness / 100) * 0.32).toFixed(2)}) saturate(1.12) sepia(0.14)`;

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
          filter: imageFilter,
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

      {/* Morning Warm Sun / Evening Moonlight / Crisp Daylight Radial Glow */}
      <div
        className="absolute inset-0 mix-blend-soft-light transition-all duration-700"
        style={{
          opacity: sunGlowOpacity,
          background: isEveningMode
            ? 'radial-gradient(58% 60% at 78% 18%, rgba(94, 234, 212, 0.45), rgba(30, 58, 138, 0.28) 45%, transparent 78%)'
            : isCrispMode
            ? 'radial-gradient(64% 64% at 50% 18%, rgba(255, 255, 255, 0.78), rgba(209, 250, 229, 0.32) 48%, transparent 76%)'
            : 'radial-gradient(56% 62% at 18% 24%, rgba(255, 224, 150, 0.85), rgba(253, 186, 116, 0.28) 46%, transparent 76%)',
        }}
      />

      {/* Mint-teal subtle sanctuary rim atmospheric bloom */}
      <div
        className="absolute inset-0 transition-all duration-700"
        style={{
          opacity: !lightsOn ? 0.14 : isEveningMode ? 0.42 : 0.3,
          background: isEveningMode
            ? 'radial-gradient(50% 52% at 18% 82%, rgba(45, 212, 191, 0.24), transparent 72%)'
            : 'radial-gradient(42% 45% at 82% 18%, rgba(126, 232, 208, 0.24), transparent 70%)',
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

      {/* REAL ROOM DIM LAYER controlled by brightness slider, lights toggle & ambiance */}
      <div
        className="spatial-dim-overlay absolute inset-0"
        style={{
          opacity: dimOpacity,
          backgroundColor: isEveningMode ? '#0b1220' : '#1b1a14',
        }}
      />
    </div>
  );
};
