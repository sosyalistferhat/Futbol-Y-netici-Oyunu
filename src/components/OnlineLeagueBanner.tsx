import React from 'react';
import { Clock, Globe2, PauseCircle, Play, Radio, ShieldCheck, Trophy, Tv } from 'lucide-react';
import { OnlineMatchReplay } from '../types';
import { LiveMatchCountdown } from './LiveClock';

interface OnlineLeagueBannerProps {
  roomCode?: string;
  targetMatchAt?: number;
  remainingMs: number;
  isCupDay: boolean;
  playedToday: boolean;
  onlineBonusActive: boolean;
  liveWindowOpen?: boolean;
  lastReplay?: OnlineMatchReplay | null;
  onStartLive2D?: () => void;
  onWatchHighlights?: () => void;
  onGoToChampions?: () => void;
}

export const OnlineLeagueBanner: React.FC<OnlineLeagueBannerProps> = ({
  roomCode = 'ANADOLU1',
  targetMatchAt,
  remainingMs,
  isCupDay,
  playedToday,
  onlineBonusActive,
  liveWindowOpen = false,
  lastReplay,
  onStartLive2D,
  onWatchHighlights,
  onGoToChampions,
}) => {
  const effectiveTarget = targetMatchAt ?? Date.now() + remainingMs;
  return (
    <div className="bg-gradient-to-r from-[#0F1E2D] via-[#121A26] to-[#0E241C] border border-sky-500/40 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
      <div className="flex flex-wrap items-center gap-2.5 min-w-0">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-500/20 border border-sky-500/40 text-sky-300 text-xs font-bold shrink-0">
          <Globe2 className="w-3.5 h-3.5" />
          Online Lig · #{roomCode}
        </span>

        {liveWindowOpen && !playedToday && !isCupDay ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-500/20 border border-rose-500/50 text-rose-200 text-xs font-bold">
            <Radio className="w-3.5 h-3.5 text-rose-400" />
            21:00 Canlı Maç Saati Geldi!
          </span>
        ) : isCupDay ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-500/45 text-amber-300 text-xs font-semibold">
            <PauseCircle className="w-3.5 h-3.5" />
            Kupa Günü — 14:00 Turnuva Maçı
          </span>
        ) : playedToday ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-xs font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" />
            Bugünkü maç oynandı · Yarın 21:00&apos;de
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-200 font-mono-num">
            <Clock className="w-3.5 h-3.5 text-amber-400" />
            21:00 Lig Maçına:{' '}
            <LiveMatchCountdown targetMs={effectiveTarget} className="font-bold text-amber-300" />
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold ${
            onlineBonusActive
              ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
              : 'bg-[#182232] border-[#243247] text-slate-300'
          }`}
          title="Maç saatinde çevrimiçi olan menajerlerin takımına +%1.5 Canlı Kenar Yönetimi Bonusu verilir."
        >
          <Radio className={`w-3 h-3 ${onlineBonusActive ? 'text-emerald-400' : 'text-slate-400'}`} />
          {onlineBonusActive ? 'Canlı Kenar Aktif: +%1.5' : 'Maç Saatinde +%1.5 Bonus'}
        </span>

        {liveWindowOpen && !playedToday && !isCupDay && onStartLive2D && (
          <button
            onClick={onStartLive2D}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-xs font-extrabold cursor-pointer shadow"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            CANLI MAÇ BAŞLADI
          </button>
        )}

        {lastReplay && onWatchHighlights && (
          <button
            onClick={onWatchHighlights}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/45 text-sky-200 text-xs font-bold cursor-pointer"
          >
            <Tv className="w-3.5 h-3.5" />
            Maç Özetini İzle ({lastReplay.homeGoals}-{lastReplay.awayGoals})
          </button>
        )}

        {isCupDay && onGoToChampions && (
          <button
            onClick={onGoToChampions}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0B111A] text-xs font-bold cursor-pointer"
          >
            <Trophy className="w-3.5 h-3.5" />
            Şampiyonlar Ligi
          </button>
        )}
      </div>
    </div>
  );
};
