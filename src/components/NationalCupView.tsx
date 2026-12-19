import React from 'react';
import { CalendarClock, CheckCircle2, Medal, Play, Radio, Trophy } from 'lucide-react';
import { Club, CupStage, NationalCupState, OnlineMatchReplay } from '../types';
import { formatTRY, getDaytimeCompetitionForDate, getNextDaytimeMatchTimestamp } from '../utils/engine';
import { CUP_STAGE_LABELS } from '../utils/nationalCup';
import { LiveOfferCountdown } from './LiveClock';

interface NationalCupViewProps {
  cup: NationalCupState | null;
  userClubId: string;
  clubs: Club[];
  seasonNumber: number;
  cupTrophies: number;
  isCareerMode: boolean;
  isCupLiveWindow: boolean;
  latestReplay?: OnlineMatchReplay | null;
  onPlayCupRoundCareer?: () => void;
  onWatchLiveOrHighlights?: (replay: OnlineMatchReplay, mode: 'live' | 'highlights') => void;
}

const STAGE_ORDER: Array<Exclude<CupStage, 'finished'>> = [
  'r16',
  'qf',
  'sf',
  'final',
];

export const NationalCupView: React.FC<NationalCupViewProps> = ({
  cup,
  userClubId,
  seasonNumber,
  cupTrophies,
  isCareerMode,
  isCupLiveWindow,
  latestReplay,
  onPlayCupRoundCareer,
  onWatchLiveOrHighlights,
}) => {
  if (!cup) {
    return (
      <div className="bg-[#121A26] border border-[#243247] rounded-2xl p-8 text-center text-slate-300">
        Ulusal Kupa kurası hazırlanıyor...
      </div>
    );
  }

  const daytimeComp = getDaytimeCompetitionForDate();
  const nextCupTs = getNextDaytimeMatchTimestamp();

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-gradient-to-br from-[#064E3B] via-[#0E241E] to-[#121A26] border border-emerald-500/35 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-amber-300">
            <Medal className="w-4 h-4" />
            Sezon {seasonNumber} · 16 Takımlı Tek Maçlı Eleme Kupası
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
            Ulusal Kupa
          </h2>
          <p className="text-xs sm:text-sm text-emerald-100/85 max-w-2xl">
            Tek günler saat <strong className="text-white font-mono-num">14:00</strong>&apos;da (Şampiyonlar Ligi ile dönüşümlü) oynanır. Her tur yayın &amp; bilet geliri kazandırır; ücretsiz elmas ödülü yoktur.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="bg-[#081512] border border-emerald-500/35 rounded-xl px-3.5 py-2 text-xs">
            <div className="text-slate-400">Kupa Müzesi</div>
            <div className="font-mono-num font-extrabold text-amber-300 text-base">
              {cupTrophies} Şampiyonluk
            </div>
          </div>

          {!isCareerMode ? (
            <div className="bg-[#081512] border border-amber-500/35 rounded-xl px-3.5 py-2 text-xs">
              <div className="text-amber-300 flex items-center gap-1 font-semibold">
                <CalendarClock className="w-3.5 h-3.5" />
                {daytimeComp === 'cup' ? 'Bugün 14:00 Kupa Günü' : 'Yarın 14:00 Kupa Günü'}
              </div>
              <div className="font-mono-num text-white font-bold mt-0.5">
                <LiveOfferCountdown targetMs={nextCupTs} zeroLabel="14:00 Maç Saati" />
              </div>
            </div>
          ) : (
            cup.stage !== 'finished' &&
            onPlayCupRoundCareer && (
              <button
                type="button"
                onClick={onPlayCupRoundCareer}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#071310] font-bold text-xs sm:text-sm cursor-pointer shadow-lg"
              >
                <Play className="w-4 h-4 fill-current" />
                Kariyer: {CUP_STAGE_LABELS[cup.stage]} Turunu Oyna
              </button>
            )
          )}

          {!isCareerMode && latestReplay && onWatchLiveOrHighlights && (
            <button
              type="button"
              onClick={() => onWatchLiveOrHighlights(latestReplay, isCupLiveWindow ? 'live' : 'highlights')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#071310] font-bold text-xs cursor-pointer"
            >
              <Radio className="w-3.5 h-3.5" />
              {isCupLiveWindow ? 'CANLI İZLE (2D)' : 'Son Kupa Özeti'}
            </button>
          )}
        </div>
      </div>

      {/* Champion Banner */}
      {cup.stage === 'finished' && cup.championName && (
        <div className="bg-gradient-to-r from-amber-500/20 via-emerald-500/15 to-amber-500/20 border border-amber-400/50 rounded-2xl p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Trophy className="w-7 h-7 text-amber-400 shrink-0" />
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                Ulusal Kupa Şampiyonu
              </div>
              <div className="font-display text-lg font-extrabold text-white">{cup.championName}</div>
            </div>
          </div>
          <span className="font-mono-num text-xs font-bold text-emerald-300 bg-[#081512] border border-emerald-500/35 px-3 py-1 rounded-lg">
            Final Ödülü: {formatTRY(4_200_000)}
          </span>
        </div>
      )}

      {/* 4-Round Knockout Tree */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {STAGE_ORDER.map((stage) => {
          const matches = cup.matches.filter((m) => m.stage === stage);
          const isCurrent = cup.stage !== 'finished' && cup.stage === stage;
          return (
            <div
              key={stage}
              className={`bg-[#121A26] border rounded-2xl overflow-hidden flex flex-col ${
                isCurrent ? 'border-amber-400/60 shadow-lg shadow-amber-950/20' : 'border-[#243247]'
              }`}
            >
              <div className="px-3.5 py-2.5 bg-[#0D1614] border-b border-[#243247] flex items-center justify-between">
                <span className="font-display font-bold text-xs uppercase tracking-wider text-white">
                  {CUP_STAGE_LABELS[stage]}
                </span>
                {isCurrent && (
                  <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-[10px] font-bold text-amber-300">
                    Aktif Tur
                  </span>
                )}
              </div>

              <div className="p-3 space-y-2.5 flex-1">
                {matches.length === 0 ? (
                  <div className="text-xs text-slate-500 text-center py-6">
                    Önceki tur tamamlandığında eşleşmeler oluşacak.
                  </div>
                ) : (
                  matches.map((m) => {
                    const userIn = m.homeClubId === userClubId || m.awayClubId === userClubId;
                    return (
                      <div
                        key={m.id}
                        className={`rounded-xl p-2.5 border text-xs space-y-1.5 ${
                          userIn
                            ? 'bg-emerald-500/12 border-emerald-500/45'
                            : 'bg-[#182232] border-[#243247]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`truncate ${
                              m.winnerClubId === m.homeClubId
                                ? 'font-bold text-emerald-300'
                                : m.homeClubId === userClubId
                                  ? 'font-bold text-white'
                                  : 'text-slate-200'
                            }`}
                          >
                            {m.homeName}
                          </span>
                          <span className="font-mono-num font-bold text-white shrink-0">
                            {m.played ? m.homeGoals : '-'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`truncate ${
                              m.winnerClubId === m.awayClubId
                                ? 'font-bold text-emerald-300'
                                : m.awayClubId === userClubId
                                  ? 'font-bold text-white'
                                  : 'text-slate-200'
                            }`}
                          >
                            {m.awayName}
                          </span>
                          <span className="font-mono-num font-bold text-white shrink-0">
                            {m.played ? m.awayGoals : '-'}
                          </span>
                        </div>
                        <div className="pt-1 border-t border-white/5 flex items-center justify-between text-[10px] text-slate-400">
                          <span>{m.played ? (m.penalties ? `Tamamlandı (${m.penalties})` : 'Tamamlandı') : 'Bekleniyor'}</span>
                          {m.played && m.winnerClubId && (
                            <span className="inline-flex items-center gap-0.5 text-emerald-400 font-semibold">
                              <CheckCircle2 className="w-3 h-3" /> Tur Atlayan Belli
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
