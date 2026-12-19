import React, { useEffect, useMemo, useState } from 'react';
import {
  Crown,
  FlaskConical,
  Gem,
  Play,
  ShieldCheck,
  Swords,
  Tv,
  X,
  Zap,
} from 'lucide-react';
import { Club, FriendlyMatchReport } from '../types';
import { createClubFromSeed, CLUB_SEEDS, TACTIC_PRESET_MAP } from '../data/clubs';
import { getClubRating, simulateFriendlyMatch } from '../utils/engine';
import { ClubCrest } from './ClubCrest';

const FRIENDLY_DIAMOND_COST = 5;
const AD_DURATION_SECONDS = 5;

interface FriendlyMatchPanelProps {
  userClub: Club;
  leagueClubs: Club[];
  diamonds: number;
  vipActive: boolean;
  lastReport: FriendlyMatchReport | null;
  onSpendDiamondsForFriendly: () => boolean;
  onReportGenerated: (report: FriendlyMatchReport) => void;
  onStartLiveFriendly: (opponent: Club) => void;
}

// Lightweight fictional invite teams for friendly tactic testing
const INVITE_CLUB_SEEDS = [
  { id: 'inv_akdeniz', name: 'Akdeniz Yıldızı SK', shortName: 'Akdeniz Yıldızı', shortCode: 'AKD', city: 'Antalya', primaryColor: '#0284C7', secondaryColor: '#FFFFFF', accentColor: '#F59E0B', reputation: 80, budget: 8_000_000, stadiumName: 'Akdeniz Arena' },
  { id: 'inv_ege', name: 'Ege Fırtınası FK', shortName: 'Ege Fırtınası', shortCode: 'EGE', city: 'İzmir', primaryColor: '#059669', secondaryColor: '#FFFFFF', accentColor: '#FDE047', reputation: 72, budget: 5_000_000, stadiumName: 'Körfez Stadyumu' },
  { id: 'inv_balkan', name: 'Balkan Kartalı FC', shortName: 'Balkan Kartalı', shortCode: 'BLK', city: 'Sofya', primaryColor: '#DC2626', secondaryColor: '#FFFFFF', accentColor: '#111827', reputation: 85, budget: 12_000_000, stadiumName: 'Balkan Park' },
];

