import React, { useEffect, useState } from 'react';
import { Clock, Crown, Gem, HeartPulse, PlayCircle, Zap } from 'lucide-react';
import { Club } from '../types';
import { getPlayerInjuryHours, HOURLY_REGEN_MS } from '../utils/engine';
import { LiveOfferCountdown } from './LiveClock';

interface RecoverySupportBarProps {
  club: Club;
  diamonds: number;
  vipActive: boolean;
  adCooldownUntil?: number;
  lastNaturalRegenAt?: number;
  healthKits?: number;
  moraleKits?: number;
  compact?: boolean;
  onClaimAdRecovery: () => void;
  onSpendFullEnergy: () => void;
  onSpendHealAllInjuries: () => void;
  onUseHealthKit?: () => void;
  onUseMoraleKit?: () => void;
}

export const RecoverySupportBar: React.FC<RecoverySupportBarProps> = ({
  club,
  diamonds,
  vipActive,
  adCooldownUntil = 0,
  lastNaturalRegenAt,
  healthKits = 0,
  moraleKits = 0,
  compact = false,
  onClaimAdRecovery,
  onSpendFullEnergy,
  onSpendHealAllInjuries,
  onUseHealthKit,
  onUseMoraleKit,
}) => {
  const [adPlaying, setAdPlaying] = useState(false);
  const [adLeft, setAdLeft] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => {
      if (!document.hidden) setNowMs(Date.now());
    }, 5000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!adPlaying) return;
    if (adLeft <= 0) {
      setAdPlaying(false);
      onClaimAdRecovery();
      return;
    }
    const timer = window.setTimeout(() => setAdLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [adPlaying, adLeft, onClaimAdRecovery]);

  const injuredPlayers = club.players.filter((p) => (p.injuryWeeks ?? 0) > 0 || getPlayerInjuryHours(p) > 0);
  const injuredCount = injuredPlayers.length;
  const maxInjHours = injuredPlayers.reduce((m, p) => Math.max(m, getPlayerInjuryHours(p)), 0);
  const avgFitness = Math.round(
    club.players.reduce((sum, p) => sum + p.fitness, 0) / Math.max(1, club.players.length)
  );
  const avgMorale = Math.round(
    club.players.reduce((sum, p) => sum + p.morale, 0) / Math.max(1, club.players.length)
  );
  const adReady = vipActive || nowMs >= adCooldownUntil;
  const adWaitSec = Math.max(0, Math.ceil((adCooldownUntil - nowMs) / 1000));
  const nextRegenAt = (lastNaturalRegenAt ?? Date.now()) + HOURLY_REGEN_MS;

  const handleAdClick = () => {
    if (vipActive) {
      onClaimAdRecovery();
      return;
    }
    if (!adReady || adPlaying) return;
    setAdPlaying(true);
    setAdLeft(5);
  };

  return (
    <div
      className={`bg-[#121A26] border border-[#243247] rounded-xl ${
        compact ? 'px-3 py-2.5' : 'p-4'
      } flex flex-col gap-2.5`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-300">
          <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
            <Clock className="w-3.5 h-3.5 text-emerald-400" />
            Saatlik Yenilenme: <LiveOfferCountdown targetMs={nextRegenAt} zeroLabel="Hazır" className="font-mono-num text-white" />
          </span>
          <span className="text-slate-400">
            (+%2 Kond. · +%1 Moral · -1 sa Sakatlık)
          </span>
          {vipActive && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 font-bold text-[10px]">
              <Crown className="w-3 h-3" />
              VIP +%20 Hız
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 font-mono-num text-[11px]">
          <span className={avgFitness < 70 ? 'text-rose-400 font-bold' : 'text-emerald-300'}>
            Ort. Kond: %{avgFitness}
          </span>
          <span className="text-slate-600">·</span>
          <span className={avgMorale < 65 ? 'text-amber-300 font-bold' : 'text-sky-300'}>
            Moral: %{avgMorale}
          </span>
          {injuredCount > 0 && (
            <>
              <span className="text-slate-600">·</span>
              <span className="text-rose-300 font-bold">
                {injuredCount} Sakat ({maxInjHours} sa)
              </span>
            </>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleAdClick}
          disabled={!vipActive && (!adReady || adPlaying)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500 hover:text-[#0B111A] disabled:opacity-45 border border-emerald-500/45 text-emerald-300 text-xs font-bold transition-colors cursor-pointer"
        >
          {vipActive ? <Crown className="w-3.5 h-3.5" /> : <PlayCircle className="w-3.5 h-3.5" />}
          {adPlaying
            ? `Reklam İzleniyor (${adLeft}s)`
            : vipActive
              ? 'VIP Ücretsiz · +%15 Kond. & Moral'
              : adReady
                ? 'Reklam İzle · +%15 Kond. & Moral'
                : `Reklam Bekleniyor (${adWaitSec}s)`}
        </button>

        <button
          type="button"
          onClick={onSpendFullEnergy}
          disabled={diamonds < 15}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500 hover:text-[#0B111A] disabled:opacity-45 border border-sky-500/45 text-sky-200 text-xs font-bold transition-colors cursor-pointer"
        >
          <Zap className="w-3.5 h-3.5" />
          Tam Enerji
          <span className="inline-flex items-center gap-0.5 font-mono-num text-[10px] opacity-90">
            (<Gem className="w-2.5 h-2.5" />15)
          </span>
        </button>

        <button
          type="button"
          onClick={onSpendHealAllInjuries}
          disabled={diamonds < 20 || injuredCount === 0}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500 hover:text-white disabled:opacity-45 border border-rose-500/45 text-rose-200 text-xs font-bold transition-colors cursor-pointer"
        >
          <HeartPulse className="w-3.5 h-3.5" />
          {injuredCount > 0 ? `Sakatları İyileştir (${injuredCount})` : 'Sakat Yok'}
          <span className="inline-flex items-center gap-0.5 font-mono-num text-[10px] opacity-90">
            (<Gem className="w-2.5 h-2.5" />20)
          </span>
        </button>

        {onUseHealthKit && (
          <button
            type="button"
            onClick={onUseHealthKit}
            disabled={healthKits <= 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#182232] hover:bg-emerald-500 hover:text-[#0B111A] disabled:opacity-40 border border-emerald-500/40 text-emerald-300 text-xs font-bold transition-colors cursor-pointer"
          >
            <HeartPulse className="w-3.5 h-3.5" />
            Sağlık Kiti ({healthKits})
          </button>
        )}

        {onUseMoraleKit && (
          <button
            type="button"
            onClick={onUseMoraleKit}
            disabled={moraleKits <= 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#182232] hover:bg-amber-400 hover:text-[#0B111A] disabled:opacity-40 border border-amber-500/40 text-amber-300 text-xs font-bold transition-colors cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5" />
            Moral Kiti ({moraleKits})
          </button>
        )}
      </div>
    </div>
  );
};
