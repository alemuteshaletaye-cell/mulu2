import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ClipboardList,
  Globe,
  Moon,
  Printer,
  QrCode,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { Member, PortalRoute } from '../types';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  showPortalLinks: boolean;
  canSearchMembers: boolean;
  darkMode: boolean;
  onToggleDark: () => void;
  onNavigate: (route: PortalRoute) => void;
  onOpenBadge: () => void;
  onOpenPrintSheet: () => void;
  members: Member[];
  onSelectMemberBadge: (member: Member) => void;
}

interface CommandItem {
  id: string;
  label: string;
  meta: string;
  icon: React.ReactNode;
  action: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  showPortalLinks,
  canSearchMembers,
  darkMode,
  onToggleDark,
  onNavigate,
  onOpenBadge,
  onOpenPrintSheet,
  members,
  onSelectMemberBadge,
}) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      window.setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const commands = useMemo<CommandItem[]>(() => {
    const base: CommandItem[] = [
      {
        id: 'open-badge',
        label: 'የአባልነት ዲጂታል ባጅ እና QR ክፈት',
        meta: 'Badge',
        icon: <QrCode className="w-4 h-4" />,
        action: () => {
          onOpenBadge();
          onClose();
        },
      },
      {
        id: 'open-print',
        label: 'የቤተክርስቲያን የህትመት ወረቀት (Print Bulletin)',
        meta: 'Print',
        icon: <Printer className="w-4 h-4" />,
        action: () => {
          onOpenPrintSheet();
          onClose();
        },
      },
      {
        id: 'toggle-theme',
        label: darkMode ? 'ወደ ብርሃን ገጽታ ቀይር (Light Mode)' : 'ወደ ጨለማ ገጽታ ቀይር (Dark Mode)',
        meta: 'Theme',
        icon: darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />,
        action: () => {
          onToggleDark();
          onClose();
        },
      },
    ];

    // STRICT RULE: Portal navigation links appear ONLY on the Senior Pastor's page
    if (showPortalLinks) {
      base.unshift(
        {
          id: 'nav-member',
          label: 'የምዕመናን ገጽ (Member Portal)',
          meta: '#/member',
          icon: <BookOpen className="w-4 h-4" />,
          action: () => {
            onNavigate('member');
            onClose();
          },
        },
        {
          id: 'nav-pastor',
          label: 'የመጋቢው ዳሽቦርድ (Senior Pastor)',
          meta: '#/pastor',
          icon: <ShieldCheck className="w-4 h-4" />,
          action: () => {
            onNavigate('pastor');
            onClose();
          },
        },
        {
          id: 'nav-leader',
          label: 'የህብረት መሪዎች ፖርታል (Ministry Leaders)',
          meta: '#/leader',
          icon: <Users className="w-4 h-4" />,
          action: () => {
            onNavigate('leader');
            onClose();
          },
        },
        {
          id: 'nav-finance',
          label: 'የፋይናንስ እና አስራት ማረጋገጫ (Finance)',
          meta: '#/finance',
          icon: <Wallet className="w-4 h-4" />,
          action: () => {
            onNavigate('finance');
            onClose();
          },
        },
        {
          id: 'nav-membership',
          label: 'የአባላት መዝገብ እና ጽህፈት ቤት (Membership Desk)',
          meta: '#/membership-admin',
          icon: <ClipboardList className="w-4 h-4" />,
          action: () => {
            onNavigate('membership-admin');
            onClose();
          },
        },
        {
          id: 'nav-all-admin',
          label: 'የሲስተም መቆጣጠሪያ እና ሊንኮች (All-Admin)',
          meta: '#/all-admin',
          icon: <Settings className="w-4 h-4" />,
          action: () => {
            onNavigate('all-admin');
            onClose();
          },
        }
      );
    }

    return base;
  }, [darkMode, onClose, onNavigate, onOpenBadge, onOpenPrintSheet, onToggleDark, showPortalLinks]);

  const trimmed = query.trim().toLowerCase();

  const filteredCommands = useMemo(() => {
    if (!trimmed) return commands;
    return commands.filter(
      (c) => c.label.toLowerCase().includes(trimmed) || c.meta.toLowerCase().includes(trimmed)
    );
  }, [commands, trimmed]);

  const matchingMembers = useMemo(() => {
    if (!canSearchMembers || !trimmed) return [];
    return members
      .filter(
        (m) =>
          m.fullName.toLowerCase().includes(trimmed) ||
          m.phone.toLowerCase().includes(trimmed) ||
          m.badgeCode.toLowerCase().includes(trimmed) ||
          m.address.toLowerCase().includes(trimmed) ||
          (m.username || '').toLowerCase().includes(trimmed)
      )
      .slice(0, 6);
  }, [canSearchMembers, members, trimmed]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-start justify-center pt-[12vh] p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="ፈጣን ፍለጋ እና ትዕዛዝ"
    >
      <div className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              canSearchMembers
                ? 'ትዕዛዝ ወይም የአባል ስም/ስልክ/Username ይፈልጉ...'
                : 'ፈጣን ትዕዛዝ ይፈልጉ...'
            }
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
            aria-label="ዝጋ"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2 space-y-1">
          {filteredCommands.map((cmd) => (
            <button
              key={cmd.id}
              type="button"
              onClick={cmd.action}
              className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <span className="flex items-center gap-3 min-w-0">
                <span className="text-[#0066B3] dark:text-blue-400 shrink-0">{cmd.icon}</span>
                <span className="truncate font-medium">{cmd.label}</span>
              </span>
              <span className="text-xs font-mono-num text-slate-400 shrink-0">{cmd.meta}</span>
            </button>
          ))}

          {matchingMembers.length > 0 && (
            <div className="pt-2 mt-2 border-t border-slate-200 dark:border-slate-800">
              <p className="px-3 py-1 text-xs font-semibold text-slate-400">የተገኙ አባላት (ባጅ ክፈት)</p>
              {matchingMembers.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    onSelectMemberBadge(m);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-left text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Globe className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span className="font-semibold truncate">{m.fullName}</span>
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-500 dark:text-slate-400 truncate">{m.address}</span>
                  </span>
                  <span className="font-mono-num text-slate-500 shrink-0">{m.phone}</span>
                </button>
              ))}
            </div>
          )}

          {filteredCommands.length === 0 && matchingMembers.length === 0 && (
            <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              ምንም ውጤት አልተገኘም።
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
