import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  BookOpen,
  CalendarDays,
  Eye,
  EyeOff,
  Heart,
  KeyRound,
  Lock,
  LogIn,
  Megaphone,
  Moon,
  ShieldCheck,
  Sun,
  User,
  Users,
} from 'lucide-react';
import { ChurchStats, Department, PastorPost } from '../types';
import { FgbcLogo } from './FgbcLogo';
import { AnimatedCounter } from './AnimatedCounter';

interface HomePageProps {
  stats: ChurchStats;
  pastorPost: PastorPost;
  departments: Department[];
  darkMode: boolean;
  signingInGoogle: boolean;
  signingInMember: boolean;
  onToggleDark: () => void;
  onMemberLogin: (username: string, password: string) => Promise<void>;
  onGoogleStaffSignIn: () => Promise<void>;
}

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

export const HomePage: React.FC<HomePageProps> = ({
  stats,
  pastorPost,
  departments,
  darkMode,
  signingInGoogle,
  signingInMember,
  onToggleDark,
  onMemberLogin,
  onGoogleStaffSignIn,
}) => {
  const [authTab, setAuthTab] = useState<'member' | 'staff'>('member');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const handleMemberSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) return;
    await onMemberLogin(username.trim(), password);
  };

  return (
    <main className="flex-1 glass-stage relative overflow-hidden">
      {/* Subtle Ambient Architectural Light Orbs (Compositor-Only Motion) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 w-96 h-96 rounded-full bg-[#0066B3]/15 dark:bg-[#0066B3]/25 blur-3xl ambient-orb"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-40 -right-24 w-80 h-80 rounded-full bg-[#D84374]/12 dark:bg-[#D84374]/20 blur-3xl ambient-orb"
        style={{ animationDelay: '-6s' }}
      />

      <div className="relative max-w-6xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-12">
        {/* HERO 2-COLUMN BALANCED SPLIT */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          {/* LEFT 7 COLS: CHURCH IDENTITY + MOTION HEADLINE + LIVE COUNTING STATS */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
            className="lg:col-span-7 flex flex-col justify-between space-y-7"
          >
            <div className="space-y-5">
              <div className="flex items-center gap-3.5">
                <div className="p-1.5 rounded-2xl bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 shadow-sm shrink-0">
                  <FgbcLogo size={46} animated />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#D84374]">
                    የኢትዮጵያ ሙሉወንጌል አማኞች ቤተክርስቲያን · የቦሌ አጥብያ
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    “ኢየሱስ ክርስቶስ ትናንትና ዛሬ እስከ ለዘላለምም ያው ነው።” — ዕብራውያን 13፡8
                  </p>
                </div>
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-[2.85rem] font-bold tracking-tight text-slate-900 dark:text-white leading-[1.18]">
                ዘመናዊ የቦሌ አጥብያ ዲጂታል ህብረት እና የመረጃ ማዕከል
              </h1>

              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
                በቤተክርስቲያኒቱ ጽህፈት ቤት በሚሰጥዎ የአባልነት መለያ (Username &amp; Password) በመግባት የዕለቱን የመጋቢው ቃል፣ የህብረት መልዕክቶችን፣ የQR ዲጂታል ባጅዎን፣ የአስራትና መባ ደረሰኞችን እና የቅዱሳን የጋራ ጸሎት ገጽ በአንድ ቦታ ያግኙ።
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onToggleDark}
                  className="px-4 py-2 rounded-xl border border-slate-300/80 dark:border-slate-700 bg-white/70 dark:bg-slate-900/70 backdrop-blur hover:bg-white dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  {darkMode ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
                  {darkMode ? 'ብርሃን ገጽታ' : 'ጨለማ ገጽታ'}
                </button>
              </div>
            </div>

            {/* LIVE REAL-TIME ANIMATED COUNT-UP STATS STRIP */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.14, ease: EASE_OUT_EXPO }}
              className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2"
            >
              <div className="glass-panel rounded-2xl p-4">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  የተመዘገቡ አባላት
                </p>
                <p className="text-2xl font-bold text-[#003B6F] dark:text-white mt-1">
                  <AnimatedCounter value={stats.memberCount} duration={1100} />
                </p>
              </div>

              <div className="glass-panel rounded-2xl p-4">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  ንቁ ህብረቶች
                </p>
                <p className="text-2xl font-bold text-[#0066B3] dark:text-blue-400 mt-1">
                  <AnimatedCounter value={Math.max(stats.departmentCount, departments.length)} duration={850} />
                </p>
              </div>

              <div className="glass-panel rounded-2xl p-4">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  የጸሎት ርዕሶች
                </p>
                <p className="text-2xl font-bold text-[#D84374] mt-1">
                  <AnimatedCounter value={stats.prayerCount} duration={1050} />
                </p>
              </div>

              <div className="glass-panel rounded-2xl p-4">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  የተመዘገቡ ፕሮግራሞች
                </p>
                <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-1">
                  <AnimatedCounter value={stats.attendanceCount} duration={1000} />
                </p>
              </div>
            </motion.div>
          </motion.div>

          {/* RIGHT 5 COLS: FROSTED GLASS LOGIN CARD (OFFICE USERNAME & PASSWORD FOR MEMBERS) */}
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.6, delay: 0.08, ease: EASE_OUT_EXPO }}
            className="lg:col-span-5 flex"
          >
            <div className="glass-panel rounded-2xl p-6 sm:p-7 w-full flex flex-col justify-between space-y-5">
              <div className="space-y-4">
                {/* Interactive Segmented Switch: Member Login vs Leadership Login */}
                <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/70">
                  <button
                    type="button"
                    onClick={() => setAuthTab('member')}
                    className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                      authTab === 'member'
                        ? 'bg-white dark:bg-slate-900 text-[#003B6F] dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    የአባላት መግቢያ
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthTab('staff')}
                    className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                      authTab === 'staff'
                        ? 'bg-white dark:bg-slate-900 text-[#003B6F] dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    የአመራር / ጽህፈት ቤት
                  </button>
                </div>

                {authTab === 'member' ? (
                  <form onSubmit={handleMemberSubmit} className="space-y-4">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <KeyRound className="w-4 h-4 text-[#0066B3] dark:text-blue-400" />
                        በጽህፈት ቤት መለያ ይግቡ
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                        አባላት ወደ ምዕመናን ገጽ የሚገቡት ጽህፈት ቤቱ በሚሰጣቸው የተጠቃሚ ስም (Username) እና የይለፍ ቃል (Password) ብቻ ነው።
                      </p>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <label
                          htmlFor="member-username"
                          className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                        >
                          የተጠቃሚ ስም (Username)
                        </label>
                        <div className="relative">
                          <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            id="member-username"
                            type="text"
                            required
                            autoComplete="username"
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            placeholder="ለምሳሌ dawit.4821"
                            className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300/90 dark:border-slate-700 bg-white/90 dark:bg-slate-950/80 text-sm font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0066B3]/40"
                          />
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="member-password"
                          className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                        >
                          የይለፍ ቃል (Password)
                        </label>
                        <div className="relative">
                          <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            id="member-password"
                            type={showPassword ? 'text' : 'password'}
                            required
                            autoComplete="current-password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="••••••••"
                            className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-300/90 dark:border-slate-700 bg-white/90 dark:bg-slate-950/80 text-sm font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0066B3]/40"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((v) => !v)}
                            aria-label={showPassword ? 'የይለፍ ቃል ደብቅ' : 'የይለፍ ቃል አሳይ'}
                            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                          >
                            {showPassword ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={signingInMember}
                      className="w-full py-3 px-4 rounded-xl bg-[#0066B3] hover:bg-[#003B6F] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors shadow-sm"
                    >
                      <LogIn className="w-4 h-4" />
                      {signingInMember ? 'በማረጋገጥ ላይ...' : 'ወደ ምዕመናን ገጽ ግባ'}
                    </button>
                  </form>
                ) : (
                  <div className="space-y-4 py-2">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-[#D84374]" />
                        የቤተክርስቲያን አመራር እና ጽህፈት ቤት
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                        ዋና መጋቢ፣ የጽህፈት ቤት ባለሙያዎች፣ የፋይናንስ ክፍል እና የህብረት መሪዎች በተፈቀደው የGoogle ኢሜይል ይግቡ።
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={signingInGoogle}
                      onClick={onGoogleStaffSignIn}
                      className="w-full py-3 px-4 rounded-xl bg-[#002347] hover:bg-[#003B6F] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors shadow-sm"
                    >
                      <LogIn className="w-4 h-4" />
                      {signingInGoogle ? 'በመግባት ላይ...' : 'በተፈቀደ Google አካውንት ይግቡ'}
                    </button>
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800/80 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                መለያ ስም ወይም የይለፍ ቃል ገና ካልተሰጠዎት ወይም ከረሱ እባክዎ የቦሌ አጥብያ ጽህፈት ቤትን በአካል ያነጋግሩ።
              </div>
            </div>
          </motion.div>
        </div>

        {/* LIVE CHURCH PRESS, ANNOUNCEMENTS & WEEKLY PROGRAMS SHOWCASE */}
        <motion.section
          initial={{ opacity: 0, y: 22 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.6, ease: EASE_OUT_EXPO }}
          className="space-y-5"
        >
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#D84374]">
                የቦሌ አጥብያ ፕረስ እና ወቅታዊ መረጃ
              </p>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white mt-0.5">
                የዕለቱ መንፈሳዊ መልዕክት፣ ፕሮግራሞች እና ህብረቶች
              </h2>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              በቀጥታ ከመጋቢው ቢሮ የሚዘመን
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Featured Press & Pastor Message Glass Card (7 cols) */}
            <motion.article
              whileHover={{ y: -2 }}
              transition={{ duration: 0.2 }}
              className="lg:col-span-7 glass-panel rounded-2xl overflow-hidden flex flex-col justify-between"
            >
              <div>
                <div className="glass-hero-banner px-6 py-4 text-white flex items-center justify-between gap-3">
                  <span className="text-xs font-bold inline-flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-blue-200" />
                    የዕለቱ ቃል እና ማስታወቂያ (Church Press)
                  </span>
                  <span className="text-xs text-blue-200">የቦሌ አጥብያ</span>
                </div>

                <div className="p-6 space-y-4">
                  <div className="space-y-1.5">
                    <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white leading-snug">
                      {pastorPost.title}
                    </h3>
                    <p className="text-xs sm:text-sm font-semibold text-[#D84374]">
                      {pastorPost.verse}
                    </p>
                  </div>

                  <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                    {pastorPost.body}
                  </p>
                </div>
              </div>

              <div className="px-6 pb-6 pt-4 border-t border-slate-200/70 dark:border-slate-800/70 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="glass-subtile rounded-xl p-3.5 space-y-1">
                  <p className="font-bold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                    <CalendarDays className="w-3.5 h-3.5 text-[#0066B3] dark:text-blue-400" />
                    ሳምንታዊ መርሐ-ግብር
                  </p>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                    {pastorPost.weeklyProgram}
                  </p>
                </div>

                <div className="glass-subtile rounded-xl p-3.5 space-y-1">
                  <p className="font-bold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                    <Megaphone className="w-3.5 h-3.5 text-[#D84374]" />
                    ልዩ ፕሮግራም እና ማስታወቂያ
                  </p>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                    {pastorPost.specialProgram}
                  </p>
                </div>
              </div>
            </motion.article>

            {/* Active Ministries & Prayer Focus (5 cols) */}
            <div className="lg:col-span-5 flex flex-col gap-5">
              <div className="glass-panel rounded-2xl p-6 flex-1 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 inline-flex items-center gap-2">
                    <Users className="w-4 h-4 text-[#0066B3] dark:text-blue-400" />
                    የቤተክርስቲያን ህብረቶች
                  </h3>
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                    {departments.length} ዘርፎች
                  </span>
                </div>

                <div className="divide-y divide-slate-200/75 dark:divide-slate-800/80">
                  {departments.map((dept) => (
                    <div key={dept.id} className="py-2.5 first:pt-0 last:pb-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {dept.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {dept.leader}
                        {dept.schedule ? ` · ${dept.schedule}` : ''}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="glass-panel-rose rounded-2xl p-5 space-y-2">
                <p className="text-xs font-bold text-[#D84374] inline-flex items-center gap-1.5">
                  <Heart className="w-3.5 h-3.5" />
                  የሳምንቱ የጋራ የጸሎት ርዕስ
                </p>
                <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                  {pastorPost.prayer}
                </p>
              </div>
            </div>
          </div>
        </motion.section>
      </div>
    </main>
  );
};
