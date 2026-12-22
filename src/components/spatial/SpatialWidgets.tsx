import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Expand,
  Lightbulb,
  Minimize2,
  Music2,
  Pause,
  Play,
  Power,
  RotateCcw,
  Sun,
} from 'lucide-react';
import sanctuaryHeroImg from '../../assets/images/bole_sanctuary_hero_1797402533852.jpg';
import worshipFellowshipImg from '../../assets/images/bole_worship_fellowship_1797402533465.jpg';

/* ============================================================
 * 1. SLIDING SPRING PILL TAB BAR (Top Center)
 * ============================================================ */
export interface SpatialTabItem<T extends string> {
  id: T;
  label: string;
  icon: React.ReactNode;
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
 * 3. INTERACTIVE 270° MINT PRAYER & READING GOAL DIAL
 * ============================================================ */
interface PrayerGoalDialProps {
  title: string;
  subtitle: string;
  value: number;
  min?: number;
  max?: number;
  unit?: string;
  active: boolean;
  onChange: (nextVal: number) => void;
  onToggleActive: () => void;
  onCommit?: (finalVal: number) => void;
  badgeText?: string;
}

export const PrayerGoalDial: React.FC<PrayerGoalDialProps> = ({
  title,
  subtitle,
  value,
  min = 5,
  max = 60,
  unit = 'ደቂቃ',
  active,
  onChange,
  onToggleActive,
  onCommit,
  badgeText = 'ንቁ የጸሎት ግብ',
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef(false);
  const latestValRef = useRef(value);
  latestValRef.current = value;

  const size = 260;
  const cx = size / 2;
  const cy = size / 2;
  const r = 104;
  const startDeg = -135;
  const sweepDeg = 270;

  const ratio = Math.max(0, Math.min(1, (value - min) / (max - min)));
  const currentDeg = startDeg + ratio * sweepDeg;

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
      const lit = active && deg <= currentDeg + 0.5;
      return { i, major, outer, inner, lit };
    });
  }, [active, currentDeg]);

  const updateFromPointer = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);
    // Angle where 0 is top, +clockwise
    let deg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
    if (deg > 180) deg -= 360;
    const clamped = Math.max(startDeg, Math.min(startDeg + sweepDeg, deg));
    const nextRatio = (clamped - startDeg) / sweepDeg;
    const nextVal = Math.round(min + nextRatio * (max - min));
    latestValRef.current = nextVal;
    onChange(nextVal);
  };

  return (
    <div className="spatial-card p-5 sm:p-6 flex flex-col justify-between gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-lg sm:text-[21px] font-bold tracking-tight text-white truncate">
            {title} · <span className="font-mono-num">{value}</span> {unit}
          </h3>
          <div className="mt-1.5 inline-flex items-center gap-2 text-xs font-medium text-white/80">
            <span
              className="w-2 h-2 rounded-full"
              style={{
                backgroundColor: active ? '#7ee8d0' : 'rgba(255,255,255,0.4)',
                boxShadow: active ? '0 0 10px #7ee8d0' : 'none',
              }}
            />
            <span>{active ? badgeText : 'ቆሟል (Paused)'}</span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            onChange(22);
            onCommit?.(22);
          }}
          aria-label="ግቡን ወደ 22 ደቂቃ መልስ"
          className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-white/85 transition-transform duration-300 hover:rotate-90 shrink-0"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>

      {/* Interactive 270° SVG Radial Dial */}
      <div className="relative mx-auto w-[228px] h-[228px] sm:w-[248px] sm:h-[248px] flex items-center justify-center select-none touch-none">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${size} ${size}`}
          className="w-full h-full cursor-pointer overflow-visible"
          onPointerDown={(e) => {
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

          {/* Glowing Blurred Mint Value Arc */}
          {active && ratio > 0.01 && (
            <path
              d={describeArc(startDeg, currentDeg, r)}
              fill="none"
              stroke="url(#havenMintArc)"
              strokeWidth="22"
              strokeLinecap="round"
              filter="url(#havenArcGlow)"
              opacity="0.55"
            />
          )}

          {/* Crisp Mint Value Arc */}
          {ratio > 0.01 && (
            <path
              d={describeArc(startDeg, currentDeg, r)}
              fill="none"
              stroke={active ? 'url(#havenMintArc)' : 'rgba(255,255,255,0.28)'}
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
              stroke={t.lit ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.24)'}
              strokeWidth={t.major ? '2.4' : '1.4'}
              strokeLinecap="round"
            />
          ))}

          {/* Draggable White Knob */}
          <circle
            cx={knobPos.x}
            cy={knobPos.y}
            r="12"
            fill="#ffffff"
            stroke={active ? '#0c2b27' : 'rgba(0,0,0,0.25)'}
            strokeWidth="2.5"
            style={{ filter: 'drop-shadow(0 3px 8px rgba(0,0,0,0.35))' }}
          />
        </svg>

        {/* Center Power / Amen Toggle Button */}
        <button
          type="button"
          onClick={onToggleActive}
          aria-label={active ? 'የጸሎት ግቡን ለጊዜው አቁም' : 'የጸሎት ግቡን አብራ'}
          className="absolute w-16 h-16 rounded-full bg-[#191d1a]/90 border border-white/20 flex items-center justify-center text-white transition-transform duration-200 hover:scale-105 active:scale-95"
          style={{
            boxShadow: active
              ? '0 0 0 8px rgba(126, 232, 208, 0.16), 0 0 28px rgba(126, 232, 208, 0.35)'
              : '0 8px 20px rgba(0,0,0,0.35)',
          }}
        >
          <Power className={`w-6 h-6 ${active ? 'text-[#8ef0d6]' : 'text-white/50'}`} />
        </button>
      </div>

      {/* Bottom Readout */}
      <div className="text-center space-y-0.5">
        <p className="text-4xl font-bold tracking-tight font-mono-num text-white leading-none">
          {value}
          <span className="text-base font-semibold text-white/75 ml-1.5">{unit}</span>
        </p>
        <p className="text-xs text-white/70">{subtitle}</p>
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
        aria-label="የጠዋት ጸሎት ድባብ አብራ"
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
            የመቅደስ ብርሃን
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
          aria-label="የመቅደስ ብርሃን መቆጣጠሪያ"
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
 * 8. WORSHIP & DEVOTIONAL AUDIO PLAYER CARD
 * ============================================================ */
const WORSHIP_TRACKS = [
  {
    title: 'የማለዳ ምስጋና (Morning Grace)',
    artist: 'የቦሌ የአምልኮ ቡድን',
    durationSec: 214,
    art: sanctuaryHeroImg,
  },
  {
    title: 'የሰላም ወንዝ (Still Waters)',
    artist: 'የኳየር ህብረት',
    durationSec: 198,
    art: worshipFellowshipImg,
  },
  {
    title: 'በጸሎት መጽናት (Quiet Altar)',
    artist: 'የጸሎት እና አምልኮ መሳሪያ',
    durationSec: 242,
    art: sanctuaryHeroImg,
  },
];

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

interface WorshipMusicPlayerProps {
  playing: boolean;
  onTogglePlay: (next: boolean) => void;
}

export const WorshipMusicPlayer: React.FC<WorshipMusicPlayerProps> = ({
  playing,
  onTogglePlay,
}) => {
  const [trackIdx, setTrackIdx] = useState(0);
  const [elapsed, setElapsed] = useState(42);
  const track = WORSHIP_TRACKS[trackIdx];

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setElapsed((prev) => {
        if (prev + 1 >= track.durationSec) {
          setTrackIdx((i) => (i + 1) % WORSHIP_TRACKS.length);
          return 0;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [playing, track.durationSec]);

  const handleNext = () => {
    setTrackIdx((i) => (i + 1) % WORSHIP_TRACKS.length);
    setElapsed(0);
  };

  const handlePrev = () => {
    if (elapsed > 5) {
      setElapsed(0);
    } else {
      setTrackIdx((i) => (i - 1 + WORSHIP_TRACKS.length) % WORSHIP_TRACKS.length);
      setElapsed(0);
    }
  };

  const progressPct = Math.min(100, (elapsed / track.durationSec) * 100);

  return (
    <div className="spatial-card p-4 sm:p-5 flex flex-col sm:flex-row items-center gap-4">
      {/* Album Art with clip-path wipe on track change */}
      <div className="relative w-full sm:w-[132px] aspect-[16/9] sm:aspect-square rounded-[22px] overflow-hidden shrink-0 border border-white/15 bg-[#121614]">
        <img
          key={trackIdx}
          src={track.art}
          alt={track.title}
          className="w-full h-full object-cover art-wipe-in"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent" />
      </div>

      {/* Track Metadata & Controls */}
      <div className="flex-1 min-w-0 w-full space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-semibold text-white">
            <span className="w-4 h-4 rounded-full spatial-mint-btn inline-flex items-center justify-center">
              <Music2 className="w-2.5 h-2.5 text-[#0c2b27]" />
            </span>
            <span>አሁን በመጫወት ላይ</span>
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
          </span>
          <span className="font-mono-num text-[11px] text-white/75">
            {fmtTime(elapsed)} / {fmtTime(track.durationSec)}
          </span>
        </div>

        <div className="min-w-0">
          <p key={`t-${trackIdx}`} className="text-base sm:text-lg font-bold text-white truncate">
            {track.title}
          </p>
          <p className="text-xs text-white/70 truncate">{track.artist}</p>
        </div>

        {/* Clickable progress bar */}
        <div
          role="progressbar"
          aria-valuenow={Math.round(progressPct)}
          aria-valuemin={0}
          aria-valuemax={100}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            setElapsed(Math.round(ratio * track.durationSec));
          }}
          className="h-1.5 rounded-full bg-white/15 cursor-pointer overflow-hidden"
        >
          <div
            className="h-full rounded-full transition-[width] duration-200"
            style={{ width: `${progressPct}%`, background: 'var(--grad)' }}
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-0.5">
          <button
            type="button"
            onClick={handlePrev}
            aria-label="ቀዳሚ ዝማሬ"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-white transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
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
          <button
            type="button"
            onClick={handleNext}
            aria-label="ቀጣይ ዝማሬ"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-white transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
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
    className="toast-spatial fixed bottom-20 md:bottom-7 left-1/2 z-50 max-w-[92vw] sm:max-w-md pointer-events-none"
  >
    <div
      className={`glass-strong rounded-full px-4 py-2.5 flex items-center gap-2.5 text-xs font-semibold text-white border ${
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
      <span className="truncate">{msg}</span>
    </div>
  </div>
);
