import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Crown,
  Gem,
  HeartPulse,
  PlayCircle,
  Sparkles,
  Store,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { Club } from '../types';
import { formatTRY } from '../utils/engine';

interface ShopModalProps {
  open: boolean;
  vipActive: boolean;
  diamonds: number;
  adCooldownUntil: number;
  userClub: Club;
  onClose: () => void;
  onToggleVip: () => void;
  onBuyDiamonds: (amount: number, priceLabel: string) => void;
  onSpendCashInjection: () => void;
  onSpendFullEnergy?: () => void;
  onSpendHealInjuries: () => void;
  onSpendYouthScout: () => void;
  onClaimAdReward: (kind: 'cash' | 'fitness') => void;
}

export const ShopModal: React.FC<ShopModalProps> = ({
  open,
  vipActive,
  diamonds,
  adCooldownUntil,
  userClub,
  onClose,
  onToggleVip,
  onBuyDiamonds,
  onSpendCashInjection,
  onSpendFullEnergy,
  onSpendHealInjuries,
  onSpendYouthScout,
  onClaimAdReward,
}) => {
  const [adPlaying, setAdPlaying] = useState<'cash' | 'fitness' | null>(null);
  const [adSecondsLeft, setAdSecondsLeft] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!open) return;
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [open]);

  useEffect(() => {
    if (!adPlaying) return;
    if (adSecondsLeft <= 0) {
      const rewardKind = adPlaying;
      setAdPlaying(null);
      onClaimAdReward(rewardKind);
      return;
    }
    const timer = window.setTimeout(() => setAdSecondsLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [adPlaying, adSecondsLeft, onClaimAdReward]);

  if (!open) return null;

  const injuredCount = userClub.players.filter((p) => (p.injuryWeeks ?? 0) > 0).length;
  const adReady = nowMs >= adCooldownUntil;
  const adWaitSec = Math.max(0, Math.ceil((adCooldownUntil - nowMs) / 1000));

  const startAd = (kind: 'cash' | 'fitness') => {
    if (!adReady || adPlaying) return;
    setAdPlaying(kind);
    setAdSecondsLeft(5);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-[#121A26] border border-[#243247] rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-4 sm:p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#243247]">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-400">
              <Store className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg sm:text-xl font-extrabold text-white">
                Menajerlik Kulübü Mağazası
              </h2>
              <p className="text-xs text-slate-400">
                Dengeli ve rekabetçi destekler — sınırsız para hilesi içermez.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="px-3 py-1.5 rounded-lg bg-[#182232] border border-[#243247] flex items-center gap-1.5 font-mono-num text-xs font-bold text-sky-300">
              <Gem className="w-3.5 h-3.5 text-sky-400" />
              {diamonds}
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-[#182232] text-slate-400 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 1. Monthly VIP Manager Subscription */}
        <div className="mt-5 rounded-xl border border-amber-500/50 bg-gradient-to-br from-amber-500/12 via-[#182232] to-[#121A26] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2 min-w-0">
            <div className="flex items-center gap-2">
              <Crown className="w-5 h-5 text-amber-400 shrink-0" />
              <h3 className="font-display font-bold text-white text-base sm:text-lg">
                Aylık VIP Menajer Aboneliği
              </h3>
              {vipActive && (
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                  AKTİF
                </span>
              )}
            </div>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-slate-200">
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                Aktivasyon anında +100 Elmas hediye
              </li>
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                Reklamsız kesintisiz deneyim (Tüm reklam adımları ücretsiz)
              </li>
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                Her hafta 1 ÜCRETSİZ Elit VIP Scout (Garanti 80+ Potansiyel)
              </li>
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                Maksimum kadro limiti 26&apos;dan 30&apos;a çıkar
              </li>
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                Saatlik doğal yenilenme hızında +%20 bonus (Kondisyon, Moral & Sakatlık)
              </li>
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                Antrenman & gelişim +%20 · +₺120.000/hf sponsor
              </li>
            </ul>
          </div>

          <button
            onClick={onToggleVip}
            className={`shrink-0 px-5 py-3 rounded-xl font-bold text-sm transition-colors cursor-pointer ${
              vipActive
                ? 'bg-[#121A26] border border-emerald-500/50 text-emerald-300 hover:bg-[#182232]'
                : 'bg-amber-500 hover:bg-amber-400 text-[#0B111A]'
            }`}
          >
            {vipActive ? 'VIP Üyelik Aktif' : 'VIP Başlat · ₺89,99/ay'}
          </button>
        </div>

        {/* 2. Diamond Packages (Club Fund) */}
        <div className="mt-5">
          <h3 className="font-display font-bold text-white text-sm mb-2.5 flex items-center gap-2">
            <Gem className="w-4 h-4 text-sky-400" />
            Kulüp Fonu & Elmas Paketleri
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {[
              { amount: 50, title: 'Başlangıç Paketi', price: '₺29,99', note: 'Acil ihtiyaçlar için' },
              { amount: 150, title: 'Kulüp Paketi', price: '₺79,99', note: 'En dengeli seçim' },
              { amount: 350, title: 'Başkan Paketi', price: '₺169,99', note: 'Tam sezon destek' },
            ].map((pkg) => (
              <div
                key={pkg.amount}
                className="bg-[#182232] border border-[#243247] rounded-xl p-3.5 flex flex-col justify-between gap-2.5"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">{pkg.title}</span>
                    <span className="font-mono-num text-sm font-extrabold text-sky-300 flex items-center gap-1">
                      <Gem className="w-3.5 h-3.5 text-sky-400" />
                      {pkg.amount}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">{pkg.note}</p>
                </div>
                <button
                  onClick={() => onBuyDiamonds(pkg.amount, pkg.price)}
                  className="w-full py-2 rounded-lg bg-sky-500/20 hover:bg-sky-500 text-sky-200 hover:text-[#0B111A] border border-sky-500/40 font-bold text-xs transition-colors cursor-pointer"
                >
                  Al ({pkg.price})
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* 3. Spend Diamonds */}
        <div className="mt-5">
          <h3 className="font-display font-bold text-white text-sm mb-2.5">
            Elmas Kullan (Anında Kulüp Desteği)
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {onSpendFullEnergy && (
              <button
                onClick={onSpendFullEnergy}
                disabled={diamonds < 15}
                className="text-left bg-[#182232] hover:bg-[#1F2C40] disabled:opacity-45 border border-[#243247] rounded-xl p-3.5 flex flex-col justify-between gap-2 cursor-pointer"
              >
                <div className="flex items-center gap-2 text-sky-300 text-xs font-bold">
                  <Zap className="w-4 h-4 text-sky-400" />
                  Tam Enerji (Tüm Kadro)
                </div>
                <p className="text-[11px] text-slate-300">Tüm kadroyu %100 kondisyona çıkarır ve +10 moral verir.</p>
                <span className="font-mono-num text-xs font-bold text-sky-300 flex items-center gap-1">
                  <Gem className="w-3 h-3" /> 15 Elmas
                </span>
              </button>
            )}
            <button
              onClick={onSpendCashInjection}
              disabled={diamonds < 25}
              className="text-left bg-[#182232] hover:bg-[#1F2C40] disabled:opacity-45 border border-[#243247] rounded-xl p-3.5 flex flex-col justify-between gap-2 cursor-pointer"
            >
              <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold">
                <Wallet className="w-4 h-4" />
                Acil Nakit Desteği
              </div>
              <p className="text-[11px] text-slate-300">Kasaya dengeli +{formatTRY(1_500_000)} ekler.</p>
              <span className="font-mono-num text-xs font-bold text-sky-300 flex items-center gap-1">
                <Gem className="w-3 h-3" /> 25 Elmas
              </span>
            </button>

            <button
              onClick={onSpendHealInjuries}
              disabled={diamonds < 20 || injuredCount === 0}
              className="text-left bg-[#182232] hover:bg-[#1F2C40] disabled:opacity-45 border border-[#243247] rounded-xl p-3.5 flex flex-col justify-between gap-2 cursor-pointer"
            >
              <div className="flex items-center gap-2 text-rose-400 text-xs font-bold">
                <HeartPulse className="w-4 h-4" />
                Hızlı Sakatlık Tedavisi
              </div>
              <p className="text-[11px] text-slate-300">
                {injuredCount > 0
                  ? `${injuredCount} sakat oyuncuyu hemen iyileştirir.`
                  : 'Şu an sakat oyuncu yok.'}
              </p>
              <span className="font-mono-num text-xs font-bold text-sky-300 flex items-center gap-1">
                <Gem className="w-3 h-3" /> 20 Elmas
              </span>
            </button>

            <button
              onClick={onSpendYouthScout}
              disabled={diamonds < 30}
              className="text-left bg-[#182232] hover:bg-[#1F2C40] disabled:opacity-45 border border-[#243247] rounded-xl p-3.5 flex flex-col justify-between gap-2 cursor-pointer"
            >
              <div className="flex items-center gap-2 text-amber-400 text-xs font-bold">
                <Sparkles className="w-4 h-4" />
                Özel Genç Taraması
              </div>
              <p className="text-[11px] text-slate-300">
                17 yaşında yüksek potansiyelli bir yeteneği kadroya kazandırır.
              </p>
              <span className="font-mono-num text-xs font-bold text-sky-300 flex items-center gap-1">
                <Gem className="w-3 h-3" /> 30 Elmas
              </span>
            </button>
          </div>
        </div>

        {/* 4. Free Players Rewarded Ad */}
        <div className="mt-5 pt-4 border-t border-[#243247]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display font-bold text-white text-sm flex items-center gap-2">
                <PlayCircle className="w-4 h-4 text-emerald-400" />
                Ücretsiz Oyuncular İçin Kısa Destek
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {adPlaying
                  ? `Kısa reklam gösteriliyor... ${adSecondsLeft} sn kaldı`
                  : adReady
                    ? 'Kısa bir reklam izleyerek küçük nakit veya takım kondisyon desteği kazanın.'
                    : `Sonraki ücretsiz destek için ${adWaitSec} saniye bekleyin.`}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => startAd('cash')}
                disabled={!adReady || Boolean(adPlaying)}
                className="px-3.5 py-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500 text-emerald-300 hover:text-[#0B111A] disabled:opacity-45 border border-emerald-500/40 text-xs font-bold transition-colors cursor-pointer"
              >
                {adPlaying === 'cash' ? `İzleniyor (${adSecondsLeft}s)` : 'Reklam İzle · +₺250.000'}
              </button>
              <button
                onClick={() => startAd('fitness')}
                disabled={!adReady || Boolean(adPlaying)}
                className="px-3.5 py-2 rounded-lg bg-blue-500/20 hover:bg-blue-500 text-blue-300 hover:text-[#0B111A] disabled:opacity-45 border border-blue-500/40 text-xs font-bold transition-colors cursor-pointer"
              >
                {adPlaying === 'fitness' ? `İzleniyor (${adSecondsLeft}s)` : 'Reklam İzle · +%15 Kond. & Moral'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
