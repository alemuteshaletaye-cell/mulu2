import React, { useMemo, useRef, useState } from 'react';
import { Home, Search, User, X } from 'lucide-react';
import { Member } from '../types';

interface FamilyLinkInputProps {
  value: string;
  onChange: (value: string) => void;
  members: Member[];
  excludeMemberId?: string;
  placeholder?: string;
  inputClassName?: string;
}

interface FamilySuggestion {
  key: string;
  householdValue: string;
  displayTitle: string;
  subtitle: string;
  count: number;
  kind: 'household' | 'member';
}

// Compute a simple Amharic-friendly similarity score (handles prefix, substring, and shared 2-char bigrams)
function computeSimilarity(query: string, target: string): number {
  const q = query.trim().toLowerCase();
  const t = target.trim().toLowerCase();
  if (!q || !t) return 0;
  if (t === q) return 100;
  if (t.startsWith(q)) return 90;
  if (t.split(/\s+/).some((w) => w.startsWith(q))) return 80;
  if (t.includes(q)) return 65;

  // Shared Amharic / Latin character & syllable overlap for close spelling matches
  const qChars = Array.from(q.replace(/\s+/g, ''));
  const tChars = new Set(Array.from(t.replace(/\s+/g, '')));
  if (qChars.length === 0) return 0;
  let shared = 0;
  for (const ch of qChars) {
    if (tChars.has(ch)) shared += 1;
  }
  const ratio = shared / qChars.length;
  if (qChars.length >= 2 && ratio >= 0.7) return Math.round(30 + ratio * 25);
  return 0;
}

export function deriveHouseholdLabelFromMember(member: Member): string {
  const existing = (member.householdName || '').trim();
  if (existing) return existing;
  const parts = (member.fullName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `የ${parts[0]} ${parts[1]} ቤተሰብ`;
  }
  return `የ${member.fullName.trim()} ቤተሰብ`;
}

export const FamilyLinkInput: React.FC<FamilyLinkInputProps> = ({
  value,
  onChange,
  members,
  excludeMemberId,
  placeholder = 'የቤተሰብ ስም ወይም የቤተሰብ አባል ስም ይጻፉ...',
  inputClassName = 'w-full px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-xs',
}) => {
  const [open, setOpen] = useState(false);
  const blurTimer = useRef<number | null>(null);

  const suggestions = useMemo<FamilySuggestion[]>(() => {
    const activeMembers = members.filter((m) => m.id !== excludeMemberId);
    const q = value.trim();

    // Group existing households
    const householdMap = new Map<string, Member[]>();
    activeMembers.forEach((m) => {
      const h = (m.householdName || '').trim();
      if (!h) return;
      const list = householdMap.get(h) || [];
      list.push(m);
      householdMap.set(h, list);
    });

    const scored: Array<{ score: number; item: FamilySuggestion }> = [];

    // 1. Household suggestions
    householdMap.forEach((group, hName) => {
      const memberNames = group.map((g) => g.fullName).slice(0, 3).join('፣ ');
      const bestMemberScore = Math.max(
        0,
        ...group.map((g) => Math.max(computeSimilarity(q, g.fullName), computeSimilarity(q, g.phone)))
      );
      const score = q ? Math.max(computeSimilarity(q, hName), bestMemberScore) : 50 + group.length;
      if (score > 0) {
        scored.push({
          score: score + 5,
          item: {
            key: `hh:${hName}`,
            householdValue: hName,
            displayTitle: hName,
            subtitle: memberNames,
            count: group.length,
            kind: 'household',
          },
        });
      }
    });

    // 2. Individual member suggestions (for linking with an existing member even before householdName is set)
    if (q) {
      activeMembers.forEach((m) => {
        const nameScore = computeSimilarity(q, m.fullName);
        const phoneScore = computeSimilarity(q, m.phone);
        const best = Math.max(nameScore, phoneScore);
        if (best <= 0) return;

        const targetLabel = deriveHouseholdLabelFromMember(m);
        if (m.householdName && householdMap.has(m.householdName.trim())) {
          // Already surfaced as a household suggestion above
          return;
        }
        scored.push({
          score: best,
          item: {
            key: `mem:${m.id}`,
            householdValue: targetLabel,
            displayTitle: m.fullName,
            subtitle: `${m.phone}${m.zone ? ` · ${m.zone.split('—')[0].trim()}` : ''} → ${targetLabel}`,
            count: 1,
            kind: 'member',
          },
        });
      });
    }

    return scored
      .sort((a, b) => b.score - a.score)
      .slice(0, 7)
      .map((x) => x.item);
  }, [excludeMemberId, members, value]);

  return (
    <div className="relative">
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-white/50 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
          }}
          onFocus={() => {
            if (blurTimer.current) window.clearTimeout(blurTimer.current);
            setOpen(true);
          }}
          onBlur={() => {
            blurTimer.current = window.setTimeout(() => setOpen(false), 160);
          }}
          placeholder={placeholder}
          className={`${inputClassName} pl-8 ${value ? 'pr-8' : ''}`}
          autoComplete="off"
        />
        {value && (
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              onChange('');
              setOpen(true);
            }}
            className="p-1 text-white/50 hover:text-white absolute right-2 top-1/2 -translate-y-1/2"
            aria-label="የቤተሰብ ፍለጋ አጽዳ"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {open && suggestions.length > 0 && (
        <div className="absolute z-40 left-0 right-0 mt-1.5 rounded-2xl bg-[#0d2f2b]/95 backdrop-blur-xl border border-[#7ee8d0]/30 shadow-2xl overflow-hidden max-h-60 overflow-y-auto">
          <div className="px-3 py-1.5 border-b border-white/10 text-[10px] font-semibold text-[#8ef0d6] flex items-center justify-between">
            <span>ተቀራራቢ ቤተሰቦች እና አባላት ({suggestions.length})</span>
            <span className="text-white/50">ለመምረጥ ይንኩ</span>
          </div>
          {suggestions.map((s) => (
            <button
              key={s.key}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onChange(s.householdValue);
                setOpen(false);
              }}
              className="w-full text-left px-3 py-2.5 hover:bg-white/10 border-b border-white/5 last:border-b-0 flex items-start gap-2.5 transition-colors cursor-pointer"
            >
              <span className="w-6 h-6 rounded-lg bg-[#3cc4b4]/20 border border-[#7ee8d0]/30 flex items-center justify-center shrink-0 mt-0.5">
                {s.kind === 'household' ? (
                  <Home className="w-3.5 h-3.5 text-[#8ef0d6]" />
                ) : (
                  <User className="w-3.5 h-3.5 text-[#e3fbb0]" />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white truncate">{s.displayTitle}</span>
                  {s.kind === 'household' && (
                    <span className="text-[10px] font-semibold text-[#e3fbb0] shrink-0">
                      {s.count} አባላት
                    </span>
                  )}
                </span>
                <span className="block text-[11px] text-white/65 truncate">{s.subtitle}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
