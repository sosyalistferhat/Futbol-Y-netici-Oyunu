import React from 'react';
import {
  AlertTriangle,
  Briefcase,
  Calendar,
  Clock,
  Crown,
  EyeOff,
  Flame,
  Handshake,
  Play,
  ShieldAlert,
  TrendingUp,
  Trophy,
  Wallet,
} from 'lucide-react';
import {
  BoardWarning,
  Club,
  Fixture,
  IncomingTransferOffer,
  ManagerJobOffer,
  NavSection,
  NewsItem,
  Standing,
} from '../types';
import {
  calculateTicketIncome,
  calculateWeeklyFinance,
  formatTRY,
  getClubRating,
  sortStandings,
} from '../utils/engine';
import { ClubCrest } from './ClubCrest';

interface DashboardViewProps {
  clubs: Club[];
  userClub: Club;
  fixtures: Fixture[];
  standings: Standing[];
  currentWeek: number;
  season: number;
  trophies: number;
  news: NewsItem[];
  boardConfidence: number;
  boardWarning: BoardWarning | null;
  recentResults: Array<'W' | 'D' | 'L'>;
  pendingManagerOffer: ManagerJobOffer | null;
  incomingOffers: IncomingTransferOffer[];
  vipActive?: boolean;
  isCareerMode?: boolean;
  diamonds?: number;
  winBonusActive?: boolean;
  secretCampActive?: boolean;
  onNavigate: (section: NavSection) => void;
  onOpenSeasonEnd: () => void;
  onOpenShop?: () => void;
  onAcceptManagerOffer: () => void;
  onRejectManagerOffer: () => void;
  onAcceptIncomingOffer: (offerId: string) => void;
  onNegotiateIncomingOffer: (offerId: string, requestedFee?: number) => void;
  onRejectIncomingOffer: (offerId: string) => void;
  onOpenIncomingOffers?: () => void;
  onToggleWinBonus?: () => void;
  onActivateSecretCamp?: (payment: 'diamonds' | 'ad') => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  clubs,
  userClub,
  fixtures,
  standings,
  currentWeek,
  season,
  trophies,
  news,
  boardConfidence,
  boardWarning,
  recentResults,
  pendingManagerOffer,
  incomingOffers,
  vipActive = false,
  isCareerMode = false,
  diamonds = 0,
  winBonusActive = false,
  secretCampActive = false,
  onNavigate,
  onOpenSeasonEnd,
  onOpenShop,
  onAcceptManagerOffer,
  onRejectManagerOffer,
  onAcceptIncomingOffer,
  onNegotiateIncomingOffer,
  onRejectIncomingOffer,
  onOpenIncomingOffers,
  onToggleWinBonus,
  onActivateSecretCamp,
}) => {
  const sorted = sortStandings(standings);
  const rank = sorted.findIndex((s) => s.clubId === userClub.id) + 1;
  const userStanding = sorted.find((s) => s.clubId === userClub.id);
  const clubRating = getClubRating(userClub);

  const totalWeeks = Math.max(14, (clubs.length - 1) * 2);
  const seasonFinished = currentWeek > totalWeeks;
  const nextFixture = !seasonFinished
    ? fixtures.find(
        (f) =>
          f.week === currentWeek &&
          !f.played &&
          (f.homeClubId === userClub.id || f.awayClubId === userClub.id)
      )
    : undefined;

  const homeClub = nextFixture ? clubs.find((c) => c.id === nextFixture.homeClubId) : undefined;
  const awayClub = nextFixture ? clubs.find((c) => c.id === nextFixture.awayClubId) : undefined;
  const isHomeNext = nextFixture?.homeClubId === userClub.id;
  const ticketPreview = homeClub && awayClub ? calculateTicketIncome(homeClub, awayClub) : null;
  const upcomingFinance = calculateWeeklyFinance(
    userClub,
    Boolean(isHomeNext),
    isHomeNext && ticketPreview ? ticketPreview.income : 0,
    Math.min(totalWeeks, currentWeek),
    vipActive
  );
  const financeReport = userClub.lastWeekFinance ?? upcomingFinance;
  const opponentClub = nextFixture ? (isHomeNext ? awayClub : homeClub) : undefined;
  const offerClub = pendingManagerOffer
    ? clubs.find((c) => c.id === pendingManagerOffer.clubId)
    : undefined;
  const confidenceBarColor =
    boardConfidence >= 70
      ? 'bg-emerald-500'
      : boardConfidence >= 40
        ? 'bg-amber-500'
        : 'bg-rose-500';
  const confidenceTextColor =
    boardConfidence >= 70
      ? 'text-emerald-400'
      : boardConfidence >= 40
        ? 'text-amber-400'
        : 'text-rose-400';

  return (
    <div className="space-y-6">
      {/* Board "Son Şans Uyarısı" Banner */}
      {boardWarning?.active && (
        <div className="bg-rose-500/15 border border-rose-500/60 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-display font-bold text-rose-200 text-sm">
                Son Şans Uyarısı · {boardWarning.weeksLeft} Hafta Kaldı
              </div>
              <p className="text-xs text-rose-100/90 mt-0.5 leading-relaxed">
                {boardWarning.message}
              </p>
            </div>
          </div>
          <div className="px-3 py-1.5 rounded-lg bg-rose-500/25 border border-rose-500/50 font-mono-num text-xs font-bold text-rose-200 whitespace-nowrap">
            Güven: {boardConfidence}/100
          </div>
        </div>
      )}

      {/* Managerial Job Offer Card (for successful managers) */}
      {pendingManagerOffer && (
        <div className="bg-gradient-to-r from-amber-500/15 via-[#182232] to-emerald-500/10 border border-amber-500/50 rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0 flex-1">
            {offerClub ? (
              <ClubCrest club={offerClub} size={46} className="shrink-0" />
            ) : (
              <div className="p-2.5 rounded-xl bg-amber-500/20 text-amber-400 shrink-0">
                <Briefcase className="w-6 h-6" />
              </div>
            )}
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-amber-400 uppercase tracking-wider">
                Yeni Teknik Direktörlük Teklifi
              </div>
              <div className="font-display font-bold text-white text-base sm:text-lg">
                {pendingManagerOffer.clubName}
              </div>
              <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                {pendingManagerOffer.message}
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-[11px] font-mono-num text-slate-300">
                <span>
                  Bütçe: <strong className="text-emerald-400">{formatTRY(pendingManagerOffer.budget)}</strong>
                </span>
                <span>
                  Hedef: <strong className="text-amber-300">{pendingManagerOffer.targetText}</strong>
                </span>
                <span>{pendingManagerOffer.stadiumName}</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={onAcceptManagerOffer}
              className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0B111A] font-semibold text-xs transition-colors cursor-pointer"
            >
              Teklifi Kabul Et
            </button>
            <button
              onClick={onRejectManagerOffer}
              className="px-4 py-2 rounded-lg bg-[#121A26] hover:bg-[#243247] border border-[#243247] text-slate-200 font-semibold text-xs transition-colors cursor-pointer"
            >
              Reddet
            </button>
          </div>
        </div>
      )}

      {/* Top KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#121A26] border border-[#243247] rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
            <span>Kulüp Bütçesi</span>
            <Wallet className="w-4 h-4 text-emerald-400" />
          </div>
          <div
            className={`font-mono-num text-2xl font-bold ${
              userClub.budget < 0 ? 'text-rose-400' : 'text-white'
            }`}
          >
            {formatTRY(userClub.budget)}
          </div>
          <div className="text-xs text-slate-400 mt-1">
            {userClub.budget < 0 ? 'Bütçe ekside! Mali önlem alın' : 'Haftalık maaş gideri kontrol altında'}
          </div>
        </div>

        <div className="bg-[#121A26] border border-[#243247] rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
            <span>Lig Sıralaması</span>
            <Trophy className="w-4 h-4 text-amber-400" />
          </div>
          <div className="font-mono-num text-2xl font-bold text-white">
            {rank}. <span className="text-sm font-normal text-slate-400">/ {clubs.length} Takım</span>
          </div>
          <div className="text-xs text-slate-400 mt-1 font-mono-num">
            {userStanding?.points ?? 0} Puan · {userStanding?.won ?? 0}G {userStanding?.drawn ?? 0}B {userStanding?.lost ?? 0}M
          </div>
        </div>

        <div className="bg-[#121A26] border border-[#243247] rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
            <span>Yönetim Güveni</span>
            <ShieldAlert className={`w-4 h-4 ${confidenceTextColor}`} />
          </div>
          <div className={`font-mono-num text-2xl font-bold ${confidenceTextColor}`}>
            {boardConfidence} <span className="text-sm font-normal text-slate-400">/ 100</span>
          </div>
          <div className="w-full h-1.5 bg-[#243247] rounded-full overflow-hidden mt-2">
            <div
              className={`h-full transition-all duration-300 ${confidenceBarColor}`}
              style={{ width: `${boardConfidence}%` }}
            />
          </div>
          <div className="flex items-center justify-between mt-1.5 text-[11px] text-slate-400">
            <span>Son Form:</span>
            <div className="flex items-center gap-1 font-mono-num">
              {recentResults.length === 0 ? (
                <span className="text-slate-500">-</span>
              ) : (
                recentResults.slice(-5).map((r, i) => (
                  <span
                    key={`${r}-${i}`}
                    className={`w-4 h-4 rounded text-[10px] font-bold flex items-center justify-center ${
                      r === 'W'
                        ? 'bg-emerald-500/25 text-emerald-300'
                        : r === 'D'
                          ? 'bg-amber-500/25 text-amber-300'
                          : 'bg-rose-500/25 text-rose-300'
                    }`}
                  >
                    {r === 'W' ? 'G' : r === 'D' ? 'B' : 'M'}
                  </span>
                ))
              )}
            </div>
          </div>
        </div>

        <div className="bg-[#121A26] border border-[#243247] rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
            <span>Takım Gücü & Stadyum</span>
            <TrendingUp className="w-4 h-4 text-blue-400" />
          </div>
          <div className="font-mono-num text-2xl font-bold text-white">
            {clubRating} <span className="text-sm font-normal text-amber-400">· {userClub.reputation} İtb</span>
          </div>
          <div className="text-xs text-slate-400 mt-1 truncate">
            {userClub.stadiumName} · {userClub.stadiumCapacity.toLocaleString('tr-TR')}
          </div>
        </div>
      </div>

      {/* Incoming Transfer Offers Card (for 7.3+ avg starters) */}
      {incomingOffers.length > 0 && (
        <div className="bg-[#121A26] border border-emerald-500/40 rounded-xl p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display font-bold text-white text-sm flex items-center gap-2">
              <Handshake className="w-4 h-4 text-emerald-400" />
              Gelen Transfer Teklifleri ({incomingOffers.length})
            </h3>
            <button
              onClick={() => (onOpenIncomingOffers ? onOpenIncomingOffers() : onNavigate('transfer'))}
              className="text-xs text-emerald-400 hover:text-emerald-300 font-medium cursor-pointer"
            >
              Gelen Teklifler Sekmesinde Gör →
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {incomingOffers.map((offer) => (
              <div
                key={offer.id}
                className="bg-[#182232] border border-[#243247] rounded-lg p-3.5 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-white truncate">{offer.playerName}</span>
                    <span className="font-mono-num text-[11px] font-bold text-emerald-400">
                      Ort {offer.avgRating.toFixed(1)}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {offer.position} ({offer.rating}/{offer.potential ?? offer.rating}) ·{' '}
                    <strong className="text-slate-200">{offer.biddingClubName}</strong>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono-num">
                    <span className="text-slate-400">
                      Değer: {formatTRY(offer.marketValue ?? offer.fee)}
                    </span>
                    <span className="font-bold text-amber-400">{formatTRY(offer.fee)}</span>
                  </div>
                  {(() => {
                    const base = offer.purchasePrice ?? offer.marketValue ?? offer.fee;
                    const diff = offer.fee - base;
                    return (
                      <div className={`text-[10px] font-mono-num mt-0.5 ${diff >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {offer.purchasePrice ? 'Alış Kâr/Zarar: ' : 'Değer Farkı: '}
                        {diff >= 0 ? '+' : ''}{formatTRY(diff)}
                      </div>
                    );
                  })()}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    onClick={() => onAcceptIncomingOffer(offer.id)}
                    className="flex-1 py-1.5 px-2 rounded bg-emerald-500 hover:bg-emerald-400 text-[#0B111A] font-semibold text-[11px] cursor-pointer"
                  >
                    Kabul Et
                  </button>
                  <button
                    onClick={() => (onOpenIncomingOffers ? onOpenIncomingOffers() : onNegotiateIncomingOffer(offer.id))}
                    className="flex-1 py-1.5 px-2 rounded bg-amber-500/20 hover:bg-amber-500 hover:text-[#0B111A] border border-amber-500/40 text-amber-300 font-semibold text-[11px] cursor-pointer whitespace-nowrap"
                  >
                    Karşı Teklif
                  </button>
                  <button
                    onClick={() => onRejectIncomingOffer(offer.id)}
                    className="py-1.5 px-2 rounded bg-[#121A26] hover:bg-rose-500/20 border border-[#243247] text-rose-300 font-semibold text-[11px] cursor-pointer"
                  >
                    Reddet
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Next Match Banner + News Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-[#121A26] border border-[#243247] rounded-xl overflow-hidden flex flex-col justify-between">
          <div className="relative flex-1 p-5 sm:p-6 bg-gradient-to-br from-[#13293D] to-[#121A26] flex flex-col justify-center">
            <img
              src="/src/assets/images/stadium_pitch_sideline_1797328990825.jpg"
              alt="Anadolu Ligi saha kenarı maç atmosferi"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-20"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#0B111A]/90 via-[#0B111A]/75 to-[#0B111A]/85" />

            <div className="relative">
              <div className="flex items-center justify-between text-xs text-emerald-400 font-semibold mb-4">
                <span className="flex items-center gap-1.5">
                  <Calendar className="w-4 h-4" />
                  Sezon {season} · {seasonFinished ? 'Sezon Tamamlandı' : `Hafta ${currentWeek} / ${totalWeeks}`}
                </span>
                <span className="text-slate-300 font-mono-num">
                  Şampiyonluklar: {trophies}
                </span>
              </div>

              {!seasonFinished && nextFixture && homeClub && awayClub ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <ClubCrest club={homeClub} size={50} />
                      <div>
                        <div className="text-xs text-slate-400">Ev Sahibi</div>
                        <div className="font-display font-bold text-xl text-white">{homeClub.shortName}</div>
                      </div>
                    </div>

                    <div className="font-mono-num text-sm font-bold text-slate-400 px-3 py-1 rounded bg-[#0B111A]/70 border border-[#243247]">
                      VS
                    </div>

                    <div className="flex items-center gap-3 text-right">
                      <div>
                        <div className="text-xs text-slate-400">Deplasman</div>
                        <div className="font-display font-bold text-xl text-white">{awayClub.shortName}</div>
                      </div>
                      <ClubCrest club={awayClub} size={50} />
                    </div>
                  </div>

                  <div className="mt-5 pt-4 border-t border-[#243247]/80 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs text-slate-300 font-mono-num">
                        {homeClub.stadiumName} ·{' '}
                        {isHomeNext && ticketPreview
                          ? `Tahmini Bilet Geliri: ${formatTRY(ticketPreview.income)}`
                          : 'Deplasman Karşılaşması'}
                      </div>
                      {isCareerMode ? (
                        <button
                          onClick={() => onNavigate('match')}
                          className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0B111A] font-semibold text-sm transition-colors cursor-pointer"
                        >
                          <Play className="w-4 h-4 fill-current" />
                          Canlı Maça Çık
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#081512] border border-emerald-500/35 text-emerald-300 text-xs font-bold">
                          <Clock className="w-3.5 h-3.5 text-amber-400" />
                          Otomatik Maç Saati: 21:00
                        </span>
                      )}
                    </div>

                    {/* Pre-match Tactical Motivation: Win Bonus & Secret Camp */}
                    {(onToggleWinBonus || onActivateSecretCamp) && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {onToggleWinBonus && (
                          <button
                            type="button"
                            onClick={onToggleWinBonus}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                              winBonusActive
                                ? 'bg-emerald-500 text-[#0B111A] border-emerald-400'
                                : 'bg-[#0B1412] hover:bg-[#122620] text-emerald-200 border-emerald-500/40'
                            }`}
                          >
                            <Flame className="w-3.5 h-3.5" />
                            {winBonusActive ? 'Galibiyet Primi Aktif (+%2 Güç)' : 'Galibiyet Primi (+%2 · ₺150.000)'}
                          </button>
                        )}
                        {onActivateSecretCamp && (
                          secretCampActive ? (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/50 text-amber-300 text-xs font-bold">
                              <EyeOff className="w-3.5 h-3.5" />
                              Gizli Kamp Aktif (Diziliş Gizli)
                            </span>
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={diamonds < 10}
                                onClick={() => onActivateSecretCamp('diamonds')}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0B1412] hover:bg-amber-400 hover:text-[#0B111A] disabled:opacity-45 border border-amber-500/40 text-amber-300 text-xs font-bold cursor-pointer"
                              >
                                <EyeOff className="w-3.5 h-3.5" />
                                Gizli Kamp (10♦)
                              </button>
                              <button
                                type="button"
                                onClick={() => onActivateSecretCamp('ad')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0B1412] hover:bg-emerald-500 hover:text-[#0B111A] border border-emerald-500/40 text-emerald-300 text-xs font-bold cursor-pointer"
                              >
                                Reklam ile Gizli Kamp
                              </button>
                            </div>
                          )
                        )}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="py-4">
                  <h3 className="font-display text-2xl font-bold text-white mb-2">
                    {totalWeeks} Haftalık Lig Maratonu Tamamlandı!
                  </h3>
                  <p className="text-sm text-slate-300 mb-5">
                    Sıralama ödülünü al, emekli olacak oyuncuları ve 17 yaş altyapı yeteneğini gör, yeni sezona geç.
                  </p>
                  <button
                    onClick={onOpenSeasonEnd}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0B111A] font-semibold text-sm transition-colors cursor-pointer"
                  >
                    <Trophy className="w-4 h-4" />
                    Sezon Sonu Raporunu Aç
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Club News Feed */}
        <div className="bg-[#121A26] border border-[#243247] rounded-xl p-5">
          <h3 className="font-display font-bold text-white text-base mb-3">Kulüp Haberleri</h3>
          <div className="space-y-2.5 max-h-[265px] overflow-y-auto pr-1">
            {news.slice(0, 10).map((item) => (
              <div
                key={item.id}
                className="text-xs leading-relaxed pb-2.5 border-b border-[#243247] last:border-b-0 last:pb-0"
              >
                <div className="text-[11px] font-mono-num text-emerald-400 mb-0.5">
                  S{item.season} · Hafta {item.week}
                </div>
                <p className="text-slate-300">{item.text}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Weekly Income/Expense Economy & VIP Opponent Analysis */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-[#121A26] border border-[#243247] rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display font-bold text-white text-sm sm:text-base">
              {userClub.lastWeekFinance ? `Hafta ${financeReport.week} Gelir-Gider Raporu` : 'Haftalık Tahmini Gelir-Gider'}
            </h3>
            <span
              className={`font-mono-num text-xs font-bold px-2 py-0.5 rounded ${
                financeReport.net >= 0
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'bg-rose-500/15 text-rose-400'
              }`}
            >
              Net: {financeReport.net >= 0 ? '+' : ''}{formatTRY(financeReport.net)}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="bg-[#182232] border border-[#243247] rounded-lg p-3 space-y-1.5">
              <div className="text-[11px] font-bold text-emerald-400 mb-1">Gelirler</div>
              <div className="flex justify-between font-mono-num">
                <span className="text-slate-400">Bilet</span>
                <span className="text-white">{formatTRY(financeReport.ticketIncome)}</span>
              </div>
              <div className="flex justify-between font-mono-num">
                <span className="text-slate-400">Sponsor</span>
                <span className="text-white">{formatTRY(financeReport.sponsorIncome)}</span>
              </div>
              <div className="flex justify-between font-mono-num">
                <span className="text-slate-400">Forma Satışı</span>
                <span className="text-white">{formatTRY(financeReport.jerseyIncome)}</span>
              </div>
              {financeReport.vipBonus > 0 && (
                <div className="flex justify-between font-mono-num">
                  <span className="text-amber-300">VIP Bonus</span>
                  <span className="text-amber-300">{formatTRY(financeReport.vipBonus)}</span>
                </div>
              )}
            </div>

            <div className="bg-[#182232] border border-[#243247] rounded-lg p-3 space-y-1.5">
              <div className="text-[11px] font-bold text-rose-400 mb-1">Giderler</div>
              <div className="flex justify-between font-mono-num">
                <span className="text-slate-400">Maaşlar</span>
                <span className="text-white">-{formatTRY(financeReport.wageExpense)}</span>
              </div>
              <div className="flex justify-between font-mono-num">
                <span className="text-slate-400">Tesis Bakımı</span>
                <span className="text-white">-{formatTRY(financeReport.maintenanceExpense)}</span>
              </div>
              <div className="flex justify-between font-mono-num">
                <span className="text-slate-400">Deplasman Seyahat</span>
                <span className="text-white">-{formatTRY(financeReport.travelExpense)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* VIP Opponent Analysis Box */}
        <div className="bg-[#121A26] border border-[#243247] rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-display font-bold text-white text-sm sm:text-base flex items-center gap-2">
              <Crown className="w-4 h-4 text-amber-400" />
              Detaylı Rakip Analizi
            </h3>
            {vipActive && (
              <span className="text-[10px] font-bold text-emerald-400">VIP AÇIK</span>
            )}
          </div>
          {vipActive && opponentClub ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs mt-1">
              <div className="bg-[#182232] border border-[#243247] rounded-lg p-2.5">
                <span className="text-slate-400 text-[10px] block">Rakip Gücü</span>
                <span className="font-mono-num text-base font-bold text-emerald-400">
                  {getClubRating(opponentClub)}
                </span>
              </div>
              <div className="bg-[#182232] border border-[#243247] rounded-lg p-2.5">
                <span className="text-slate-400 text-[10px] block">Diziliş</span>
                <span className="font-mono-num text-base font-bold text-white">
                  {opponentClub.formation}
                </span>
              </div>
              <div className="bg-[#182232] border border-[#243247] rounded-lg p-2.5 col-span-2 sm:col-span-1">
                <span className="text-slate-400 text-[10px] block">Kilit Oyuncu</span>
                <span className="text-amber-300 font-semibold truncate block">
                  {[...opponentClub.players].sort((a, b) => b.rating - a.rating)[0]?.name ?? '-'}
                </span>
              </div>
            </div>
          ) : (
            <div className="bg-[#182232] border border-[#243247] rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3 mt-1">
              <p className="text-xs text-slate-300 max-w-xs">
                Maç öncesi rakip diziliş, pres gücü ve kilit oyuncu analizini görmek için VIP Menajer üyeliğini etkinleştirin.
              </p>
              {onOpenShop && (
                <button
                  onClick={onOpenShop}
                  className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0B111A] font-bold text-xs cursor-pointer shrink-0"
                >
                  Mağazayı Aç
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