export const FriendlyMatchPanel: React.FC<FriendlyMatchPanelProps> = ({
  userClub,
  leagueClubs,
  diamonds,
  vipActive,
  lastReport,
  onSpendDiamondsForFriendly,
  onReportGenerated,
  onStartLiveFriendly,
}) => {
  const [selectedOpponentId, setSelectedOpponentId] = useState<string>(() => {
    const firstRival = leagueClubs.find((c) => c.id !== userClub.id);
    return firstRival?.id ?? 'inv_ege';
  });

  // Confirmation modal state: match never starts immediately before choosing entry method
  const [pendingAction, setPendingAction] = useState<'quick' | 'live' | null>(null);
  const [adSecondsLeft, setAdSecondsLeft] = useState<number | null>(null);

  const inviteClubs = useMemo<Club[]>(() => {
    const baseSeed = CLUB_SEEDS[0];
    const usedNames = new Set<string>();
    return INVITE_CLUB_SEEDS.map((inv, idx) =>
      createClubFromSeed(
        {
          ...baseSeed,
          id: inv.id,
          name: inv.name,
          shortName: inv.shortName,
          shortCode: inv.shortCode,
          city: inv.city,
          primaryColor: inv.primaryColor,
          secondaryColor: inv.secondaryColor,
          accentColor: inv.accentColor,
          reputation: inv.reputation,
          budget: inv.budget,
          stadiumName: inv.stadiumName,
        },
        idx + 20,
        usedNames
      )
    );
  }, []);

  const rivals = useMemo(
    () => leagueClubs.filter((c) => c.id !== userClub.id),
    [leagueClubs, userClub.id]
  );

  const selectedOpponent = useMemo(() => {
    return (
      rivals.find((c) => c.id === selectedOpponentId) ??
      inviteClubs.find((c) => c.id === selectedOpponentId) ??
      rivals[0] ??
      inviteClubs[0]
    );
  }, [rivals, inviteClubs, selectedOpponentId]);

  const activeTactic = TACTIC_PRESET_MAP[userClub.tacticPreset] ?? TACTIC_PRESET_MAP.dengeli;

  const launchFriendly = (action: 'quick' | 'live') => {
    if (!selectedOpponent) return;
    setPendingAction(null);
    setAdSecondsLeft(null);
    if (action === 'quick') {
      const report = simulateFriendlyMatch(userClub, selectedOpponent, userClub.tacticPreset);
      onReportGenerated(report);
    } else {
      onStartLiveFriendly(selectedOpponent);
    }
  };

  // Rewarded ad countdown ticker
  useEffect(() => {
    if (adSecondsLeft === null) return;
    if (adSecondsLeft <= 0) {
      if (pendingAction) {
        launchFriendly(pendingAction);
      }
      return;
    }
    const timer = window.setTimeout(() => {
      setAdSecondsLeft((s) => (s === null ? null : s - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adSecondsLeft, pendingAction]);

  const handleConfirmDiamonds = () => {
    if (!pendingAction) return;
    if (!onSpendDiamondsForFriendly()) return;
    launchFriendly(pendingAction);
  };

  const handleConfirmVipFree = () => {
    if (!pendingAction) return;
    launchFriendly(pendingAction);
  };

  const handleStartAdWatch = () => {
    setAdSecondsLeft(AD_DURATION_SECONDS);
  };

  const closeModal = () => {
    if (adSecondsLeft !== null) return; // keep ad running until complete
    setPendingAction(null);
  };

  return (
    <div className="bg-[#121A26] border border-[#243247] rounded-xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-sky-500/15 border border-sky-500/40 flex items-center justify-center shrink-0">
            <FlaskConical className="w-4 h-4 text-sky-400" />
          </div>
          <div className="min-w-0">
            <h3 className="font-display font-bold text-white text-sm sm:text-base flex items-center gap-2">
              Hazırlık Maçı
            </h3>
            <p className="text-[11px] text-slate-400">
              Puan ve kondisyon etkilemez ·{' '}
              <strong className="text-emerald-300">{activeTactic.name} ({userClub.formation})</strong>
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-[10px] font-semibold text-emerald-300">
          <ShieldCheck className="w-3 h-3" />
          {vipActive ? 'VIP Ücretsiz' : 'Sıfır Risk'}
        </span>
      </div>

      {/* Opponent Picker + Buttons */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <div className="flex-1 min-w-0">
          <select
            value={selectedOpponent?.id ?? ''}
            onChange={(e) => setSelectedOpponentId(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-[#0B111A] border border-[#243247] text-xs sm:text-sm text-white cursor-pointer"
          >
            <optgroup label="Anadolu Ligi Rakipleri">
              {rivals.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.shortName} (Güç {getClubRating(c)})
                </option>
              ))}
            </optgroup>
            <optgroup label="Davet Takımları (Yurt Dışı / Özel)">
              {inviteClubs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.shortName} (Güç {getClubRating(c)})
                </option>
              ))}
            </optgroup>
          </select>
        </div>

        <button
          onClick={() => selectedOpponent && setPendingAction('quick')}
          disabled={!selectedOpponent}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-[#0B111A] font-bold text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
        >
          <Zap className="w-4 h-4" />
          Hızlı Maç
        </button>

        <button
          onClick={() => selectedOpponent && setPendingAction('live')}
          disabled={!selectedOpponent}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#182232] hover:bg-[#243247] border border-sky-500/40 text-sky-300 font-semibold text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          Hazırlık Maçı Yap (Canlı)
        </button>
      </div>

      {/* Selected opponent mini preview */}
      {selectedOpponent && (
        <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-[#0E1520] border border-[#243247] text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <ClubCrest club={userClub} size={22} />
            <span className="font-semibold text-white truncate">{userClub.shortName}</span>
            <span className="font-mono-num text-[10px] text-emerald-400">({getClubRating(userClub)})</span>
          </div>
          <Swords className="w-4 h-4 text-slate-500 shrink-0" />
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-mono-num text-[10px] text-sky-400">({getClubRating(selectedOpponent)})</span>
            <span className="font-semibold text-white truncate">{selectedOpponent.shortName}</span>
            <ClubCrest club={selectedOpponent} size={22} />
          </div>
        </div>
      )}

      {/* Latest Friendly Report */}
      {lastReport && (
        <div className="bg-[#0E1520] border border-sky-500/35 rounded-xl p-3 space-y-2.5">
          <div className="flex items-center justify-between text-[10px] uppercase tracking-wider font-bold text-sky-300">
            <span>Son Hazırlık Maçı</span>
            <span className="text-slate-400 font-mono-num">Özel Maç</span>
          </div>

          <div className="flex items-center justify-center gap-4 py-1">
            <span className="text-sm font-bold text-white text-right flex-1 truncate">{lastReport.homeName}</span>
            <span className="font-mono-num text-2xl font-extrabold text-white bg-[#182232] border border-[#243247] px-3 py-0.5 rounded-lg">
              {lastReport.homeGoals} - {lastReport.awayGoals}
            </span>
            <span className="text-sm font-bold text-white text-left flex-1 truncate">{lastReport.awayName}</span>
          </div>

          {/* Slim Possession & Shots Stats */}
          <div className="space-y-1 text-[11px] font-mono-num">
            <div className="flex justify-between text-slate-300">
              <span>%{lastReport.homePoss} Topa Sahip · {lastReport.homeShots} Şut</span>
              <span>{lastReport.awayShots} Şut · %{lastReport.awayPoss} Topa Sahip</span>
            </div>
            <div className="h-1.5 w-full rounded-full overflow-hidden flex bg-[#182232]">
              <div style={{ width: `${lastReport.homePoss}%`, backgroundColor: lastReport.homeColor }} />
              <div style={{ width: `${lastReport.awayPoss}%`, backgroundColor: lastReport.awayColor }} />
            </div>
          </div>

          {lastReport.events.length > 0 && (
            <div className="max-h-32 overflow-y-auto space-y-1 pt-1 border-t border-[#243247]">
              {lastReport.events.map((ev, idx) => (
                <div key={idx} className="flex items-start gap-2 text-[11px] text-slate-300">
                  <span className="font-mono-num text-slate-500 w-7 shrink-0">{ev.minute}'</span>
                  <span className={ev.kind === 'goal' ? 'text-emerald-300 font-semibold' : ''}>{ev.text}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Confirmation Modal: 5 Diamonds OR Watch Short Ad (VIP Free No-Ad) */}
      {pendingAction && selectedOpponent && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={closeModal}
        >
          <div
            className="w-full max-w-md bg-[#121A26] border border-[#243247] rounded-2xl p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/40 flex items-center justify-center shrink-0">
                  <FlaskConical className="w-5 h-5 text-sky-400" />
                </div>
                <div className="min-w-0">
                  <h4 className="font-display font-bold text-white text-base leading-tight">
                    Hazırlık Maçı Onayı
                  </h4>
                  <p className="text-xs text-slate-400 truncate">
                    {userClub.shortName} vs {selectedOpponent.shortName} ·{' '}
                    {pendingAction === 'live' ? 'Canlı İzleme' : 'Hızlı Maç'}
                  </p>
                </div>
              </div>
              {adSecondsLeft === null && (
                <button
                  onClick={closeModal}
                  aria-label="Kapat"
                  className="p-1.5 rounded-lg bg-[#182232] hover:bg-[#243247] text-slate-300 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="px-3 py-2.5 rounded-xl bg-[#0E1520] border border-[#243247] text-[11px] text-slate-300 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                Gelir: <strong className="text-white">₺0</strong> · Oyuncuların kondisyonu, morali, kart ve sakatlık durumu hiç etkilenmez.
              </span>
            </div>

            {adSecondsLeft !== null ? (
              <div className="bg-[#0B111A] border border-amber-500/40 rounded-xl p-4 text-center space-y-3">
                <Tv className="w-7 h-7 text-amber-400 mx-auto animate-pulse" />
                <div className="text-sm font-bold text-white">
                  Kısa Reklam Oynatılıyor ({adSecondsLeft} sn)
                </div>
                <div className="h-2 w-full rounded-full bg-[#182232] overflow-hidden">
                  <div
                    className="h-full bg-amber-400 transition-all duration-1000 linear"
                    style={{
                      width: `${Math.min(100, ((AD_DURATION_SECONDS - adSecondsLeft) / AD_DURATION_SECONDS) * 100)}%`,
                    }}
                  />
                </div>
                <p className="text-[11px] text-slate-400">
                  Süre tamamlandığında hazırlık maçı ücretsiz olarak başlayacak.
                </p>
              </div>
            ) : vipActive ? (
              <div className="space-y-2.5">
                <button
                  onClick={handleConfirmVipFree}
                  className="w-full py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0B111A] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer shadow-lg"
                >
                  <Crown className="w-4 h-4" />
                  VIP Ücretsiz Giriş (Reklamsız)
                </button>
                <p className="text-center text-[11px] text-amber-300/90">
                  VIP aboneliğiniz sayesinde Elmas harcamadan ve reklam izlemeden hemen oynayabilirsiniz.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                <button
                  onClick={handleConfirmDiamonds}
                  disabled={diamonds < FRIENDLY_DIAMOND_COST}
                  className="w-full py-3 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-45 disabled:cursor-not-allowed text-[#0B111A] font-bold text-sm flex items-center justify-between gap-2 cursor-pointer transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <Gem className="w-4 h-4" />
                    5 Elmas Harcayarak Oyna
                  </span>
                  <span className="font-mono-num text-xs bg-[#0B111A]/15 px-2 py-0.5 rounded">
                    Mevcut: {diamonds}
                  </span>
                </button>

                <button
                  onClick={handleStartAdWatch}
                  className="w-full py-3 px-4 rounded-xl bg-[#182232] hover:bg-[#243247] border border-amber-500/45 text-amber-300 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Tv className="w-4 h-4" />
                  Kısa Reklam İzle ve Ücretsiz Oyna
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
