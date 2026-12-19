import React, { useState } from 'react';
import { Activity, CheckCircle2, Gem, PlayCircle, Shield, Sparkles, Zap } from 'lucide-react';
import { Club, Player, TrainingFocus } from '../types';
import { POSITION_BADGE_CLASSES } from '../data/clubs';
import { getPlayerInjuryHours, getTodayDateKey } from '../utils/engine';
import { RecoverySupportBar } from './RecoverySupportBar';
import { InspectablePlayer, PlayerDetailPopover } from './PlayerDetailPopover';

interface TrainingViewProps {
  club: Club;
  currentWeek: number;
  trainingDoneWeek: number | null;
  lastTrainingFocus: TrainingFocus | null;
  teamTrainingFreeDate?: string;
  indivTrainingFreeDate?: string;
  diamonds?: number;
  vipActive?: boolean;
  adCooldownUntil?: number;
  lastNaturalRegenAt?: number;
  healthKits?: number;
  moraleKits?: number;
  onRunTraining: (focus: TrainingFocus, payment?: 'free' | 'ad' | 'diamonds') => void;
  onTrainPlayer?: (playerId: string, payment?: 'free' | 'ad' | 'diamonds') => void;
  onHealPlayer?: (playerId: string, payment: 'diamonds' | 'ad' | 'vip') => void;
  onRenewContract?: (playerId: string) => void;
  onListForTransfer?: (playerId: string, askingPrice: number) => void;
  onTerminateContract?: (playerId: string) => void;
  onOpenTransfer?: () => void;
  onClaimAdRecovery?: () => void;
  onSpendFullEnergy?: () => void;
  onSpendHealAllInjuries?: () => void;
  onUseHealthKit?: () => void;
  onUseMoraleKit?: () => void;
}

const TRAINING_OPTIONS: Array<{
  focus: TrainingFocus;
  shortLabel: string;
  icon: React.FC<{ className?: string }>;
  accent: string;
}> = [
  { focus: 'Kondisyon', shortLabel: 'Dayanıklılık', icon: Activity, accent: 'text-emerald-400' },
  { focus: 'Hücum', shortLabel: 'Hücum', icon: Zap, accent: 'text-rose-400' },
  { focus: 'Savunma', shortLabel: 'Savunma', icon: Shield, accent: 'text-blue-400' },
  { focus: 'Genç Gelişim', shortLabel: 'Genç Gelişim', icon: Sparkles, accent: 'text-amber-400' },
];

