import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Expand,
  ExternalLink,
  Lightbulb,
  Minimize2,
  Music2,
  Pause,
  Play,
  RotateCcw,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import sanctuaryHeroImg from '../../assets/images/bole_sanctuary_real.jpg';
import worshipFellowshipImg from '../../assets/images/bole_worship_fellowship_1797402533465.jpg';
import { WorshipSong } from '../../types';

/* ============================================================
 * 1. SLIDING SPRING PILL TAB BAR (Top Center)
 * ============================================================ */
export interface SpatialTabItem<T extends string> {
  id: T;
  label: string;
  icon: React.ReactNode;
  badge?: number;
}

interface SpatialPillTabsProps<T extends string> {
  items: SpatialTabItem<T>[];
  activeId: T;
  onSelect: (id: T) => void;
  extraButton?: React.ReactNode;
  ariaLabel?: string;
}

export function SpatialPillTabs<T extends string>({
  items,
  activeId,
  onSelect,
  extraButton,
  ariaLabel = 'ዋና የእይታ መምረጫ',
}: SpatialPillTabsProps<T>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [indicator, setIndicator] = useState<{ left: number; width: number }>({
    left: 6,
    width: 96,
  });

  useLayoutEffect(() => {
    const update = () => {
      const btn = btnRefs.current[activeId];
      if (btn) {
        setIndicator({ left: btn.offsetLeft, width: btn.offsetWidth });
      }
    };
    update();
    window.addEventListener('resize', update);
    const t = window.setTimeout(update, 60);
    return () => {
      window.removeEventListener('resize', update);
      window.clearTimeout(t);
    };
  }, [activeId, items.length]);

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label={ariaLabel}
      className="glass relative inline-flex items-center gap-1 p-1.5 rounded-full overflow-x-auto no-scrollbar max-w-full"
    >
      {/* Spring-sliding white active indicator pill */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1.5 bottom-1.5 rounded-full bg-white shadow-md"
        style={{
          left: `${indicator.left}px`,
          width: `${indicator.width}px`,
          transition:
            'left 0.65s cubic-bezier(0.34, 1.56, 0.64, 1), width 0.65s cubic-bezier(0.34, 1.56, 0.64, 1)',
        }}
      />

      {items.map((item) => {
        const active = item.id === activeId;
        return (
          <button
            key={item.id}
            ref={(el) => {
              btnRefs.current[item.id] = el;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSelect(item.id)}
            className={`relative z-10 min-h-[42px] px-4 py-2 rounded-full text-xs sm:text-[13px] font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors duration-200 ${
              active ? 'text-[#1b1d19]' : 'text-white/85 hover:text-white'
            }`}
          >
            <span className="shrink-0">{item.icon}</span>
            <span>{item.label}</span>
            {typeof item.badge === 'number' && item.badge > 0 && (
              <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold font-mono-num inline-flex items-center justify-center shadow-sm">
                {item.badge > 99 ? '99+' : item.badge}
              </span>
            )}
          </button>
        );
      })}

      {extraButton && <div className="relative z-10 shrink-0 pl-0.5">{extraButton}</div>}
    </div>
  );
}

/* ============================================================
 * 2. LIVE SANCTUARY CAMERA TILE (with Scanlines, Clock & Expand)
 * ============================================================ */
interface SanctuaryCameraTileProps {
  title: string;
  subtitle: string;
  feedMode: 'sanctuary' | 'fellowship';
  videoUrl?: string;
  compact?: boolean;
  onNotify?: (msg: string) => void;
}

export const SanctuaryCameraTile: React.FC<SanctuaryCameraTileProps> = ({
  title,
  subtitle,
  feedMode,
  videoUrl,
  compact = false,
  onNotify,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [clock, setClock] = useState(() =>
    new Date().toLocaleTimeString('en-GB', { hour12: false })
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      setClock(new Date().toLocaleTimeString('en-GB', { hour12: false }));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const imgSrc = feedMode === 'fellowship' ? worshipFellowshipImg : sanctuaryHeroImg;

  const tileContent = (isFs: boolean) => (
    <div
      role="button"
      tabIndex={0}
      aria-label={isFs ? 'ካሜራውን አሳንስ' : 'ቀጥታ እይታውን አስፋ'}
      onClick={() => {
        setExpanded((v) => !v);
        if (!isFs && onNotify) onNotify(`${title} ቀጥታ እይታ ተከፍቷል`);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setExpanded((v) => !v);
        }
      }}
      className={`group relative overflow-hidden cursor-pointer select-none border border-white/18 bg-[#121614] ${
        isFs
          ? 'w-full max-w-5xl aspect-video rounded-[32px] shadow-2xl'
          : `w-full rounded-[28px] ${compact ? 'aspect-[16/9]' : 'h-[230px] sm:h-[260px]'}`
      }`}
    >
      {/* Slow Ken Burns Sanctuary Feed or Live Worship Video */}
      {videoUrl && feedMode === 'sanctuary' ? (
        <video
          src={videoUrl}
          poster={imgSrc}
          autoPlay
          muted
          loop
          playsInline
          className="w-full h-full object-cover object-center contrast-105"
          style={{ transform: 'scale(1.12)' }}
        />
      ) : (
        <img
          key={feedMode}
          src={imgSrc}
          alt={title}
          className="w-full h-full object-cover object-center ken-burns-slow contrast-105 art-wipe-in"
        />
      )}

      {/* Subtle CRT Scanlines */}
      <div className="scanlines absolute inset-0 opacity-45" />

      {/* Top & bottom contrast gradients */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(12,16,14,0.52) 0%, transparent 32%, transparent 56%, rgba(10,14,12,0.82) 100%)',
        }}
      />

      {/* Top bar: Live pulsing chip & Ticking Clock */}
      <div className="absolute top-3.5 inset-x-3.5 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/35 backdrop-blur-md border border-white/18 text-[11px] font-semibold text-white">
          <span className="w-2 h-2 rounded-full bg-[#7ee8d0] animate-pulse" />
          ቀጥታ
        </span>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/35 backdrop-blur-md border border-white/15 font-mono-num text-[11px] font-medium text-white/95">
          REC · {clock}
        </span>
      </div>

      {/* Bottom caption + Expand indicator */}
      <div className="absolute bottom-3.5 inset-x-4 flex items-end justify-between gap-3 text-white">
        <div className="min-w-0">
          <p className="text-sm sm:text-base font-bold truncate leading-tight">{title}</p>
          <p className="text-[11px] text-white/75 truncate mt-0.5">{subtitle}</p>
        </div>
        <span className="w-9 h-9 rounded-full bg-white/15 backdrop-blur-md border border-white/25 flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-110">
          {isFs ? <Minimize2 className="w-4 h-4" /> : <Expand className="w-4 h-4" />}
        </span>
      </div>
    </div>
  );

  return (
    <>
      {tileContent(false)}
      {expanded && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xl flex items-center justify-center p-4 sm:p-8"
          onClick={() => setExpanded(false)}
        >
          <div className="w-full flex justify-center" onClick={(e) => e.stopPropagation()}>
            {tileContent(true)}
          </div>
        </div>
      )}
    </>
  );
};

