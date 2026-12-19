import React, { useMemo } from 'react';
import { Award, CalendarClock, Newspaper, Star, Trophy } from 'lucide-react';
import { Club, PressHeadline, Standing } from '../types';
import { formatTRY, SEASON_PRIZES, sortStandings } from '../utils/engine';
import { POSITION_BADGE_CLASSES } from '../data/clubs';

interface SeasonViewProps {
  clubs: Club[];
  userClub: Club;
  standings: Standing[];
  season: number;
  currentWeek: number;
  trophies: number;
  pressHeadlines?: PressHeadline[];
  onOpenSeasonEnd: () => void;
  onOpenLeaderboard?: () => void;
}

export const SeasonView: React.FC<SeasonViewProps> = ({
  clubs,
  userClub,
  standings,
  season,
  currentWeek,
  trophies,
  pressHeadlines = [],
  onOpenSeasonEnd,
  onOpenLeaderboard,
}) => {
  const sorted = useMemo(() => sortStandings(standings), [standings]);
  const rank = sorted.findIndex((s) => s.clubId === userClub.id) + 1;
  const totalWeeks = Math.max(14, (clubs.length - 1) * 2);
  const seasonFinished = currentWeek > totalWeeks;
  const progressPct = Math.min(100, Math.round(((currentWeek - 1) / totalWeeks) * 100));

  const topScorers = useMemo(() => {
    const all = clubs.flatMap((c) =>
      c.players.map((p) => ({ ...p, clubName: c.shortName }))
    );
    return all
      .filter((p) => p.goals > 0)
      .sort((a, b) => b.goals - a.goals || b.assists - a.assists)
      .slice(0, 8);
  }, [clubs]);

  const topAssists = useMemo(() => {
    const all = clubs.flatMap((c) =>
      c.players.map((p) => ({ ...p, clubName: c.shortName }))
    );
    return all
      .filter((p) => p.assists > 0)
      .sort((a, b) => b.assists - a.assists || b.goals - a.goals)
      .slice(0, 8);
  }, [clubs]);

  const retiringWatch = userClub.players.filter((p) => p.age >= 32);
  const expiringWatch = userClub.players.filter((p) => p.contractYears <= 1);

  return (
    <div className="space-y-6 flex-1 min-h-[calc(100dvh-5rem)] flex flex-col">
      {onOpenLeaderboard && (
        <div className="flex flex-wrap sm:inline-flex w-full sm:w-auto bg-[#0E1520] border border-[#243247] rounded-xl p-1 gap-1">
          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="flex-1 sm:flex-initial px-3 py-1.5 rounded-lg text-slate-300 hover:text-white text-xs font-semibold cursor-pointer text-center"
          >
            Küresel İlk 100
          </button>
          <button
            type="button"
            className="flex-1 sm:flex-initial px-3 py-1.5 rounded-lg bg-emerald-500 text-[#0B111A] text-xs font-bold text-center"
          >
            Sezon &amp; Manşetler
          </button>
        </div>
      )}
      <div className="bg-[#121A26] border border-[#243247] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-white flex items-center gap-2">
            <Award className="w-6 h-6 text-amber-400" />
            Sezon {season} Özeti & Ödüller
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            Sezon sonunda ödül paraları dağıtılır, oyuncular +1 yaşlanır, 34+ emekli olur ve 17 yaş yeni yetenekler kadroya katılır.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right font-mono-num">
            <div className="text-[11px] text-slate-400">Kazanılan Şampiyonluk</div>
            <div className="text-lg font-bold text-amber-400 flex items-center justify-end gap-1">
              <Trophy className="w-4 h-4" /> {trophies}
            </div>
          </div>
          {seasonFinished && (
            <button
              onClick={onOpenSeasonEnd}
              className="px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0B111A] font-semibold text-sm transition-colors cursor-pointer"
            >
              Sezonu Tamamla
            </button>
          )}
        </div>
      </div>

      {/* Season Progress Bar */}
      <div className="bg-[#121A26] border border-[#243247] rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <span className="text-sm font-semibold text-white">
            Sezon İlerlemesi: {seasonFinished ? `${totalWeeks} / ${totalWeeks} (Tamamlandı)` : `Hafta ${currentWeek} / ${totalWeeks}`}
          </span>
          <span className="font-mono-num text-xs text-emerald-400">
            Şu anki Sıra: {rank}. · Tahmini Ödül: {formatTRY(SEASON_PRIZES[rank] ?? 800_000)}
          </span>
        </div>
        <div className="w-full h-2.5 bg-[#0B111A] border border-[#243247] rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Top Scorers & Top Assists */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-[#121A26] border border-[#243247] rounded-xl p-5">
          <h3 className="font-display font-bold text-white text-base mb-3 flex items-center gap-2">
            <Star className="w-4 h-4 text-emerald-400" />
            Gol Krallığı Yarışı
          </h3>
          {topScorers.length === 0 ? (
            <p className="text-sm text-slate-400">Henüz gol kaydedilmedi. Maç oynandıkça liste güncellenecektir.</p>
          ) : (
            <div className="space-y-2">
              {topScorers.map((p, idx) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between py-2 px-3 rounded-lg bg-[#182232] border border-[#243247] text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono-num text-slate-400 w-4">{idx + 1}.</span>
                    <span className={`px-1.5 py-0.5 rounded font-bold text-[10px] ${POSITION_BADGE_CLASSES[p.group]}`}>
                      {p.position}
                    </span>
                    <div>
                      <div className="font-semibold text-white">{p.name}</div>
                      <div className="text-[11px] text-slate-400">{p.clubName}</div>
                    </div>
                  </div>
                  <div className="font-mono-num font-bold text-emerald-400 text-sm">{p.goals} Gol</div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-[#121A26] border border-[#243247] rounded-xl p-5">
          <h3 className="font-display font-bold text-white text-base mb-3 flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-blue-400" />
            Asist Krallığı Yarışı
          </h3>
          {topAssists.length === 0 ? (
            <p className="text-sm text-slate-400">Henüz asist kaydedilmedi.</p>
          ) : (
            <div className="space-y-2">
              {topAssists.map((p, idx) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between py-2 px-3 rounded-lg bg-[#182232] border border-[#243247] text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono-num text-slate-400 w-4">{idx + 1}.</span>
                    <span className={`px-1.5 py-0.5 rounded font-bold text-[10px] ${POSITION_BADGE_CLASSES[p.group]}`}>
                      {p.position}
                    </span>
                    <div>
                      <div className="font-semibold text-white">{p.name}</div>
                      <div className="text-[11px] text-slate-400">{p.clubName}</div>
                    </div>
                  </div>
                  <div className="font-mono-num font-bold text-blue-400 text-sm">{p.assists} Asist</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Prize Schedule + Squad Contract/Age Watch */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-[#121A26] border border-[#243247] rounded-xl p-5">
          <h3 className="font-display font-bold text-white text-base mb-3">Anadolu Ligi Sıralama Ödülleri</h3>
          <div className="grid grid-cols-2 gap-2 text-xs">
            {Object.entries(SEASON_PRIZES).map(([pos, amount]) => (
              <div
                key={pos}
                className={`flex items-center justify-between px-3 py-2 rounded-lg border ${
                  Number(pos) === rank
                    ? 'bg-emerald-500/12 border-emerald-500/50 text-emerald-200'
                    : 'bg-[#182232] border-[#243247] text-slate-300'
                }`}
              >
                <span className="font-semibold">{pos}. Sıra</span>
                <span className="font-mono-num font-bold">{formatTRY(amount)}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-[#121A26] border border-[#243247] rounded-xl p-5 space-y-4">
          <div>
            <h3 className="font-display font-bold text-white text-sm mb-2">
              Sözleşmesi Bitecek Oyuncular ({expiringWatch.length})
            </h3>
            {expiringWatch.length === 0 ? (
              <p className="text-xs text-slate-400">Bu sezon sonunda sözleşmesi bitecek oyuncunuz yok.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {expiringWatch.map((p) => (
                  <span
                    key={p.id}
                    className="px-2.5 py-1 rounded bg-[#182232] border border-amber-500/35 text-xs text-amber-200"
                  >
                    {p.name} ({p.position}, {p.rating})
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-[#243247]">
            <h3 className="font-display font-bold text-white text-sm mb-2">
              Emeklilik Adayları (32+ Yaş: {retiringWatch.length})
            </h3>
            {retiringWatch.length === 0 ? (
              <p className="text-xs text-slate-400">Takımınız genç, yakın dönemde emeklilik riski düşük.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {retiringWatch.map((p) => (
                  <span
                    key={p.id}
                    className="px-2.5 py-1 rounded bg-[#182232] border border-[#243247] text-xs text-slate-300"
                  >
                    {p.name} ({p.age} yaş)
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Weekly Press Headlines */}
      <div className="bg-[#121A26] border border-emerald-500/30 rounded-xl p-5 space-y-3">
        <h3 className="font-display font-bold text-white text-base flex items-center gap-2">
          <Newspaper className="w-4 h-4 text-amber-400" />
          Haftanın Lig Manşetleri
        </h3>
        {pressHeadlines.length === 0 ? (
          <p className="text-xs text-slate-400">
            Resmi lig, Şampiyonlar Ligi ve Ulusal Kupa maçları tamamlandıkça spor basını manşetleri burada yayınlanacaktır.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pressHeadlines.slice(0, 8).map((h) => (
              <div
                key={h.id}
                className="bg-[#182232] border border-[#243247] rounded-xl p-3.5 space-y-1"
              >
                <div className="flex items-center justify-between text-[10px] font-mono-num">
                  <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-amber-300 font-bold uppercase">
                    {h.tag === 'AVRUPA'
                      ? 'Şampiyonlar Ligi'
                      : h.tag === 'KUPA'
                        ? 'Ulusal Kupa'
                        : h.tag === 'TRANSFER'
                          ? 'Transfer'
                          : `Hafta ${h.week}`}
                  </span>
                  <span className="text-slate-500">Sezon {h.season}</span>
                </div>
                <div className="font-display font-bold text-sm text-white">{h.headline}</div>
                <p className="text-xs text-slate-300 leading-relaxed">{h.subline}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