export const TrainingView: React.FC<TrainingViewProps> = ({
  club,
  lastTrainingFocus,
  teamTrainingFreeDate,
  indivTrainingFreeDate,
  diamonds = 0,
  vipActive = false,
  adCooldownUntil = 0,
  lastNaturalRegenAt,
  healthKits = 0,
  moraleKits = 0,
  onRunTraining,
  onTrainPlayer,
  onHealPlayer,
  onRenewContract,
  onListForTransfer,
  onTerminateContract,
  onOpenTransfer,
  onClaimAdRecovery,
  onSpendFullEnergy,
  onSpendHealAllInjuries,
  onUseHealthKit,
  onUseMoraleKit,
}) => {
  const [selectedFocus, setSelectedFocus] = useState<TrainingFocus>(lastTrainingFocus ?? 'Kondisyon');
  const [inspectPlayer, setInspectPlayer] = useState<InspectablePlayer | null>(null);
  const todayKey = getTodayDateKey();
  const teamFreeUsed = teamTrainingFreeDate === todayKey;
  const indivFreeUsed = indivTrainingFreeDate === todayKey;

  const eligibleCount = club.players.filter((p) => p.fitness >= 60).length;
  const sortedPlayers = [...club.players].sort(
    (a, b) => b.potential - a.potential || b.rating - a.rating
  );

  const openDetail = (p: Player) => {
    setInspectPlayer({
      id: p.id,
      name: p.name,
      age: p.age,
      nationality: p.nationality,
      position: p.position,
      group: p.group,
      rating: p.rating,
      potential: p.potential,
      wage: p.wage,
      contractYears: p.contractYears,
      marketValue: p.marketValue,
      purchasePrice: p.purchasePrice,
      clubName: club.shortName,
      primaryColor: club.primaryColor,
      secondaryColor: club.secondaryColor,
      isRegen: p.isRegen,
      isLoaned: p.isLoaned,
      fitness: p.fitness,
      morale: p.morale,
      health: p.health,
      form: p.form,
      goals: p.goals,
      assists: p.assists,
      yellowCards: p.yellowCards,
      redCards: p.redCards,
      injuryWeeks: p.injuryWeeks,
      injuryHours: getPlayerInjuryHours(p),
      suspendedMatches: p.suspendedMatches,
      attributes: p.attributes,
      careerStats: p.careerStats,
    });
  };

  return (
    <div className="space-y-3 w-full min-w-0">
      {/* Recovery & Hourly Regen Bar (top of page) */}
      {onClaimAdRecovery && onSpendFullEnergy && onSpendHealAllInjuries && (
        <RecoverySupportBar
          club={club}
          diamonds={diamonds}
          vipActive={vipActive}
          adCooldownUntil={adCooldownUntil}
          lastNaturalRegenAt={lastNaturalRegenAt}
          healthKits={healthKits}
          moraleKits={moraleKits}
          compact
          onClaimAdRecovery={onClaimAdRecovery}
          onSpendFullEnergy={onSpendFullEnergy}
          onSpendHealAllInjuries={onSpendHealAllInjuries}
          onUseHealthKit={onUseHealthKit}
          onUseMoraleKit={onUseMoraleKit}
        />
      )}

      {/* Compact Single-Row Team Training Panel */}
      <div className="bg-[#121A26] border border-[#243247] rounded-xl p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
            <span className="font-display font-bold text-white text-sm">Takım Antrenmanı</span>
            <span className="text-[10px] font-mono-num text-amber-300">
              +%4 Gel · -%10 Kond · -%5 Sağ · -%3 Mor
            </span>
          </div>
          {teamFreeUsed && (
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-200">
              <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              Bugünkü ücretsiz hak kullanıldı{lastTrainingFocus ? ` (${lastTrainingFocus})` : ''}
            </span>
          )}
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center gap-2">
          {/* 4 Compact Focus Tabs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 flex-1 min-w-0">
            {TRAINING_OPTIONS.map(({ focus, shortLabel, icon: Icon, accent }) => {
              const active = selectedFocus === focus;
              return (
                <button
                  key={focus}
                  type="button"
                  onClick={() => setSelectedFocus(focus)}
                  className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg border text-[11px] sm:text-xs font-bold transition-colors cursor-pointer min-w-0 ${
                    active
                      ? 'bg-[#1D2D40] border-emerald-400 text-white'
                      : 'bg-[#0F1722] border-[#243247] text-slate-400 hover:text-slate-200 hover:border-slate-600'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? accent : 'text-slate-500'}`} />
                  <span className="truncate">{shortLabel}</span>
                </button>
              );
            })}
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 shrink-0">
            {!teamFreeUsed ? (
              <button
                type="button"
                disabled={eligibleCount === 0}
                onClick={() => onRunTraining(selectedFocus, 'free')}
                className="w-full lg:w-auto px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-[#0B111A] font-bold text-xs transition-colors cursor-pointer whitespace-nowrap"
              >
                {eligibleCount === 0
                  ? 'Kadro Kond. < %60'
                  : `Ücretsiz ${selectedFocus} Yap (1/1)`}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={eligibleCount === 0}
                  onClick={() => onRunTraining(selectedFocus, 'ad')}
                  className="flex-1 lg:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500 hover:text-[#0B111A] disabled:opacity-45 border border-emerald-500/45 text-emerald-300 text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  <PlayCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>Reklam ({selectedFocus})</span>
                </button>
                <button
                  type="button"
                  disabled={diamonds < 5 || eligibleCount === 0}
                  onClick={() => onRunTraining(selectedFocus, 'diamonds')}
                  className="flex-1 lg:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-45 text-[#0B111A] text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  <Gem className="w-3.5 h-3.5 shrink-0" />
                  <span>5 Elmas</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Slim Single-Line Individual Squad Training List */}
      {onTrainPlayer && (
        <div className="bg-[#121A26] border border-[#243247] rounded-xl overflow-hidden w-full min-w-0">
          <div className="px-3 py-2 bg-[#0E1621] border-b border-[#243247] flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display font-bold text-white text-sm">
              Bireysel Oyuncu Antrenmanı ({sortedPlayers.length})
            </h3>
            <span className="text-[10px] font-mono-num text-slate-400">
              Seans: +%4 Gel · -%10 Kond · -%5 Sağ · -%3 Mor · Min %60 Kond
            </span>
          </div>

          <div className="px-2 sm:px-3 py-1 bg-[#0B111A] border-b border-[#243247]/60 flex items-center gap-1.5 sm:gap-2 text-[9.5px] font-bold uppercase tracking-wider text-slate-500">
            <span className="w-8 sm:w-9 text-center shrink-0">Mev</span>
            <span className="flex-1 min-w-0">Oyuncu</span>
            <span className="hidden sm:inline w-7 text-center shrink-0">Yaş</span>
            <span className="w-10 sm:w-12 text-center shrink-0">Güç/Pot</span>
            <span className="w-[62px] sm:w-[96px] text-center shrink-0">K/S/M</span>
            <span className="hidden md:block w-20 text-center shrink-0">Gelişim</span>
            <span className="w-[68px] sm:w-[104px] text-right shrink-0">İşlem</span>
          </div>

          <div className="divide-y divide-[#243247]/70">
            {sortedPlayers.map((p) => {
              const maxed = p.rating >= p.potential;
              const lowFit = p.fitness < 60;
              const isYouth = p.age <= 22;
              return (
                <div
                  key={p.id}
                  onClick={() => openDetail(p)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openDetail(p);
                    }
                  }}
                  title="Oyuncu detay kartını aç"
                  className="px-2 sm:px-3 py-1.5 hover:bg-[#172233] transition-colors flex items-center gap-1.5 sm:gap-2 text-xs cursor-pointer group"
                >
                  {/* Position */}
                  <span
                    className={`w-8 sm:w-9 text-center py-0.5 rounded font-bold text-[10px] shrink-0 ${POSITION_BADGE_CLASSES[p.group]}`}
                  >
                    {p.position}
                  </span>

                  {/* Name + Youth badge */}
                  <div className="min-w-0 flex-1 flex items-center gap-1">
                    <span className="font-semibold text-white group-hover:text-emerald-300 group-hover:underline underline-offset-2 truncate text-[11px] sm:text-xs">
                      {p.name}
                    </span>
                    {isYouth && (
                      <span className="px-1 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[8.5px] sm:text-[9px] font-bold leading-none shrink-0">
                        Genç
                      </span>
                    )}
                  </div>

                  {/* Age */}
                  <span className="hidden sm:inline font-mono-num text-[11px] text-slate-400 w-7 text-center shrink-0">
                    {p.age}y
                  </span>

                  {/* Rating / Potential */}
                  <span className="font-mono-num text-[10px] sm:text-[11px] w-10 sm:w-12 text-center shrink-0 whitespace-nowrap">
                    <strong className="text-emerald-400">{p.rating}</strong>
                    <span className="text-slate-500">/{p.potential}</span>
                  </span>

                  {/* Kond / Sağ / Mor */}
                  <span className="font-mono-num text-[9px] sm:text-[10px] text-slate-400 w-[62px] sm:w-[96px] text-center shrink-0 whitespace-nowrap">
                    <span className={lowFit ? 'text-rose-400 font-bold' : 'text-emerald-300'}>
                      {p.fitness}
                    </span>
                    <span className="text-slate-600">/</span>
                    <span className="text-sky-300">{p.health ?? 100}</span>
                    <span className="text-slate-600">/</span>
                    <span className="text-amber-300">{p.morale}</span>
                  </span>

                  {/* Dev progress % */}
                  <div className="hidden md:flex items-center gap-1.5 w-20 shrink-0">
                    <div className="flex-1 h-1.5 bg-[#0B111A] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-amber-400 rounded-full"
                        style={{ width: `${Math.min(100, Math.max(0, p.devProgress))}%` }}
                      />
                    </div>
                    <span className="font-mono-num text-[10px] text-slate-300 w-7 text-right">
                      %{p.devProgress}
                    </span>
                  </div>

                  {/* Action button on right */}
                  <div
                    className="shrink-0 w-[68px] sm:w-[104px] flex items-center justify-end gap-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {maxed ? (
                      <span className="text-[9.5px] sm:text-[10px] font-bold text-amber-300 whitespace-nowrap">
                        Maks.
                      </span>
                    ) : !indivFreeUsed ? (
                      <button
                        type="button"
                        disabled={lowFit}
                        onClick={(e) => {
                          e.stopPropagation();
                          onTrainPlayer(p.id, 'free');
                        }}
                        className="px-2 sm:px-2.5 py-1 rounded-md bg-emerald-500/20 hover:bg-emerald-500 hover:text-[#0B111A] disabled:opacity-40 border border-emerald-500/45 text-emerald-300 text-[10px] font-bold transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {lowFit ? '<%60' : 'Çalıştır'}
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={lowFit}
                          onClick={(e) => {
                            e.stopPropagation();
                            onTrainPlayer(p.id, 'ad');
                          }}
                          className="px-1.5 sm:px-2 py-1 rounded-md bg-emerald-500/20 hover:bg-emerald-500 hover:text-[#0B111A] disabled:opacity-40 border border-emerald-500/40 text-emerald-300 text-[9.5px] sm:text-[10px] font-bold cursor-pointer whitespace-nowrap"
                        >
                          Reklam
                        </button>
                        <button
                          type="button"
                          disabled={lowFit || diamonds < 5}
                          onClick={(e) => {
                            e.stopPropagation();
                            onTrainPlayer(p.id, 'diamonds');
                          }}
                          className="px-1.5 sm:px-2 py-1 rounded-md bg-sky-500/20 hover:bg-sky-500 hover:text-[#0B111A] disabled:opacity-40 border border-sky-500/40 text-sky-300 text-[9.5px] sm:text-[10px] font-bold cursor-pointer whitespace-nowrap"
                        >
                          5♦
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Two-tab Player Detail Card (Genel Özellikler & Geçmiş Verileri) */}
      <PlayerDetailPopover
        player={
          inspectPlayer
            ? (() => {
                const live = club.players.find((pl) => pl.id === inspectPlayer.id);
                if (!live) return inspectPlayer;
                return {
                  ...inspectPlayer,
                  rating: live.rating,
                  potential: live.potential,
                  wage: live.wage,
                  contractYears: live.contractYears,
                  marketValue: live.marketValue,
                  fitness: live.fitness,
                  morale: live.morale,
                  health: live.health,
                  injuryWeeks: live.injuryWeeks,
                  injuryHours: getPlayerInjuryHours(live),
                  suspendedMatches: live.suspendedMatches,
                  attributes: live.attributes,
                  careerStats: live.careerStats,
                };
              })()
            : null
        }
        diamonds={diamonds}
        vipActive={vipActive}
        isUserPlayer
        squadCount={club.players.length}
        budget={club.budget}
        onHealPlayer={onHealPlayer}
        onTrainPlayer={
          onTrainPlayer
            ? (playerId) => onTrainPlayer(playerId, indivFreeUsed ? 'ad' : 'free')
            : undefined
        }
        onRenewContract={onRenewContract}
        onListForTransfer={onListForTransfer}
        onTerminateContract={onTerminateContract}
        onOpenTransfer={onOpenTransfer}
        onClose={() => setInspectPlayer(null)}
      />
    </div>
  );
};
