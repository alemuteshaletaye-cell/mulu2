import React, { useEffect, useRef } from 'react';
import { AmbianceTheme } from '../types';

interface AmbientMotionCanvasProps {
  ambiance: AmbianceTheme;
  darkMode: boolean;
  subtle?: boolean;
  videoUrl?: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  hue: 'gold' | 'ivory' | 'blue' | 'rose';
  phase: number;
}

/**
 * Serene living ambient motion engine using HTML5 Canvas + layered CSS waves
 * harmonizing #1B6CA8 (Brand Blue), #D14B72 (Rose Crimson), and #0F172A (Deep Slate Ink),
 * with optional muted worship <video> loop wrapper and prefers-reduced-motion compliance.
 */
export const AmbientMotionCanvas: React.FC<AmbientMotionCanvasProps> = ({
  ambiance,
  darkMode,
  subtle = false,
  videoUrl,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let animId = 0;
    let width = 0;
    let height = 0;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const count = subtle ? 20 : 42;
    const particles: Particle[] = Array.from({ length: count }, (_, idx) => {
      const hues: Particle['hue'][] = ['gold', 'ivory', 'blue', 'rose'];
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.22,
        vy: -0.14 - Math.random() * 0.26,
        radius: subtle ? 1.2 + Math.random() * 1.8 : 1.5 + Math.random() * 2.8,
        alpha: 0.22 + Math.random() * 0.45,
        hue: hues[idx % hues.length],
        phase: Math.random() * Math.PI * 2,
      };
    });

    const getPalette = () => {
      if (ambiance === 'evening' || darkMode) {
        return {
          rayA: 'rgba(27, 108, 168, 0.14)',
          rayB: 'rgba(209, 75, 114, 0.10)',
          waveA: 'rgba(27, 108, 168, 0.16)',
          waveB: 'rgba(209, 75, 114, 0.10)',
          gold: '245, 208, 128',
          ivory: '248, 250, 252',
          blue: '96, 165, 250',
          rose: '244, 114, 182',
        };
      }
      if (ambiance === 'morning') {
        return {
          rayA: 'rgba(245, 194, 107, 0.16)',
          rayB: 'rgba(27, 108, 168, 0.10)',
          waveA: 'rgba(27, 108, 168, 0.10)',
          waveB: 'rgba(209, 75, 114, 0.08)',
          gold: '217, 155, 58',
          ivory: '255, 255, 255',
          blue: '27, 108, 168',
          rose: '209, 75, 114',
        };
      }
      // crisp light
      return {
        rayA: 'rgba(27, 108, 168, 0.09)',
        rayB: 'rgba(209, 75, 114, 0.06)',
        waveA: 'rgba(27, 108, 168, 0.08)',
        waveB: 'rgba(15, 23, 42, 0.05)',
        gold: '180, 140, 68',
        ivory: '255, 255, 255',
        blue: '27, 108, 168',
        rose: '209, 75, 114',
      };
    };

    const drawFrame = (timeMs: number) => {
      const t = timeMs * 0.00045;
      const pal = getPalette();
      ctx.clearRect(0, 0, width, height);

      // 1. Gentle drifting diagonal light rays
      if (!subtle) {
        ctx.save();
        for (let i = 0; i < 3; i++) {
          const offset = Math.sin(t * 0.7 + i * 2.1) * (width * 0.06);
          const xStart = width * (0.12 + i * 0.32) + offset;
          const grad = ctx.createLinearGradient(xStart, 0, xStart + width * 0.18, height * 0.85);
          grad.addColorStop(0, i % 2 === 0 ? pal.rayA : pal.rayB);
          grad.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(xStart, 0);
          ctx.lineTo(xStart + width * 0.16, 0);
          ctx.lineTo(xStart + width * 0.34, height * 0.9);
          ctx.lineTo(xStart + width * 0.08, height * 0.9);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      // 2. Smooth parallax sine waves along bottom edge
      const drawWave = (
        amp: number,
        freq: number,
        speed: number,
        yBase: number,
        fillStyle: string
      ) => {
        ctx.beginPath();
        ctx.moveTo(0, height);
        const step = Math.max(24, Math.floor(width / 28));
        for (let x = 0; x <= width + step; x += step) {
          const y = yBase + Math.sin(x * freq + t * speed) * amp;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(width, height);
        ctx.closePath();
        ctx.fillStyle = fillStyle;
        ctx.fill();
      };

      drawWave(subtle ? 10 : 18, 0.0045, 1.1, height * (subtle ? 0.92 : 0.86), pal.waveA);
      drawWave(subtle ? 8 : 14, 0.0065, -0.85, height * (subtle ? 0.95 : 0.91), pal.waveB);

      // 3. Floating golden/ivory/brand particles
      for (const p of particles) {
        if (!prefersReduced) {
          p.x += p.vx + Math.sin(t + p.phase) * 0.12;
          p.y += p.vy;
          if (p.y < -10) {
            p.y = height + 10;
            p.x = Math.random() * width;
          }
          if (p.x < -10) p.x = width + 10;
          if (p.x > width + 10) p.x = -10;
        }
        const twinkle = 0.65 + 0.35 * Math.sin(t * 2.2 + p.phase);
        const rgb = pal[p.hue];
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${rgb}, ${(p.alpha * twinkle * (subtle ? 0.6 : 1)).toFixed(3)})`;
        ctx.fill();
      }

      if (!prefersReduced) {
        animId = requestAnimationFrame(drawFrame);
      }
    };

    if (prefersReduced) {
      drawFrame(1200);
    } else {
      animId = requestAnimationFrame(drawFrame);
    }

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, [ambiance, darkMode, subtle]);

  const bgGradientClass =
    ambiance === 'evening' || darkMode
      ? 'bg-gradient-to-br from-[#070B14] via-[#0B1528] to-[#121024]'
      : ambiance === 'morning'
      ? 'bg-gradient-to-br from-[#FAFAFB] via-[#F3F7FB] to-[#FAF5F7]'
      : 'bg-gradient-to-br from-[#FAFAFB] via-[#F4F7FA] to-[#FFFFFF]';

  return (
    <div aria-hidden="true" className={`pointer-events-none absolute inset-0 overflow-hidden ${bgGradientClass}`}>
      {/* Optional custom church worship video background loop with contrast scrim */}
      {videoUrl && (
        <div className="absolute inset-0">
          <video
            src={videoUrl}
            autoPlay
            muted
            loop
            playsInline
            className="w-full h-full object-cover opacity-30"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#0F172A]/60 via-[#0F172A]/35 to-[#0F172A]/75" />
        </div>
      )}

      {/* Layered CSS ambient radial light blooms */}
      <div
        className={`absolute -top-28 -left-24 rounded-full blur-3xl ambient-orb ${
          subtle ? 'w-72 h-72 opacity-50' : 'w-[26rem] h-[26rem]'
        } ${
          ambiance === 'morning'
            ? 'bg-amber-300/20 dark:bg-[#1B6CA8]/25'
            : 'bg-[#1B6CA8]/18 dark:bg-[#1B6CA8]/28'
        }`}
      />
      <div
        className={`absolute top-1/3 -right-24 rounded-full blur-3xl ambient-orb ${
          subtle ? 'w-64 h-64 opacity-40' : 'w-96 h-96'
        } bg-[#D14B72]/14 dark:bg-[#D14B72]/22`}
        style={{ animationDelay: '-6s' }}
      />

      {/* Live HTML5 Canvas light rays, parallax waves & floating golden/ivory particles */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full block" />
    </div>
  );
};
