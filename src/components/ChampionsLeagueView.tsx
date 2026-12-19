import React, { useMemo, useState } from 'react';
import { Award, CalendarClock, Crown, Globe2, Play, Shield, Sparkles, Trophy, Users } from 'lucide-react';
import { ChampionsLeagueState, Club, Standing } from '../types';
import { CL_STAGE_LABELS, sortCLStandings } from '../utils/championsLeague';
import { formatTRY, sortStandings } from '../utils/engine';

interface ChampionsLeagueViewProps {
  cl: ChampionsLeagueState | null | undefined;
  userClub: Club;
  standings: Standing[];
  clTrophies: number;
  season: number;
  isCareerMode?: boolean;
  onAdvanceRound: () => void;
  onLaunchPool: () => void;
}

export const ChampionsLeagueView: React.FC<ChampionsLeagueViewProps> = ({
  cl,
  userClub,
  standings,
  clTrophies,
  season,
  isCareerMode = false,
  onAdvanceRound,
  onLaunchPool,
}) => {
  const [selectedGroup, setSelectedGroup] = useState<string>('A');

  const leagueRank = useMemo(() => {
    const sorted = sortStandings(standings);
    return sorted.findIndex((s) => s.clubId === userClub.id) + 1;
  }, [standings, userClub.id]);

  const teamMap = useMemo(() => {
    const map = new Map<string, ChampionsLeagueState['teams'][number]>();
    cl?.teams.forEach((t) => map.set(t.id, t));
    return map;
  }, [cl]);

  const userGroupId = useMemo(() => {
    if (!cl) return 'A';
    return cl.groups.find((g) => g.teamIds.includes(cl.userTeamId))?.id ?? 'A';
  }, [cl]);

  const activeGroupId = cl?.groups.some((g) => g.id === selectedGroup) ? selectedGroup : userGroupId;
  const activeGroup = cl?.groups.find((g) => g.id === activeGroupId);
  const championTeam = cl?.championTeamId ? teamMap.get(cl.championTeamId) : null;
  const userWonCL = cl?.championTeamId === cl?.userTeamId && Boolean(cl?.championTeamId);

  if (!cl) {
    const inTop2 = leagueRank > 0 && leagueRank <= 2;
    return (
      <div className="space-y-5">
        <div className="bg-gradient-to-br from-[#0F2438] via-[#121A26] to-[#1E1B4B] border border-[#2B3B56] rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-amber-400">
              <Globe2 className="w-4 h-4" />
              32 Takımlı Küresel Turnuva Havuzu
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
              Şampiyonlar Ligi
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              18 takımlı Anadolu Ligi&apos;nde sezonu <strong>ilk 2 sırada</strong> bitiren kulüpler otomatik olarak bir sonraki sezon Şampiyonlar Ligi&apos;ne katılır. Farklı liglerin şampiyonları takım güçlerine göre eşleştirilerek 8 grup (32 takım) + eleme turları oluşturulur.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2 text-xs">
              <span className={`px-3 py-1 rounded-lg font-semibold border ${
                inTop2
                  ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                  : 'bg-[#182232] border-[#243247] text-slate-300'
              }`}>
                Mevcut Lig Sıranız: <strong>{leagueRank || '-'}.</strong> {inTop2 ? '(Katılım Hattında!)' : '(İlk 2 hedefleyin)'}
              </span>
              <span className="px-3 py-1 rounded-lg bg-[#182232] border border-[#243247] text-amber-300 font-semibold flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5" />
                Kupa Sayısı: {clTrophies}
              </span>
            </div>
          </div>

          <div className="shrink-0 bg-[#0B111A]/80 border border-[#243247] rounded-xl p-4 w-full md:w-72 space-y-3">
            <div className="text-xs font-bold text-white flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-sky-400" />
              Turnuva Ödülleri
            </div>
            <div className="space-y-1.5 text-xs font-mono-num">
              <div className="flex justify-between text-slate-300">
                <span>Grup Maçı Yayın</span>
                <span className="text-emerald-400 font-bold">+₺950.000</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Çeyrek / Yarı Final</span>
                <span className="text-emerald-400 font-bold">+₺2.8M / ₺4.5M</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Şampiyonluk Ödülü</span>
                <span className="text-amber-400 font-bold">+₺12M &amp; Kupa Rozeti</span>
              </div>
            </div>
            <button
              onClick={onLaunchPool}
              className="w-full py-2.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white font-bold text-xs transition-colors cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              32 Takımlı Sezon {season} Havuzunu Kur
            </button>
            <p className="text-[10px] text-slate-500 text-center">
              Sezonu ilk 2&apos;de bitirince otomatik açılır veya yukarıdan hemen deneyimleyebilirsiniz.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-[#121A26] border border-[#243247] rounded-xl p-4 space-y-1">
            <div className="text-xs font-bold text-sky-400 flex items-center gap-1.5">
              <Users className="w-4 h-4" /> Güç Eşleştirmesi
            </div>
            <p className="text-xs text-slate-400">
              Sistem farklı liglerdeki şampiyonları güç puanına göre otomatik dengeli gruplara yerleştirir.
            </p>
          </div>
          <div className="bg-[#121A26] border border-[#243247] rounded-xl p-4 space-y-1">
            <div className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
              <Shield className="w-4 h-4" /> Bot Tamamlama
            </div>
            <p className="text-xs text-slate-400">
              32 takıma eksik kalan slotlar diğer liglerin güçlü yapay zeka şampiyonlarıyla anında tamamlanır.
            </p>
          </div>
          <div className="bg-[#121A26] border border-[#243247] rounded-xl p-4 space-y-1">
            <div className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
              <Award className="w-4 h-4" /> Kupa Rozeti
            </div>
            <p className="text-xs text-slate-400">
              Finali kazanan menajerin profiline kalıcı Şampiyonlar Ligi Kupa Rozeti ve şampiyonluk primi eklenir.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const humanCount = cl.teams.filter((t) => t.isHuman).length;
  const currentRoundMatches = cl.matches.filter((m) => m.round === Math.min(7, cl.round));
  const knockoutStages: Array<{ id: 'r16' | 'qf' | 'sf' | 'final'; label: string }> = [
    { id: 'r16', label: 'Son 16' },
    { id: 'qf', label: 'Çeyrek Final' },
    { id: 'sf', label: 'Yarı Final' },
    { id: 'final', label: 'Final' },
  ];

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-[#0F2438] via-[#121A26] to-[#1E1B4B] border border-[#2B3B56] rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-sky-400 mb-1">
            <Globe2 className="w-3.5 h-3.5" />
            <span>{cl.tierLabel}</span>
            <span className="text-slate-600">·</span>
            <span className="text-emerald-400">{humanCount} Gerçek / {32 - humanCount} Bot</span>
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-400" />
            Şampiyonlar Ligi · {CL_STAGE_LABELS[cl.stage]}
          </h2>
          <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs font-mono-num">
            <span className="text-emerald-400 font-bold">Kazanılan Yayın: {formatTRY(cl.earnedCash)}</span>
            <span className="text-amber-300 font-bold">Kupalar: {clTrophies}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {cl.stage !== 'finished' ? (
            isCareerMode ? (
              <button
                onClick={onAdvanceRound}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0B111A] font-bold text-xs sm:text-sm cursor-pointer transition-colors"
              >
                <Play className="w-4 h-4 fill-current" />
                {cl.stage === 'group' ? `Grup ${cl.round}. Maçı Oyna` : `${CL_STAGE_LABELS[cl.stage]} Oyna`}
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#081512] border border-emerald-500/35 text-emerald-300 text-xs font-bold">
                <CalendarClock className="w-4 h-4 text-amber-400" />
                Otomatik Saat: Çift Günler 14:00
              </span>
            )
          ) : (
            <div className="px-4 py-2 rounded-xl bg-[#0B111A] border border-amber-500/40 text-xs font-bold text-amber-300 flex items-center gap-2">
              <Crown className="w-4 h-4 text-amber-400" />
              {userWonCL ? 'ŞAMPİYONSUNUZ!' : `Şampiyon: ${championTeam?.shortName ?? '-'}`}
            </div>
          )}
        </div>
      </div>

      {cl.lastResultNote && (
        <div className="bg-[#121A26] border border-emerald-500/40 rounded-xl px-4 py-2.5 text-xs text-emerald-200 font-medium">
          {cl.lastResultNote}
        </div>
      )}

      {/* Groups View (8 Groups A..H) */}
      <div className="bg-[#121A26] border border-[#243247] rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display font-bold text-white text-sm">Gruplar (8 × 4 = 32 Takım)</h3>
          <div className="flex flex-wrap gap-1">
            {cl.groups.map((g) => {
              const hasUser = g.teamIds.includes(cl.userTeamId);
              return (
                <button
                  key={g.id}
                  onClick={() => setSelectedGroup(g.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-mono-num font-bold cursor-pointer ${
                    activeGroupId === g.id
                      ? 'bg-emerald-500 text-[#0B111A]'
                      : hasUser
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                        : 'bg-[#182232] text-slate-400 border border-[#243247]'
                  }`}
                >
                  {g.id}
                </button>
              );
            })}
          </div>
        </div>

        {activeGroup && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 overflow-x-auto min-w-0">
              <table className="w-full text-[11px] sm:text-xs">
                <thead className="bg-[#182232] text-slate-400 uppercase text-[10px]">
                  <tr>
                    <th className="py-2 px-2 sm:px-2.5 text-left">Grup {activeGroup.id}</th>
                    <th className="hidden sm:table-cell py-2 px-1.5 text-center">Güç</th>
                    <th className="py-2 px-1 sm:px-1.5 text-center">O</th>
                    <th className="py-2 px-1 sm:px-1.5 text-center">G</th>
                    <th className="py-2 px-1 sm:px-1.5 text-center">B</th>
                    <th className="py-2 px-1 sm:px-1.5 text-center">M</th>
                    <th className="py-2 px-1 sm:px-1.5 text-center">Av</th>
                    <th className="py-2 px-1.5 sm:px-2 text-center">P</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#243247]">
                  {sortCLStandings(activeGroup.standings).map((row, idx) => {
                    const team = teamMap.get(row.teamId);
                    if (!team) return null;
                    const gd = row.goalsFor - row.goalsAgainst;
                    return (
                      <tr
                        key={row.teamId}
                        className={team.isUser ? 'bg-emerald-500/15' : ''}
                      >
                        <td className="py-2 px-2 sm:px-2.5 max-w-[135px] sm:max-w-none">
                          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                            <span className={`font-mono-num text-[10px] font-bold w-3 shrink-0 ${idx < 2 ? 'text-emerald-400' : 'text-slate-500'}`}>
                              {idx + 1}
                            </span>
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: team.primaryColor }}
                            />
                            <div className="min-w-0">
                              <div className={`font-semibold truncate ${team.isUser ? 'text-emerald-300' : 'text-white'}`}>
                                {team.shortName}
                              </div>
                              <div className="text-[10px] text-slate-500 truncate">{team.leagueLabel}</div>
                            </div>
                          </div>
                        </td>
                        <td className="hidden sm:table-cell py-2 px-1.5 text-center font-mono-num text-amber-300">{team.rating}</td>
                        <td className="py-2 px-1 sm:px-1.5 text-center font-mono-num text-slate-300">{row.played}</td>
                        <td className="py-2 px-1 sm:px-1.5 text-center font-mono-num text-emerald-300">{row.won}</td>
                        <td className="py-2 px-1 sm:px-1.5 text-center font-mono-num text-slate-400">{row.drawn}</td>
                        <td className="py-2 px-1 sm:px-1.5 text-center font-mono-num text-rose-300">{row.lost}</td>
                        <td className="py-2 px-1 sm:px-1.5 text-center font-mono-num text-slate-300">{gd > 0 ? `+${gd}` : gd}</td>
                        <td className="py-2 px-1.5 sm:px-2 text-center font-mono-num font-bold text-white">{row.points}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="lg:col-span-5 space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-400 mb-1">
                Grup {activeGroup.id} Maçları
              </div>
              {cl.matches
                .filter((m) => m.stage === 'group' && m.groupId === activeGroup.id)
                .map((m) => {
                  const h = teamMap.get(m.homeTeamId);
                  const a = teamMap.get(m.awayTeamId);
                  if (!h || !a) return null;
                  const mine = h.isUser || a.isUser;
                  return (
                    <div
                      key={m.id}
                      className={`px-3 py-1.5 rounded-lg border flex items-center justify-between text-xs ${
                        mine ? 'bg-emerald-500/10 border-emerald-500/40' : 'bg-[#182232] border-[#243247]'
                      }`}
                    >
                      <span className="truncate flex-1 text-slate-200 font-medium">{h.shortName}</span>
                      <span className="font-mono-num font-bold px-2 text-white">
                        {m.played ? `${m.homeGoals} - ${m.awayGoals}` : `H${m.round}`}
                      </span>
                      <span className="truncate flex-1 text-right text-slate-200 font-medium">{a.shortName}</span>
                    </div>
                  );
                })}
            </div>
          </div>
        )}
      </div>

      {/* Knockout Bracket: Son 16, Çeyrek Final, Yarı Final, Final */}
      <div className="bg-[#121A26] border border-[#243247] rounded-xl p-4 space-y-3">
        <h3 className="font-display font-bold text-white text-sm">Eleme Turları (Son 16 → Final)</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {knockoutStages.map(({ id, label }) => {
            const stageMatches = cl.matches.filter((m) => m.stage === id);
            return (
              <div key={id} className="bg-[#0E1520] border border-[#243247] rounded-xl p-3 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                  {label}
                </div>
                {stageMatches.length === 0 ? (
                  <p className="text-[11px] text-slate-500">Önceki tur tamamlanınca eşleşmeler belirlenecek.</p>
                ) : (
                  <div className="space-y-1.5">
                    {stageMatches.map((m) => {
                      const h = teamMap.get(m.homeTeamId);
                      const a = teamMap.get(m.awayTeamId);
                      if (!h || !a) return null;
                      const mine = h.isUser || a.isUser;
                      return (
                        <div
                          key={m.id}
                          className={`p-2 rounded-lg border text-[11px] space-y-1 ${
                            mine ? 'bg-emerald-500/12 border-emerald-500/50' : 'bg-[#182232] border-[#243247]'
                          }`}
                        >
                          <div className="flex justify-between gap-2">
                            <span className={`truncate ${m.winnerTeamId === h.id ? 'text-emerald-300 font-bold' : 'text-slate-200'}`}>
                              {h.shortName}
                            </span>
                            <span className="font-mono-num font-bold text-white">
                              {m.played ? m.homeGoals : '-'}
                            </span>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className={`truncate ${m.winnerTeamId === a.id ? 'text-emerald-300 font-bold' : 'text-slate-200'}`}>
                              {a.shortName}
                            </span>
                            <span className="font-mono-num font-bold text-white">
                              {m.played ? m.awayGoals : '-'}
                            </span>
                          </div>
                          {m.penalties && (
                            <div className="text-[10px] text-amber-300 font-mono-num text-center">
                              {m.penalties}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Quick preview of current round matchups */}
      {cl.stage !== 'finished' && currentRoundMatches.length > 0 && cl.stage === 'group' && (
        <div className="text-[11px] text-slate-500 text-center">
          Bu turda toplam {currentRoundMatches.length} maç oynanacak. Her maç yayın ve bilet geliri kazandırır.
        </div>
      )}
    </div>
  );
};
