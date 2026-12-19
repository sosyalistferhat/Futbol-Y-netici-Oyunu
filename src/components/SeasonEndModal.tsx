import React, { useState } from 'react';
import { Award, Check, Sparkles, Trophy, UserMinus, X } from 'lucide-react';
import { ExpiringPlayerDecision, SeasonSummary } from '../types';
import { formatTRY } from '../utils/engine';
import { POSITION_BADGE_CLASSES, POSITION_GROUP_MAP } from '../data/clubs';

interface SeasonEndModalProps {
  summary: SeasonSummary;
  clubBudget: number;
  onConfirmNextSeason: (decisions: ExpiringPlayerDecision[]) => void;
}

export const SeasonEndModal: React.FC<SeasonEndModalProps> = ({
  summary,
  clubBudget,
  onConfirmNextSeason,
}) => {
  const [decisions, setDecisions] = useState<ExpiringPlayerDecision[]>(summary.expiringPlayers);

  const toggleDecision = (playerId: string, decision: 'renew' | 'release') => {
    setDecisions((prev) =>
      prev.map((d) => (d.playerId === playerId ? { ...d, decision } : d))
    );
  };

  const totalRenewalFee = decisions
    .filter((d) => d.decision === 'renew')
    .reduce((sum, d) => sum + d.renewalFee, 0);

  const availableFunds = Math.max(0, clubBudget + summary.prizeMoney);
  const insufficientFunds = totalRenewalFee > availableFunds;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
      <div className="bg-[#121A26] border border-[#243247] rounded-2xl max-w-3xl w-full p-6 max-h-[90vh] overflow-y-auto space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-widest text-amber-400 flex items-center gap-1.5 mb-1">
              <Trophy className="w-4 h-4" />
              Sezon {summary.season} Tamamlandı
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
              {summary.finalRank === 1 ? 'Şampiyon Oldunuz!' : `Anadolu Ligi ${summary.finalRank}. Sıra`}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Şampiyon: <strong className="text-amber-300">{summary.championName}</strong>
              {summary.qualifiedForCL && (
                <span className="text-sky-400 font-semibold ml-2">
                  (İlk 2&apos;de bitirerek Şampiyonlar Ligi&apos;ne katıldınız!)
                </span>
              )}
              {summary.isLastPlace && (
                <span className="text-rose-400 font-semibold ml-2">
                  (Son sırada bitirdiğiniz için yeni sezonda yönetim değişikliği yaşanacak!)
                </span>
              )}
            </p>
          </div>
          <div className="text-right shrink-0">
            <div className="text-xs text-slate-400">Sezon Ödülü</div>
            <div className="font-mono-num text-2xl font-bold text-emerald-400">
              +{formatTRY(summary.prizeMoney)}
            </div>
            <div className="text-[11px] text-slate-400 font-mono-num mt-0.5">
              Toplam Bütçe: {formatTRY(availableFunds)}
            </div>
          </div>
        </div>

        {/* Highlights: Aging/Regen/Retirements */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-[#182232] border border-[#243247] rounded-xl p-4">
            <h3 className="font-display font-bold text-white text-sm mb-2 flex items-center gap-1.5">
              <UserMinus className="w-4 h-4 text-rose-400" />
              Emekli Olanlar (34+ Yaş)
            </h3>
            {summary.retiredPlayers.length === 0 ? (
              <p className="text-xs text-slate-400">Bu sezon emeklilik kararı alan oyuncu yok.</p>
            ) : (
              <ul className="space-y-1 text-xs text-slate-300 max-h-[120px] overflow-y-auto">
                {summary.retiredPlayers.map((r, i) => (
                  <li key={i}>
                    {r.playerName} <span className="text-slate-500">({r.clubName}, {r.age} yaş)</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="bg-[#182232] border border-[#243247] rounded-xl p-4">
            <h3 className="font-display font-bold text-white text-sm mb-2 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-amber-400" />
              Altyapı & Genç Yetenekler (Regen)
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Yeni sezonda tüm kulüplere <strong className="text-amber-300">17 yaşında yüksek potansiyelli altyapı yeteneği</strong> katılacak ve transfer pazarına yeni bir genç yıldız eklenecek.
            </p>
          </div>
        </div>

        {/* Expiring Player Contracts */}
        <div className="bg-[#182232] border border-[#243247] rounded-xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="font-display font-bold text-white text-sm flex items-center gap-1.5">
              <Award className="w-4 h-4 text-emerald-400" />
              Sözleşmesi Biten Oyuncular ({decisions.length})
            </h3>
            <span className={`font-mono-num text-xs ${insufficientFunds ? 'text-rose-400 font-bold' : 'text-amber-300'}`}>
              Yenileme Maliyeti: {formatTRY(totalRenewalFee)} / {formatTRY(availableFunds)}
            </span>
          </div>

          {decisions.length === 0 ? (
            <p className="text-xs text-slate-400">Yenileme gerektiren sözleşme bulunmuyor.</p>
          ) : (
            <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
              {decisions.map((d) => (
                <div
                  key={d.playerId}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#121A26] border border-[#243247] text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-1.5 py-0.5 rounded font-bold text-[10px] ${
                        POSITION_BADGE_CLASSES[POSITION_GROUP_MAP[d.position]]
                      }`}
                    >
                      {d.position}
                    </span>
                    <div>
                      <div className="font-semibold text-white">{d.name}</div>
                      <div className="text-[11px] text-slate-400 font-mono-num">
                        Yaş {d.age} · Güç {d.rating} · İmza Ücreti {formatTRY(d.renewalFee)}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => toggleDecision(d.playerId, 'renew')}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                        d.decision === 'renew'
                          ? 'bg-emerald-500 text-[#0B111A]'
                          : 'bg-[#182232] text-slate-300 border border-[#243247]'
                      }`}
                    >
                      <Check className="w-3 h-3" /> Yenile (+3 Yıl)
                    </button>
                    <button
                      onClick={() => toggleDecision(d.playerId, 'release')}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                        d.decision === 'release'
                          ? 'bg-rose-500 text-white'
                          : 'bg-[#182232] text-slate-300 border border-[#243247]'
                      }`}
                    >
                      <X className="w-3 h-3" /> Serbest Bırak
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {insufficientFunds && (
            <p className="text-xs text-rose-400 font-semibold mt-3">
              Bütçe + sezon ödülü toplamı yenileme maliyeti için yetersiz. Bazı oyuncuları serbest bırakın.
            </p>
          )}
        </div>

        <div className="flex justify-end pt-2">
          <button
            disabled={insufficientFunds}
            onClick={() => onConfirmNextSeason(decisions)}
            className="px-6 py-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 disabled:cursor-not-allowed text-[#0B111A] font-semibold text-sm transition-colors cursor-pointer"
          >
            Yeni Sezona Başla (Sezon {summary.season + 1})
          </button>
        </div>
      </div>
    </div>
  );
};
