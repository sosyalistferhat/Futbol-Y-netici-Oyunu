import React, { useEffect, useState } from 'react';
import { Award, Crown, Globe2, Medal, RefreshCw, Shield, Sparkles, Trophy } from 'lucide-react';
import { DirectChatTarget, LeaderboardEntry } from '../types';
import { fetchTop100Leaderboard } from '../firebase';

interface LeaderboardViewProps {
  currentEntry: LeaderboardEntry;
  earnedBadges: string[];
  vipActive: boolean;
  onOpenSeason?: () => void;
  onOpenDirectMessage?: (target: DirectChatTarget) => void;
}

const BADGE_CATALOG: Array<{ id: string; title: string; desc: string }> = [
  {
    id: 'Namağlup Şampiyon',
    title: 'Namağlup Şampiyon',
    desc: 'Sezonu yenilgisiz tamamlayıp lig kupasını kaldırarak kazanılır.',
  },
  {
    id: 'Yetenek Avcısı',
    title: 'Yetenek Avcısı',
    desc: 'Antrenman veya altyapı ile genç yetenek geliştirerek kazanılır.',
  },
  {
    id: 'Kupa Koleksiyoneri',
    title: 'Kupa Koleksiyoneri',
    desc: 'Toplamda en az 3 kupa (Lig, Şampiyonlar Ligi, Ulusal Kupa) kazanarak açılır.',
  },
];

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({
  currentEntry,
  earnedBadges,
  vipActive,
  onOpenSeason,
  onOpenDirectMessage,
}) => {
  const [rows, setRows] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const loadLeaderboard = async () => {
    setLoading(true);
    try {
      const data = await fetchTop100Leaderboard();
      const merged = data.some((d) => d.ownerId === currentEntry.ownerId)
        ? data
        : [...data, currentEntry].sort((a, b) => b.prestigePoints - a.prestigePoints).slice(0, 100);
      setRows(merged);
    } catch {
      setRows([currentEntry]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLeaderboard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentEntry.prestigePoints, currentEntry.trophies, currentEntry.clTrophies, currentEntry.cupTrophies]);

  const userRankIdx = rows.findIndex((r) => r.ownerId === currentEntry.ownerId);

  return (
    <div className="space-y-5 flex-1 min-h-[calc(100dvh-5rem)] flex flex-col">
      {onOpenSeason && (
        <div className="flex flex-wrap sm:inline-flex w-full sm:w-auto bg-[#0E1520] border border-[#243247] rounded-xl p-1 gap-1">
          <button
            type="button"
            className="flex-1 sm:flex-initial px-3 py-1.5 rounded-lg bg-emerald-500 text-[#0B111A] text-xs font-bold text-center"
          >
            Küresel İlk 100
          </button>
          <button
            type="button"
            onClick={onOpenSeason}
            className="flex-1 sm:flex-initial px-3 py-1.5 rounded-lg text-slate-300 hover:text-white text-xs font-semibold cursor-pointer text-center"
          >
            Sezon &amp; Manşetler
          </button>
        </div>
      )}
      {/* Hero Banner */}
      <div className="bg-gradient-to-br from-[#064E3B] via-[#0E241E] to-[#121A26] border border-amber-500/35 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white flex items-center gap-2">
            <Globe2 className="w-6 h-6 text-amber-300 shrink-0" />
            Küresel İlk 100
          </h2>
        </div>

        <div className="flex items-center gap-3">
          <div className="bg-[#081512] border border-amber-400/40 rounded-xl px-4 py-2 text-right font-mono-num">
            <div className="text-[10px] text-slate-400 uppercase">Senin Prestijin</div>
            <div className="text-xl font-extrabold text-amber-300">{currentEntry.prestigePoints} P</div>
            <div className="text-[10px] text-emerald-300">
              {userRankIdx >= 0 ? `Sıra: #${userRankIdx + 1}` : 'İlk 100 Dışı'}
            </div>
          </div>

          <button
            type="button"
            onClick={loadLeaderboard}
            disabled={loading}
            className="p-2.5 rounded-xl bg-[#112520] hover:bg-[#17332C] border border-emerald-500/35 text-emerald-300 cursor-pointer disabled:opacity-50"
            title="Sıralamayı Yenile"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* 3 Signature Badges */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {BADGE_CATALOG.map((b) => {
          const unlocked = earnedBadges.includes(b.id);
          return (
            <div
              key={b.id}
              className={`rounded-xl p-3.5 border flex items-start gap-3 ${
                unlocked
                  ? 'bg-gradient-to-br from-amber-500/15 to-emerald-500/10 border-amber-400/50'
                  : 'bg-[#121A26] border-[#243247] opacity-75'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                  unlocked ? 'bg-amber-400 text-[#071310]' : 'bg-[#182232] text-slate-500'
                }`}
              >
                <Award className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-display font-bold text-sm text-white truncate">{b.title}</span>
                  {unlocked && (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[9px] font-bold">
                      AÇILDI
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">{b.desc}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Top 100 Table */}
      <div className="bg-[#121A26] border border-[#243247] rounded-2xl overflow-hidden flex-1 flex flex-col w-full min-w-0">
        <div className="overflow-x-auto flex-1">
          <table className="w-full text-[11px] sm:text-xs">
            <thead className="bg-[#0D1614] text-slate-400 uppercase tracking-wider text-[10px]">
              <tr>
                <th className="py-2.5 sm:py-3 px-2 sm:px-3 text-left w-10 sm:w-14">#</th>
                <th className="py-2.5 sm:py-3 px-2 sm:px-3 text-left">Menajer &amp; Kulüp</th>
                <th className="hidden sm:table-cell py-3 px-2 text-center">Sezon</th>
                <th className="py-2.5 sm:py-3 px-1.5 sm:px-2 text-center">Kupa</th>
                <th className="hidden md:table-cell py-3 px-3 text-left">Rozetler</th>
                <th className="py-2.5 sm:py-3 px-2 sm:px-3 text-right">Prestij</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#243247]">
              {rows.map((entry, idx) => {
                const isSelf = entry.ownerId === currentEntry.ownerId;
                const rank = idx + 1;
                const totalCups = entry.trophies + entry.clTrophies + entry.cupTrophies;
                return (
                  <tr
                    key={entry.ownerId}
                    className={
                      isSelf
                        ? 'bg-emerald-500/12 border-l-2 border-l-amber-400'
                        : 'hover:bg-[#182232]/70'
                    }
                  >
                    <td className="py-2.5 px-2 sm:px-3 font-mono-num font-extrabold">
                      {rank === 1 ? (
                        <span className="inline-flex items-center gap-0.5 sm:gap-1 text-amber-300">
                          <Trophy className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> 1
                        </span>
                      ) : rank <= 3 ? (
                        <span className="inline-flex items-center gap-0.5 sm:gap-1 text-emerald-300">
                          <Medal className="w-3.5 h-3.5" /> {rank}
                        </span>
                      ) : (
                        <span className="text-slate-400">#{rank}</span>
                      )}
                    </td>
                    <td className="py-2.5 px-2 sm:px-3 max-w-[155px] sm:max-w-none">
                      <div className="flex items-center gap-1.5 font-semibold text-white min-w-0">
                        <Shield className="w-3.5 h-3.5 shrink-0" style={{ color: entry.primaryColor || '#10B981' }} />
                        {!isSelf && onOpenDirectMessage ? (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenDirectMessage({
                                uid: entry.ownerId,
                                name: entry.managerName,
                                clubShort: entry.clubCode || entry.clubName,
                              })
                            }
                            title={`${entry.managerName} ile özel mesaj başlat`}
                            className="truncate text-left hover:text-amber-300 hover:underline cursor-pointer"
                          >
                            {entry.managerName}
                          </button>
                        ) : (
                          <span className="truncate">{entry.managerName}</span>
                        )}
                        {isSelf && vipActive && (
                          <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {entry.clubName} ({entry.clubCode})
                      </div>
                    </td>
                    <td className="hidden sm:table-cell py-2.5 px-2 text-center font-mono-num text-emerald-300 font-bold">
                      S{entry.season}
                    </td>
                    <td className="py-2.5 px-1.5 sm:px-2 text-center font-mono-num text-amber-300 font-bold">
                      {totalCups}
                    </td>
                    <td className="hidden md:table-cell py-2.5 px-3">
                      <div className="flex flex-wrap gap-1">
                        {entry.badges.slice(0, 3).map((bg) => (
                          <span
                            key={bg}
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-[9px] font-bold text-amber-200"
                          >
                            <Sparkles className="w-2.5 h-2.5" />
                            {bg}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-2.5 px-2 sm:px-3 text-right font-mono-num font-extrabold text-amber-300 text-xs sm:text-sm whitespace-nowrap">
                      {entry.prestigePoints.toLocaleString('tr-TR')}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