/* ============================================================
 * 3. REAL PRAYER & BIBLE STUDY COUNTDOWN / FILL-UP DIAL
 * ============================================================ */
export type TimerGoalMode = 'prayer' | 'bible';

function playCompletionChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99]; // C5 -> E5 -> G5 gentle chord
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.22;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.15);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 1.2);
    });
    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 2200);
  } catch {
    // Ignore audio context restrictions
  }
}

function fmtCountdown(totalSec: number): string {
  const s = Math.max(0, Math.ceil(totalSec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

interface PrayerGoalDialProps {
  title: string;
  subtitle?: string;
  value: number;
  min?: number;
  max?: number;
  unit?: string;
  active?: boolean;
  onChange: (nextVal: number) => void;
  onToggleActive?: () => void;
  onCommit?: (finalVal: number) => void;
  onComplete?: (mode: TimerGoalMode, minutes: number) => void;
  badgeText?: string;
}

export const PrayerGoalDial: React.FC<PrayerGoalDialProps> = ({
  title,
  value,
  min = 1,
  max = 120,
  unit = 'ደቂቃ',
  onChange,
  onCommit,
  onComplete,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef(false);
  const endTimeRef = useRef<number | null>(null);
  const latestValRef = useRef(value);
  latestValRef.current = value;

  const [mode, setMode] = useState<TimerGoalMode>('prayer');
  const [running, setRunning] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [remainingSec, setRemainingSec] = useState<number>(value * 60);
  const [draftMin, setDraftMin] = useState<string>(String(value));

  const totalSec = Math.max(60, value * 60);

  // Sync draft & remaining time when target minutes change while idle
  useEffect(() => {
    setDraftMin(String(value));
    if (!running && !completed) {
      setRemainingSec(value * 60);
    }
  }, [value, running, completed]);

  const remainingSecRef = useRef(remainingSec);
  remainingSecRef.current = remainingSec;
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  // Real wall-clock anchored countdown timer (interval created once per run)
  useEffect(() => {
    if (!running) {
      endTimeRef.current = null;
      return;
    }
    if (endTimeRef.current === null) {
      endTimeRef.current = Date.now() + remainingSecRef.current * 1000;
    }
    const id = window.setInterval(() => {
      if (endTimeRef.current === null) return;
      const leftMs = endTimeRef.current - Date.now();
      if (leftMs <= 0) {
        window.clearInterval(id);
        endTimeRef.current = null;
        setRemainingSec(0);
        setRunning(false);
        setCompleted(true);
        playCompletionChime();
        try {
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            new Notification(
              mode === 'prayer' ? 'የጸሎት ጊዜዎ ተጠናቋል!' : 'የመጽሐፍ ቅዱስ ጥናት ጊዜዎ ተጠናቋል!',
              { body: `${value} ${unit} በተሳካ ሁኔታ ጨርሰዋል — እግዚአብሔር ይባርክዎ!` }
            );
          }
        } catch {
          // ignore notification error
        }
        onCompleteRef.current?.(mode, value);
      } else {
        setRemainingSec(leftMs / 1000);
      }
    }, 200);
    return () => window.clearInterval(id);
  }, [mode, running, unit, value]);

  const size = 260;
  const cx = size / 2;
  const cy = size / 2;
  const r = 104;
  const startDeg = -135;
  const sweepDeg = 270;

  // When running or completed, ring FILLS smoothly from 0% -> 100% elapsed!
  // When idle (never started), ring previews the selected minute ratio.
  const isInProgress = running || remainingSec < totalSec - 0.5 || completed;
  const elapsedPct = completed
    ? 1
    : isInProgress
    ? Math.max(0, Math.min(1, (totalSec - remainingSec) / totalSec))
    : Math.max(0, Math.min(1, (value - min) / (max - min)));

  const currentDeg = startDeg + elapsedPct * sweepDeg;

  const polarToXY = (degFromTop: number, radius: number) => {
    const rad = ((degFromTop - 90) * Math.PI) / 180;
    return { x: cx + radius * Math.cos(rad), y: cy + radius * Math.sin(rad) };
  };

  const describeArc = (fromDeg: number, toDeg: number, radius: number) => {
    const s = polarToXY(fromDeg, radius);
    const e = polarToXY(toDeg, radius);
    const largeArc = Math.abs(toDeg - fromDeg) > 180 ? 1 : 0;
    return `M ${s.x.toFixed(2)} ${s.y.toFixed(2)} A ${radius} ${radius} 0 ${largeArc} 1 ${e.x.toFixed(2)} ${e.y.toFixed(2)}`;
  };

  const knobPos = polarToXY(currentDeg, r);

  const ticks = useMemo(() => {
    return Array.from({ length: 31 }, (_, i) => {
      const deg = startDeg + (i / 30) * sweepDeg;
      const major = i % 5 === 0;
      const outer = polarToXY(deg, r - 22);
      const inner = polarToXY(deg, r - (major ? 34 : 29));
      const lit = (running || completed) ? deg <= currentDeg + 0.5 : deg <= currentDeg + 0.5 && isInProgress;
      return { i, major, outer, inner, lit };
    });
  }, [completed, currentDeg, isInProgress, running]);

  const updateFromPointer = (clientX: number, clientY: number) => {
    if (running) return;
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);
    let deg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
    if (deg > 180) deg -= 360;
    const clamped = Math.max(startDeg, Math.min(startDeg + sweepDeg, deg));
    const nextRatio = (clamped - startDeg) / sweepDeg;
    const nextVal = Math.max(min, Math.min(max, Math.round(min + nextRatio * (max - min))));
    latestValRef.current = nextVal;
    setCompleted(false);
    setRemainingSec(nextVal * 60);
    onChange(nextVal);
  };

  const applyMinutes = (raw: number) => {
    const clamped = Math.max(min, Math.min(max, Math.round(raw || 1)));
    setRunning(false);
    setCompleted(false);
    endTimeRef.current = null;
    setRemainingSec(clamped * 60);
    setDraftMin(String(clamped));
    onChange(clamped);
    onCommit?.(clamped);
  };

  const handleToggleStart = () => {
    if (completed) {
      setCompleted(false);
      setRemainingSec(totalSec);
      endTimeRef.current = Date.now() + totalSec * 1000;
      setRunning(true);
      return;
    }
    if (running) {
      setRunning(false);
      endTimeRef.current = null;
    } else {
      try {
        if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
          Notification.requestPermission().catch(() => {});
        }
      } catch {
        // ignore
      }
      const nextLeft = remainingSec <= 1 ? totalSec : remainingSec;
      setRemainingSec(nextLeft);
      endTimeRef.current = Date.now() + nextLeft * 1000;
      setRunning(true);
    }
  };

  const handleReset = () => {
    setRunning(false);
    setCompleted(false);
    endTimeRef.current = null;
    setRemainingSec(totalSec);
  };

  const modeLabel = mode === 'prayer' ? 'ጸሎት' : 'መጽሐፍ ቅዱስ ጥናት';

  return (
    <div className="spatial-card p-5 sm:p-6 flex flex-col justify-between gap-4">
      {/* Header + Mode Switch */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base sm:text-lg font-bold tracking-tight text-white truncate">
            {title}
          </h3>
          <div className="mt-1 inline-flex items-center gap-2 text-xs font-medium text-white/75">
            <span
              className="w-2 h-2 rounded-full"
              style={{
                backgroundColor: completed
                  ? '#e3fbb0'
                  : running
                  ? '#7ee8d0'
                  : 'rgba(255,255,255,0.4)',
                boxShadow: running || completed ? '0 0 10px #7ee8d0' : 'none',
              }}
            />
            <span>
              {completed
                ? `የ${modeLabel} ጊዜዎ ተጠናቋል ✓`
                : running
                ? `${modeLabel} በመሙላት ላይ · ${Math.round(elapsedPct * 100)}%`
                : `ደቂቃ ይሙሉና ጀምር ይበሉ`}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={handleReset}
          aria-label="ሰዓቱን እንደገና ጀምር"
          className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-white/85 transition-transform duration-300 hover:-rotate-45 shrink-0"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>

      {/* Mode Selector: ጸሎት | መጽሐፍ ቅዱስ ጥናት */}
      <div className="flex items-center gap-1 p-1 rounded-full bg-white/10 border border-white/14">
        <button
          type="button"
          onClick={() => {
            setMode('prayer');
            setCompleted(false);
          }}
          className={`flex-1 min-h-[36px] px-3 py-1 rounded-full text-xs font-semibold transition-all ${
            mode === 'prayer' ? 'bg-white text-[#0c2b27] shadow-sm' : 'text-white/75 hover:text-white'
          }`}
        >
          ጸሎት
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('bible');
            setCompleted(false);
          }}
          className={`flex-1 min-h-[36px] px-3 py-1 rounded-full text-xs font-semibold transition-all ${
            mode === 'bible' ? 'bg-white text-[#0c2b27] shadow-sm' : 'text-white/75 hover:text-white'
          }`}
        >
          መጽሐፍ ቅዱስ ጥናት
        </button>
      </div>

      {/* Interactive 270° SVG Fill-Up Radial Timer Dial */}
      <div className="relative mx-auto w-[212px] h-[212px] sm:w-[232px] sm:h-[232px] flex items-center justify-center select-none touch-none">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${size} ${size}`}
          className={`w-full h-full overflow-visible ${running ? 'cursor-default' : 'cursor-pointer'}`}
          onPointerDown={(e) => {
            if (running) return;
            draggingRef.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            updateFromPointer(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (!draggingRef.current) return;
            updateFromPointer(e.clientX, e.clientY);
          }}
          onPointerUp={(e) => {
            if (!draggingRef.current) return;
            draggingRef.current = false;
            try {
              e.currentTarget.releasePointerCapture(e.pointerId);
            } catch {
              // ignore
            }
            onCommit?.(latestValRef.current);
          }}
        >
          <defs>
            <linearGradient id="havenMintArc" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#e3fbb0" />
              <stop offset="48%" stopColor="#8ef0d6" />
              <stop offset="100%" stopColor="#3cc4b4" />
            </linearGradient>
            <filter id="havenArcGlow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="5" result="blur" />
            </filter>
          </defs>

          {/* Dark Recessed Track */}
          <path
            d={describeArc(startDeg, startDeg + sweepDeg, r)}
            fill="none"
            stroke="rgba(22, 26, 23, 0.55)"
            strokeWidth="22"
            strokeLinecap="round"
          />

          {/* Glowing Mint Progress Arc */}
          {(running || completed) && elapsedPct > 0.005 && (
            <path
              d={describeArc(startDeg, currentDeg, r)}
              fill="none"
              stroke="url(#havenMintArc)"
              strokeWidth="22"
              strokeLinecap="round"
              filter="url(#havenArcGlow)"
              opacity="0.6"
            />
          )}

          {/* Crisp Mint Arc (fills from 0 -> 100% during countdown) */}
          {elapsedPct > 0.005 && (
            <path
              d={describeArc(startDeg, currentDeg, r)}
              fill="none"
              stroke={running || completed ? 'url(#havenMintArc)' : 'rgba(142,240,214,0.48)'}
              strokeWidth="22"
              strokeLinecap="round"
            />
          )}

          {/* 31 Tick Marks */}
          {ticks.map((t) => (
            <line
              key={t.i}
              x1={t.outer.x}
              y1={t.outer.y}
              x2={t.inner.x}
              y2={t.inner.y}
              stroke={t.lit ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.22)'}
              strokeWidth={t.major ? '2.4' : '1.4'}
              strokeLinecap="round"
            />
          ))}

          {/* Knob */}
          <circle
            cx={knobPos.x}
            cy={knobPos.y}
            r="11"
            fill="#ffffff"
            stroke={running || completed ? '#0c2b27' : 'rgba(0,0,0,0.3)'}
            strokeWidth="2.5"
            style={{ filter: 'drop-shadow(0 3px 8px rgba(0,0,0,0.35))' }}
          />
        </svg>

        {/* Center Play / Pause / Done Control */}
        <button
          type="button"
          onClick={handleToggleStart}
          aria-label={running ? 'ሰዓቱን አቁም' : 'ሰዓቱን ጀምር'}
          className="absolute w-16 h-16 rounded-full bg-[#191d1a]/92 border border-white/22 flex items-center justify-center text-white transition-transform duration-200 hover:scale-105 active:scale-95"
          style={{
            boxShadow: running
              ? '0 0 0 8px rgba(126, 232, 208, 0.2), 0 0 28px rgba(126, 232, 208, 0.4)'
              : completed
              ? '0 0 0 8px rgba(227, 251, 176, 0.28), 0 0 32px rgba(227, 251, 176, 0.5)'
              : '0 8px 20px rgba(0,0,0,0.35)',
          }}
        >
          {completed ? (
            <Bell className="w-6 h-6 text-[#e3fbb0] animate-bounce" />
          ) : running ? (
            <Pause className="w-6 h-6 text-[#8ef0d6] fill-current" />
          ) : (
            <Play className="w-6 h-6 text-[#8ef0d6] fill-current ml-0.5" />
          )}
        </button>
      </div>

      {/* Live Countdown Readout + Completion Notification */}
      <div className="text-center space-y-1">
        <p className="text-3xl sm:text-4xl font-bold tracking-tight font-mono-num text-white leading-none">
          {fmtCountdown(remainingSec)}
        </p>
        {completed ? (
          <p className="text-xs font-bold text-[#e3fbb0]">
            የ{modeLabel} ጊዜዎ ተጠናቋል! እግዚአብሔር ይባርክዎ!
          </p>
        ) : (
          <p className="text-[11px] text-white/68">
            {running
              ? `${modeLabel} · ሲያልቅ ወዲያውኑ በድምጽና መልዕክት ያሳውቅዎታል`
              : `ከ${min}–${max} ${unit} ይምረጡ ወይም ክቡን ያንቀሳቅሱ`}
          </p>
        )}
      </div>

      {/* Direct Minute Input + Quick Presets */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/12">
        <div className="flex items-center gap-1.5">
          {[5, 15, 30].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => applyMinutes(preset)}
              className={`min-h-[34px] px-2.5 py-1 rounded-full text-[11px] font-bold font-mono-num transition-colors ${
                value === preset
                  ? 'bg-[#7ee8d0] text-[#0c2b27]'
                  : 'bg-white/10 text-white/80 hover:bg-white/20'
              }`}
            >
              {preset}ደ
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            applyMinutes(Number(draftMin));
          }}
          className="flex items-center gap-1.5"
        >
          <input
            type="number"
            min={min}
            max={max}
            aria-label="ደቂቃ ያስገቡ"
            value={draftMin}
            onChange={(e) => setDraftMin(e.target.value)}
            onBlur={() => applyMinutes(Number(draftMin))}
            className="spatial-input w-16 min-h-[34px] px-2 py-1 rounded-full text-xs font-mono-num text-center focus:outline-none"
          />
          <span className="text-[11px] text-white/70">{unit}</span>
          <button
            type="button"
            onClick={handleToggleStart}
            className="spatial-mint-btn min-h-[34px] px-3.5 py-1 rounded-full text-[11px] whitespace-nowrap"
          >
            {completed ? 'ደግመህ ጀምር' : running ? 'አቁም' : 'ጀምር'}
          </button>
        </form>
      </div>
    </div>
  );
};

/* ============================================================
 * 4. MORNING DEVOTION SCENE PILL (with Ripple + Spinning Sun)
 * ============================================================ */
interface MorningScenePillProps {
  title: string;
  subtitle: string;
  onActivate: () => void;
}

export const MorningScenePill: React.FC<MorningScenePillProps> = ({
  title,
  subtitle,
  onActivate,
}) => {
  const [rippleKey, setRippleKey] = useState(0);
  const [spinning, setSpinning] = useState(false);

  const handlePlay = () => {
    setRippleKey((k) => k + 1);
    setSpinning(false);
    requestAnimationFrame(() => setSpinning(true));
    window.setTimeout(() => setSpinning(false), 2400);
    onActivate();
  };

  return (
    <div className="spatial-card relative overflow-hidden rounded-full px-3.5 py-2.5 flex items-center justify-between gap-3 min-h-[70px]">
      {rippleKey > 0 && (
        <span
          key={rippleKey}
          aria-hidden="true"
          className="scene-ripple pointer-events-none absolute left-8 top-1/2 -mt-12 -ml-12 w-24 h-24 rounded-full bg-[#e3fbb0]/45"
        />
      )}

      <div className="relative z-10 flex items-center gap-3 min-w-0">
        <div className="w-12 h-12 rounded-full spatial-mint-btn flex items-center justify-center shrink-0">
          <Sun className={`w-5 h-5 text-[#0c2b27] ${spinning ? 'sun-spin-scene' : ''}`} />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-bold text-white truncate leading-tight">{title}</p>
          <p className="text-[11px] text-white/70 truncate mt-0.5">{subtitle}</p>
        </div>
      </div>

      <button
        type="button"
        onClick={handlePlay}
        aria-label={title}
        className="relative z-10 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center text-white shrink-0 transition-transform duration-200 hover:scale-105 active:scale-95"
      >
        <Play className="w-4 h-4 fill-current ml-0.5" />
      </button>
    </div>
  );
};

/* ============================================================
 * 5. DAILY READING PROGRESS TOGGLE CARD (Vacuum Card Layout)
 * ============================================================ */
interface ReadingPlanToggleCardProps {
  title: string;
  streak: number;
  onComplete: () => void;
}

export const ReadingPlanToggleCard: React.FC<ReadingPlanToggleCardProps> = ({
  title,
  streak,
  onComplete,
}) => {
  const [running, setRunning] = useState(false);
  const [pct, setPct] = useState(0);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setPct((prev) => {
        if (prev >= 98) {
          setRunning(false);
          onComplete();
          return 100;
        }
        return prev + 2;
      });
    }, 300);
    return () => window.clearInterval(id);
  }, [onComplete, running]);

  const toggle = () => {
    if (running) {
      setRunning(false);
    } else {
      if (pct >= 100) setPct(0);
      setRunning(true);
    }
  };

  return (
    <div className="spatial-card p-5 flex flex-col justify-between gap-4 min-h-[188px]">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-10 h-10 rounded-full bg-white/14 border border-white/20 flex items-center justify-center text-white">
            <BookOpen className={`w-4 h-4 ${running ? 'spin-continuous text-[#8ef0d6]' : ''}`} />
          </div>
          <div className="w-9 h-9 rounded-full bg-white/10 border border-white/15 flex items-center justify-center text-xs font-bold font-mono-num text-[#e3fbb0]">
            {streak}d
          </div>
        </div>
        <span className="text-[11px] font-semibold text-white/75 font-mono-num">
          {pct >= 100 ? 'ተጠናቋል' : running ? `${pct}%` : 'ተዘጋጅቷል'}
        </span>
      </div>

      {/* Mint Progress Bar */}
      <div className="space-y-3">
        <div className="h-1.5 rounded-full bg-white/12 overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{ width: `${pct}%`, background: 'var(--grad)' }}
          />
        </div>

        <div className="flex items-end justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm font-bold text-white truncate">{title}</p>
            <p className="text-[11px] text-white/70 truncate mt-0.5">
              {pct >= 100
                ? 'የዛሬው ንባብ ተመዝግቧል ✓'
                : running
                ? `በንባብ ላይ · ${pct}% ተጠናቋል`
                : `ተከታታይ ንባብ · ${streak} ቀናት`}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={running}
            onClick={toggle}
            aria-label="የንባብ ክፍለ ጊዜ ጀምር"
            className={`w-12 h-7 rounded-full p-0.5 transition-colors duration-200 shrink-0 ${
              running ? 'bg-[#7ee8d0]' : 'bg-white/20'
            }`}
          >
            <span
              className={`block w-6 h-6 rounded-full bg-white shadow transition-transform duration-200 ${
                running ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>
    </div>
  );
};

/* ============================================================
 * 6. MINT-GRADIENT SANCTUARY LIGHTS CARD
 * ============================================================ */
interface SanctuaryLightsCardProps {
  lightsOn: boolean;
  brightness: number;
  onToggle: () => void;
}

export const SanctuaryLightsCard: React.FC<SanctuaryLightsCardProps> = ({
  lightsOn,
  brightness,
  onToggle,
}) => {
  return (
    <div
      className={`${
        lightsOn ? 'spatial-mint-card' : 'spatial-card'
      } p-5 flex flex-col justify-between gap-4 min-h-[188px]`}
    >
      <div className="flex items-start justify-between gap-2">
        <div
          className={`w-11 h-11 rounded-full flex items-center justify-center border ${
            lightsOn
              ? 'bg-white/45 border-white/70 text-[#0c2b27]'
              : 'bg-white/10 border-white/18 text-white/60'
          }`}
          style={
            lightsOn
              ? { boxShadow: `0 0 ${Math.round(8 + brightness * 0.24)}px rgba(255,250,210,0.85)` }
              : undefined
          }
        >
          <Lightbulb className="w-5 h-5" />
        </div>
        <span
          className={`text-xs font-bold ${lightsOn ? 'text-[#0c2b27]/85' : 'text-white/65'}`}
        >
          {lightsOn ? 'በርቷል' : 'ጠፍቷል'}
        </span>
      </div>

      <div className="flex items-end justify-between gap-2">
        <div className="min-w-0">
          <p className={`text-sm font-bold truncate ${lightsOn ? 'text-[#0c2b27]' : 'text-white'}`}>
            ዳሽቦርድ ላይት
          </p>
          <p
            className={`text-[11px] font-mono-num truncate mt-0.5 ${
              lightsOn ? 'text-[#0c2b27]/75' : 'text-white/65'
            }`}
          >
            {lightsOn ? `በርቷል · ${brightness}%` : 'ጠፍቷል · ዝቅተኛ ድባብ'}
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={lightsOn}
          onClick={onToggle}
          aria-label="ዳሽቦርድ ላይት መቆጣጠሪያ"
          className={`w-12 h-7 rounded-full p-0.5 transition-colors duration-200 shrink-0 ${
            lightsOn ? 'bg-[#0c2b27]' : 'bg-white/20'
          }`}
        >
          <span
            className={`block w-6 h-6 rounded-full bg-white shadow transition-transform duration-200 ${
              lightsOn ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </button>
      </div>
    </div>
  );
};

/* ============================================================
 * 7. REAL ROOM BRIGHTNESS SLIDER PILL
 * ============================================================ */
interface BrightnessSliderPillProps {
  brightness: number;
  lightsOn: boolean;
  onChange: (val: number) => void;
}

export const BrightnessSliderPill: React.FC<BrightnessSliderPillProps> = ({
  brightness,
  lightsOn,
  onChange,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const [dragging, setDragging] = useState(false);

  const updateFromX = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = Math.max(0.05, Math.min(1, (clientX - rect.left) / rect.width));
    onChange(Math.round(pct * 100));
  };

  const visualPct = lightsOn ? Math.max(18, brightness) : 18;

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label="የጀርባ ብርሃን መጠን"
      aria-valuemin={5}
      aria-valuemax={100}
      aria-valuenow={brightness}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') onChange(Math.min(100, brightness + 5));
        if (e.key === 'ArrowLeft') onChange(Math.max(5, brightness - 5));
      }}
      onPointerDown={(e) => {
        draggingRef.current = true;
        setDragging(true);
        e.currentTarget.setPointerCapture(e.pointerId);
        updateFromX(e.clientX);
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current) return;
        updateFromX(e.clientX);
      }}
      onPointerUp={(e) => {
        draggingRef.current = false;
        setDragging(false);
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      }}
      className={`spatial-card relative h-[70px] rounded-full overflow-hidden cursor-ew-resize select-none touch-none ${
        !lightsOn ? 'grayscale opacity-70' : ''
      }`}
    >
      {/* Mint-gradient fill width */}
      <div
        className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-75"
        style={{
          width: `${visualPct}%`,
          background: 'var(--grad)',
          boxShadow: '0 0 24px rgba(126, 232, 208, 0.35)',
        }}
      />

      {/* Sun icon + Live percentage readout */}
      <div className="relative z-10 h-full px-5 flex items-center justify-between text-xs font-bold">
        <span className="inline-flex items-center gap-2 text-[#0c2b27]">
          <Sun
            className="w-5 h-5 transition-transform duration-150"
            style={{ transform: dragging ? `rotate(${brightness * 3.6}deg)` : undefined }}
          />
          <span>ብርሃን</span>
        </span>
        <span className="font-mono-num text-sm text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.45)]">
          {brightness}%
        </span>
      </div>
    </div>
  );
};

