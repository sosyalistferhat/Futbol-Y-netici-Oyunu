import React, { useEffect, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Crown,
  Gift,
  HeartPulse,
  PlayCircle,
  Sparkles,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { getTodayDateKey } from '../utils/engine';

interface DailyStreakModalProps {
  open: boolean;
  dailyLoginStreak: number;
  lastDailyClaimDate?: string;
  vipActive?: boolean;
  onClaim: (doubleReward: boolean) => void;
  onClose: () => void;
}

const STREAK_REWARDS: Array<{
  day: number;
  title: string;
  doubleText: string;
  tone: string;
}> = [
  { day: 1, title: '₺25.000 Prim', doubleText: '2x ile ₺50.000', tone: 'text-emerald-300' },
  { day: 2, title: '+%2 Takım Morali', doubleText: '2x ile +%4', tone: 'text-sky-300' },
  { day: 3, title: '+%3 Takım Kondisyonu', doubleText: '2x ile +%6', tone: 'text-emerald-300' },
  { day: 4, title: '₺40.000 Prim', doubleText: '2x ile ₺80.000', tone: 'text-amber-300' },
  { day: 5, title: '₺60.000 Prim', doubleText: '2x ile ₺120.000', tone: 'text-amber-300' },
  { day: 6, title: '+1 Sağlık Kiti', doubleText: '2x ile +2 Sağlık Kiti', tone: 'text-rose-300' },
  {
    day: 7,
    title: '+1 Sağlık Kiti & +1 Moral Kiti',
    doubleText: '2x ile +2 Sağlık Kiti & +2 Moral Kiti',
    tone: 'text-amber-400',
  },
];

const AD_DURATION_SEC = 5;

export const DailyStreakModal: React.FC<DailyStreakModalProps> = ({
  open,
  dailyLoginStreak,
  lastDailyClaimDate,
  vipActive = false,
  onClaim,
  onClose,
}) => {
  const [adPlaying, setAdPlaying] = useState(false);
  const [adSecondsLeft, setAdSecondsLeft] = useState(0);
  const onClaimRef = React.useRef(onClaim);
  onClaimRef.current = onClaim;

  useEffect(() => {
    if (!open) {
      setAdPlaying(false);
      setAdSecondsLeft(0);
    }
  }, [open]);

  useEffect(() => {
    if (!adPlaying) return;
    if (adSecondsLeft <= 0) {
      setAdPlaying(false);
      onClaimRef.current(true);
      return;
    }
    const timer = window.setTimeout(() => setAdSecondsLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [adPlaying, adSecondsLeft]);

  if (!open) return null;

  const todayKey = getTodayDateKey();
  const claimedToday = lastDailyClaimDate === todayKey;
  const activeDay = claimedToday
    ? Math.max(1, dailyLoginStreak)
    : (dailyLoginStreak % 7) + 1;

  const handleWatchAdDouble = () => {
    if (claimedToday || adPlaying) return;
    if (vipActive) {
      onClaim(true);
      return;
    }
    setAdPlaying(true);
    setAdSecondsLeft(AD_DURATION_SEC);
  };

  const progressPct = adPlaying
    ? Math.min(100, Math.round(((AD_DURATION_SEC - adSecondsLeft) / AD_DURATION_SEC) * 100))
    : 0;

  return (
    <div
      className="fixed inset-0 z-[75] bg-black/80 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
      onClick={() => {
        if (!adPlaying) onClose();
      }}
    >
      <div
        className="bg-gradient-to-b from-[#0E1E1A] to-[#121A26] border border-amber-500/45 rounded-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto p-4 sm:p-5 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
              <CalendarDays className="w-4 h-4" />
              7 Günlük Giriş Takvimi
            </div>
            <h3 className="font-display text-lg sm:text-xl font-extrabold text-white mt-0.5">
              Günlük Kulüp Ödülleri
            </h3>
            <p className="text-xs text-slate-300 mt-0.5">
              Her gün giriş yap, ödülünü hemen al veya reklam izleyerek 2 katına çıkar.
            </p>
          </div>
          <button
            type="button"
            disabled={adPlaying}
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 disabled:opacity-40 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5">
          {STREAK_REWARDS.map((r) => {
            const isDone = claimedToday ? r.day <= dailyLoginStreak : r.day < activeDay;
            const isCurrent = !claimedToday && r.day === activeDay;
            return (
              <div
                key={r.day}
                className={`rounded-xl p-2.5 sm:p-3 border flex flex-col justify-between gap-1.5 ${
                  isCurrent
                    ? 'bg-emerald-500/15 border-amber-400 ring-1 ring-amber-400/50'
                    : isDone
                      ? 'bg-[#0A1814] border-emerald-500/35 opacity-80'
                      : 'bg-[#151F2D] border-[#243247]'
                } ${r.day === 7 ? 'col-span-2 sm:col-span-2' : ''}`}
              >
                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider">
                  <span className="text-slate-400">{r.day}. Gün</span>
                  {isDone ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  ) : r.day === 7 ? (
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  ) : r.day === 6 ? (
                    <HeartPulse className="w-3.5 h-3.5 text-rose-400" />
                  ) : r.day === 2 || r.day === 3 ? (
                    <Zap className="w-3.5 h-3.5 text-sky-400" />
                  ) : (
                    <Wallet className="w-3.5 h-3.5 text-emerald-400" />
                  )}
                </div>
                <div>
                  <div className={`font-display font-bold text-xs sm:text-sm leading-snug ${r.tone}`}>
                    {r.title}
                  </div>
                  <div className="text-[10.5px] sm:text-[11px] text-amber-200/85 font-semibold mt-0.5">
                    {r.doubleText}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {adPlaying && (
          <div className="rounded-xl bg-[#0B1622] border border-amber-400/50 p-3 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-amber-200">
              <span className="inline-flex items-center gap-1.5">
                <PlayCircle className="w-4 h-4 text-amber-400 animate-pulse" />
                Video Reklam Oynatılıyor...
              </span>
              <span className="font-mono-num text-white">{adSecondsLeft} sn</span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all duration-700"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-400">
              Süre tamamlandığında {activeDay}. gün ödülünüz 2 katı olarak hesabınıza eklenecek.
            </p>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 pt-2.5 border-t border-emerald-500/20">
          <span className="text-xs text-slate-300 font-mono-num">
            Seri Durumu: <strong className="text-amber-300">{dailyLoginStreak}/7 Gün</strong>
          </span>

          <div className="flex flex-wrap sm:flex-nowrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={claimedToday || adPlaying}
              onClick={() => onClaim(false)}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2.5 rounded-xl bg-[#1C2A3B] hover:bg-[#25374D] disabled:opacity-45 border border-emerald-500/45 text-emerald-200 font-bold text-xs sm:text-sm cursor-pointer whitespace-nowrap"
            >
              <Gift className="w-4 h-4 shrink-0" />
              {claimedToday ? 'Bugünün Ödülü Alındı' : `${activeDay}. Gün Ödülünü Al`}
            </button>

            <button
              type="button"
              disabled={claimedToday || adPlaying}
              onClick={handleWatchAdDouble}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-emerald-400 hover:brightness-110 disabled:opacity-45 text-[#071310] font-extrabold text-xs sm:text-sm cursor-pointer whitespace-nowrap shadow-lg"
            >
              {vipActive ? (
                <Crown className="w-4 h-4 shrink-0" />
              ) : null}
              {adPlaying
                ? `Reklam (${adSecondsLeft}s)`
                : vipActive
                  ? 'VIP Reklamsız (2 Kat Al)'
                  : '🎬 Reklam İzle (2 Kat Al)'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