/* ============================================================
 * 8. REAL WORSHIP & HYMN AUDIO PLAYER (Connected to Pastor's Firestore Songs)
 * ============================================================ */
function fmtTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const s = Math.floor(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function isYouTubeUrl(url: string): boolean {
  return /(?:youtube\.com|youtu\.be)/i.test(url);
}

interface WorshipMusicPlayerProps {
  songs?: WorshipSong[];
  playing: boolean;
  onTogglePlay: (next: boolean) => void;
  onNotify?: (msg: string, isError?: boolean) => void;
}

export const WorshipMusicPlayer: React.FC<WorshipMusicPlayerProps> = ({
  songs = [],
  playing,
  onTogglePlay,
  onNotify,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [trackIdx, setTrackIdx] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);

  const safeIdx = songs.length > 0 ? trackIdx % songs.length : 0;
  const track = songs[safeIdx] || null;
  const isYt = track ? isYouTubeUrl(track.audioUrl) : false;

  // Reset elapsed when track changes
  useEffect(() => {
    setElapsed(0);
    setDuration(0);
  }, [track?.id]);

  // Sync real HTML5 <audio> playback with playing prop
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !track || isYt) return;
    audio.muted = muted;
    if (playing) {
      audio.play().catch(() => {
        onTogglePlay(false);
        onNotify?.('ይህን የመዝሙር ሊንክ በቀጥታ ማጫወት አልተቻለም — እባክዎ ቀጥታ MP3 ሊንክ ይጠቀሙ።', true);
      });
    } else {
      audio.pause();
    }
  }, [isYt, muted, onNotify, onTogglePlay, playing, track]);

  const handleNext = () => {
    if (songs.length === 0) return;
    setTrackIdx((i) => (i + 1) % songs.length);
  };

  const handlePrev = () => {
    if (songs.length === 0) return;
    if (audioRef.current && audioRef.current.currentTime > 4) {
      audioRef.current.currentTime = 0;
      setElapsed(0);
    } else {
      setTrackIdx((i) => (i - 1 + songs.length) % songs.length);
    }
  };

  const progressPct = duration > 0 ? Math.min(100, (elapsed / duration) * 100) : 0;
  const artSrc = safeIdx % 2 === 0 ? sanctuaryHeroImg : worshipFellowshipImg;

  if (!track) {
    return (
      <div className="spatial-card p-5 flex items-center gap-4">
        <div className="w-16 h-16 rounded-[20px] overflow-hidden shrink-0 border border-white/15 bg-[#121614] flex items-center justify-center">
          <Music2 className="w-7 h-7 text-[#8ef0d6]" />
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-sm font-bold text-white">የዕለቱ የአምልኮ መዝሙር</p>
          <p className="text-xs text-white/70 leading-relaxed">
            ዋና መጋቢው ከመጋቢ ገጽ መዝሙር (MP3 ወይም YouTube ሊንክ) ሲጨምሩ አባላት በየዕለቱ እዚህ ያዳምጡታል።
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="spatial-card p-4 sm:p-5 flex flex-col sm:flex-row items-center gap-4">
      {/* Real hidden audio element for direct audio URLs */}
      {!isYt && (
        <audio
          ref={audioRef}
          src={track.audioUrl}
          preload="metadata"
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
          onTimeUpdate={(e) => setElapsed(e.currentTarget.currentTime || 0)}
          onEnded={() => {
            if (songs.length > 1) handleNext();
            else onTogglePlay(false);
          }}
          onError={() => {
            if (playing) {
              onTogglePlay(false);
              onNotify?.('የመዝሙሩ ድምጽ ሊጫን አልቻለም። ትክክለኛ MP3/Audio ሊንክ መሆኑን ያረጋግጡ።', true);
            }
          }}
        />
      )}

      {/* Cover Art */}
      <div className="relative w-full sm:w-[128px] aspect-[16/9] sm:aspect-square rounded-[22px] overflow-hidden shrink-0 border border-white/15 bg-[#121614]">
        <img
          key={track.id}
          src={artSrc}
          alt={track.title}
          className="w-full h-full object-cover art-wipe-in"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
      </div>

      {/* Metadata & Controls */}
      <div className="flex-1 min-w-0 w-full space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-semibold text-white">
            <span className="w-4 h-4 rounded-full spatial-mint-btn inline-flex items-center justify-center">
              <Music2 className="w-2.5 h-2.5 text-[#0c2b27]" />
            </span>
            <span>{isYt ? 'YouTube መዝሙር' : playing ? 'በመጫወት ላይ' : 'የዕለቱ መዝሙር'}</span>
            {!isYt && (
              <span className="inline-flex items-end gap-[2px] h-2.5">
                <i className={`w-[2px] h-2.5 bg-[#8ef0d6] rounded-full eq-bar ${!playing ? 'eq-bar-paused' : ''}`} />
                <i
                  className={`w-[2px] h-2 bg-[#e3fbb0] rounded-full eq-bar ${!playing ? 'eq-bar-paused' : ''}`}
                  style={{ animationDelay: '-0.3s' }}
                />
                <i
                  className={`w-[2px] h-2.5 bg-[#3cc4b4] rounded-full eq-bar ${!playing ? 'eq-bar-paused' : ''}`}
                  style={{ animationDelay: '-0.6s' }}
                />
              </span>
            )}
          </span>
          <span className="font-mono-num text-[11px] text-white/75">
            {isYt ? `${safeIdx + 1} / ${songs.length}` : `${fmtTime(elapsed)} / ${fmtTime(duration)}`}
          </span>
        </div>

        <div className="min-w-0">
          <p key={`t-${track.id}`} className="text-base font-bold text-white truncate">
            {track.title}
          </p>
          <p className="text-xs text-white/70 truncate">
            {track.artist}
            {track.note ? ` · ${track.note}` : ''}
          </p>
        </div>

        {!isYt && (
          <div
            role="progressbar"
            aria-valuenow={Math.round(progressPct)}
            aria-valuemin={0}
            aria-valuemax={100}
            onClick={(e) => {
              if (!audioRef.current || duration <= 0) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
              audioRef.current.currentTime = ratio * duration;
              setElapsed(ratio * duration);
            }}
            className="h-1.5 rounded-full bg-white/15 cursor-pointer overflow-hidden"
          >
            <div
              className="h-full rounded-full transition-[width] duration-150"
              style={{ width: `${progressPct}%`, background: 'var(--grad)' }}
            />
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-0.5">
          {!isYt ? (
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              aria-label={muted ? 'ድምጽ ክፈት' : 'ድምጽ ዝጋ'}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-white/80"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
          ) : (
            <a
              href={track.audioUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="spatial-mint-btn min-h-[34px] px-3.5 py-1 rounded-full text-[11px] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              በYouTube አዳምጥ
            </a>
          )}

          <div className="flex items-center gap-2">
            {songs.length > 1 && (
              <button
                type="button"
                onClick={handlePrev}
                aria-label="ቀዳሚ ዝማሬ"
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-white transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )}
            {!isYt && (
              <button
                type="button"
                onClick={() => onTogglePlay(!playing)}
                aria-label={playing ? 'አቁም' : 'አጫውት'}
                className="w-10 h-10 rounded-full bg-white text-[#141917] hover:scale-105 active:scale-95 flex items-center justify-center shadow-md transition-transform"
              >
                {playing ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                )}
              </button>
            )}
            {songs.length > 1 && (
              <button
                type="button"
                onClick={handleNext}
                aria-label="ቀጣይ ዝማሬ"
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-white transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================
 * 9. HAVEN GLASS TOAST
 * ============================================================ */
export const SpatialToast: React.FC<{ msg: string; isError?: boolean }> = ({ msg, isError }) => (
  <div
    role="status"
    aria-live="polite"
    className="toast-spatial fixed bottom-20 md:bottom-7 left-1/2 z-[60] max-w-[92vw] sm:max-w-md pointer-events-none"
  >
    <div
      className={`glass-strong rounded-2xl px-4 py-2.5 flex items-center gap-2.5 text-xs font-semibold text-white border ${
        isError ? 'border-rose-400/45' : 'border-white/25'
      }`}
    >
      <span
        className={`w-5 h-5 rounded-full inline-flex items-center justify-center shrink-0 ${
          isError ? 'bg-rose-500 text-white' : 'spatial-mint-btn text-[#0c2b27]'
        }`}
      >
        <Check className="w-3 h-3 stroke-[3]" />
      </span>
      <span className="leading-snug break-words">{msg}</span>
    </div>
  </div>
);
