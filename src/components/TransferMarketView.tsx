import React, { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Handshake,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
import { Club, IncomingTransferOffer, MarketPlayer, Player, PositionGroup, TransferListing } from '../types';
import { calculateMarketValue, POSITION_BADGE_CLASSES } from '../data/clubs';
import { formatTRY, INCOMING_OFFER_TTL_MS } from '../utils/engine';
import { InspectablePlayer, PlayerDetailPopover } from './PlayerDetailPopover';
import { ClubCrest } from './ClubCrest';
import { LiveMarketCountdown, LiveOfferCountdown } from './LiveClock';

interface TransferMarketViewProps {
  marketPlayers: MarketPlayer[];
  transferListings?: TransferListing[];
  clubs: Club[];
  userClubId: string;
  incomingOffers: IncomingTransferOffer[];
  budget: number;
  squadSize: number;
  remainingMs: number;
  marketResetAt?: number;
  nowMs?: number;
  openIncomingSignal?: number;
  onRefreshNow: () => void;
  onSubmitBid: (playerId: string, amount: number) => void;
  onAcceptCounter: (playerId: string) => void;
  onCancelBid: (playerId: string) => void;
  onBuyClubPlayer: (sellerClubId: string, playerId: string, fee: number) => void;
  onLoanClubPlayer?: (sellerClubId: string, playerId: string) => void;
  onBuyListedPlayer?: (listingId: string) => void;
  onCancelTransferListing?: (listingId: string) => void;
  onAcceptIncomingOffer: (offerId: string) => void;
  onNegotiateIncomingOffer: (offerId: string, requestedFee?: number) => void;
  onRejectIncomingOffer: (offerId: string) => void;
}

export const TransferMarketView: React.FC<TransferMarketViewProps> = ({
  marketPlayers,
  transferListings = [],
  clubs,
  userClubId,
  incomingOffers,
  budget,
  squadSize,
  remainingMs,
  marketResetAt,
  nowMs,
  openIncomingSignal = 0,
  onRefreshNow,
  onSubmitBid,
  onAcceptCounter,
  onCancelBid,
  onBuyClubPlayer,
  onLoanClubPlayer,
  onBuyListedPlayer,
  onCancelTransferListing,
  onAcceptIncomingOffer,
  onNegotiateIncomingOffer,
  onRejectIncomingOffer,
}) => {
  const [sourceTab, setSourceTab] = useState<'market' | 'clubs' | 'incoming'>('market');
  const [filterGroup, setFilterGroup] = useState<'ALL' | PositionGroup>('ALL');
  const [selectedSellerId, setSelectedSellerId] = useState<string>('ALL');
  const [activePlayerId, setActivePlayerId] = useState<string | null>(null);
  const [clubDeal, setClubDeal] = useState<{ club: Club; player: Player; askFee: number } | null>(null);
  const [bidInput, setBidInput] = useState<string>('');
  const [counterOfferId, setCounterOfferId] = useState<string | null>(null);
  const [counterInput, setCounterInput] = useState<string>('');
  const [inspectPlayer, setInspectPlayer] = useState<InspectablePlayer | null>(null);

  useEffect(() => {
    if (openIncomingSignal > 0) {
      setSourceTab('incoming');
    }
  }, [openIncomingSignal]);

  const currentNow = nowMs ?? Date.now();

  const openCounterForm = (offer: IncomingTransferOffer) => {
    const suggested = Math.round((offer.fee * 1.2) / 50_000) * 50_000;
    setCounterOfferId(offer.id);
    setCounterInput(String(Math.max(offer.fee + 50_000, suggested)));
  };

  const submitCounterOffer = (offer: IncomingTransferOffer) => {
    const numeric = Math.round(Number(counterInput));
    if (!Number.isFinite(numeric) || numeric <= offer.fee) return;
    onNegotiateIncomingOffer(offer.id, numeric);
    setCounterOfferId(null);
  };

  const otherClubs = useMemo(
    () => clubs.filter((c) => c.id !== userClubId),
    [clubs, userClubId]
  );

  const filteredMarket = useMemo(() => {
    if (filterGroup === 'ALL') return marketPlayers;
    return marketPlayers.filter((p) => p.group === filterGroup);
  }, [marketPlayers, filterGroup]);

  const activeListings = useMemo(() => {
    const active = transferListings.filter((l) => l.expiresAt > currentNow);
    const filtered = active.filter((l) => {
      if (filterGroup !== 'ALL' && l.player.group !== filterGroup) return false;
      if (selectedSellerId !== 'ALL' && l.sellerClubId !== selectedSellerId) {
        return false;
      }
      return true;
    });
    return [...filtered].sort((a, b) =>
      a.sellerClubId === userClubId ? -1 : b.sellerClubId === userClubId ? 1 : a.expiresAt - b.expiresAt
    );
  }, [transferListings, currentNow, filterGroup, selectedSellerId, userClubId]);

  const leaguePlayersList = useMemo(() => {
    const rows: Array<{ club: Club; player: Player; askFee: number }> = [];
    otherClubs.forEach((cl) => {
      if (selectedSellerId !== 'ALL' && cl.id !== selectedSellerId) return;
      cl.players.forEach((p) => {
        if (filterGroup !== 'ALL' && p.group !== filterGroup) return;
        const starterMult = p.isStarter ? 1.22 : 1.05;
        const ageMult = p.age <= 22 ? 1.15 : p.age >= 31 ? 0.9 : 1.0;
        const askFee = Math.max(
          300_000,
          Math.round((p.marketValue * starterMult * ageMult) / 50000) * 50000
        );
        rows.push({ club: cl, player: p, askFee });
      });
    });
    return rows.sort((a, b) => b.player.rating - a.player.rating).slice(0, 60);
  }, [otherClubs, selectedSellerId, filterGroup]);

  const activePlayer = marketPlayers.find((p) => p.id === activePlayerId) ?? null;

  const openNegotiation = (p: MarketPlayer) => {
    setActivePlayerId(p.id);
    const initial = p.bid?.lastCounterAmount
      ? Math.round((p.bid.lastCounterAmount * 0.94) / 50000) * 50000
      : Math.round((p.askingPrice * 0.85) / 50000) * 50000;
    setBidInput(String(Math.max(100_000, initial)));
  };

  const openClubNegotiation = (club: Club, player: Player, askFee: number) => {
    setClubDeal({ club, player, askFee });
    setBidInput(String(Math.round((askFee * 0.92) / 50000) * 50000));
  };

  const handleSendOffer = () => {
    if (!activePlayer) return;
    const numeric = Number(bidInput);
    if (!Number.isFinite(numeric) || numeric <= 0) return;
    onSubmitBid(activePlayer.id, Math.round(numeric));
  };

  const handleConfirmClubBuy = () => {
    if (!clubDeal) return;
    const numeric = Math.round(Number(bidInput));
    if (!Number.isFinite(numeric) || numeric <= 0) return;
    onBuyClubPlayer(clubDeal.club.id, clubDeal.player.id, numeric);
    setClubDeal(null);
  };

  const inspectMarketPlayer = (p: MarketPlayer) => {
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
      marketValue: calculateMarketValue(p.rating, p.age),
      clubName: p.originClub,
      isRegen: p.isRegen,
      attributes: p.attributes,
    });
  };

  const inspectClubPlayer = (p: Player, cl: Club) => {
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
      clubName: cl.shortName,
      isRegen: p.isRegen,
      fitness: p.fitness,
      form: p.form,
      goals: p.goals,
      assists: p.assists,
      yellowCards: p.yellowCards,
      redCards: p.redCards,
      injuryWeeks: p.injuryWeeks,
      suspendedMatches: p.suspendedMatches,
      attributes: p.attributes,
    });
  };

  return (
    <div className="space-y-3.5">
      {/* SINGLE COMPACT STREAMLINED TOOLBAR: Source Tabs + Position Filters + Countdown & Budget Badges */}
      <div className="bg-[#121A26] border border-[#243247] rounded-xl px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Source Toggle */}
          <div className="flex flex-wrap items-center bg-[#0B111A] border border-[#243247] rounded-lg p-0.5 gap-0.5 w-full sm:w-auto">
            <button
              onClick={() => setSourceTab('market')}
              className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                sourceTab === 'market' ? 'bg-emerald-500 text-[#0B111A]' : 'text-slate-400 hover:text-white'
              }`}
            >
              Serbest ({marketPlayers.length})
            </button>
            <button
              onClick={() => setSourceTab('clubs')}
              className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                sourceTab === 'clubs' ? 'bg-sky-500 text-[#0B111A]' : 'text-slate-400 hover:text-white'
              }`}
            >
              Lig Kulüpleri
            </button>
            <button
              onClick={() => setSourceTab('incoming')}
              className={`relative inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                sourceTab === 'incoming' ? 'bg-rose-500 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              <span>Gelen Teklifler</span>
              {incomingOffers.length > 0 && (
                <span
                  className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-extrabold font-mono-num ${
                    sourceTab === 'incoming'
                      ? 'bg-white text-rose-600'
                      : 'bg-rose-500 text-white animate-pulse'
                  }`}
                >
                  {incomingOffers.length}
                </span>
              )}
            </button>
          </div>

          {/* Position Filter Buttons (hidden on Incoming Offers tab) */}
          {sourceTab !== 'incoming' &&
            ([
              { id: 'ALL', label: 'Tümü' },
              { id: 'GK', label: 'Kaleci' },
              { id: 'DEF', label: 'Defans' },
              { id: 'MID', label: 'Orta Saha' },
              { id: 'FWD', label: 'Forvet' },
            ] as Array<{ id: 'ALL' | PositionGroup; label: string }>).map(({ id, label }) => (
              <button
                key={id}
                onClick={() => setFilterGroup(id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  filterGroup === id
                    ? 'bg-emerald-500 text-[#0B111A]'
                    : 'bg-[#182232] text-slate-300 border border-[#243247] hover:bg-[#243247]'
                }`}
              >
                {label}
              </button>
            ))}

          {/* Seller Club Selector (only in Clubs tab) */}
          {sourceTab === 'clubs' && (
            <select
              value={selectedSellerId}
              onChange={(e) => setSelectedSellerId(e.target.value)}
              className="px-2 py-1 rounded-lg bg-[#0B111A] border border-[#243247] text-xs text-slate-200 cursor-pointer"
            >
              <option value="ALL">Tüm Kulüpler ({otherClubs.length})</option>
              {otherClubs.map((cl) => (
                <option key={cl.id} value={cl.id}>
                  {cl.shortName}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Inline Compact Countdown & Budget Badges right next to Forvet */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#182232] border border-[#243247]">
            <Clock className="w-3.5 h-3.5 text-amber-400" />
            <LiveMarketCountdown
              targetMs={marketResetAt ?? Date.now() + remainingMs}
              className="font-mono-num font-bold text-white"
            />
            <button
              onClick={onRefreshNow}
              title="Pazarı Şimdi Yenile"
              className="ml-0.5 text-emerald-400 hover:text-emerald-300 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
            </button>
          </div>

          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#182232] border border-[#243247]">
            <Wallet className="w-3.5 h-3.5 text-emerald-400" />
            <span className="font-mono-num font-bold text-emerald-400">{formatTRY(budget)}</span>
          </div>

          <span className="text-[11px] font-mono-num text-slate-400 hidden sm:inline pl-1">
            Kadro: <strong className="text-white">{squadSize}</strong>
          </span>
        </div>
      </div>

      {/* Dedicated Gelen Teklifler Panel OR Player Market/Clubs Table */}
      {sourceTab === 'incoming' ? (
        <div className="space-y-3">
          <div className="bg-[#121A26] border border-amber-500/35 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-amber-200 font-semibold">
              <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                Zorunlu Menajer Onayı Aktif: Açık onayınız olmadan hiçbir oyuncu satılmaz. Yanıtlanmayan teklifler 24 saat sonra otomatik olarak geçersiz sayılır.
              </span>
            </div>
            <span className="font-mono-num text-slate-400">
              Bekleyen: <strong className="text-white">{incomingOffers.length}</strong>
            </span>
          </div>

          {incomingOffers.length === 0 ? (
            <div className="bg-[#121A26] border border-[#243247] rounded-xl p-10 text-center space-y-2">
              <Handshake className="w-10 h-10 text-slate-600 mx-auto" />
              <div className="font-display text-lg font-bold text-white">
                Bekleyen Gelen Transfer Teklifi Yok
              </div>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Başka bir menajer veya yapay zeka kulübü kadronuzdaki bir oyuncuya resmi teklif gönderdiğinde burada listelenir ve üst menüde kırmızı bildirim sayacı belirir.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {incomingOffers.map((offer) => {
                const bidderClub = clubs.find((c) => c.id === offer.biddingClubId) ?? null;
                const mv = offer.marketValue ?? offer.fee;
                const hasPurchase = typeof offer.purchasePrice === 'number' && offer.purchasePrice > 0;
                const pnl = hasPurchase ? offer.fee - offer.purchasePrice! : offer.fee - mv;
                const isProfit = pnl >= 0;
                const expiresAt = offer.expiresAt ?? (offer.createdAt ?? currentNow) + INCOMING_OFFER_TTL_MS;
                const remainingOfferMs = Math.max(0, expiresAt - currentNow);
                const isUrgent = remainingOfferMs < 2 * 60 * 60 * 1000;
                const isCounterOpen = counterOfferId === offer.id;
                return (
                  <div
                    key={offer.id}
                    className="bg-[#121A26] border border-emerald-500/40 rounded-xl p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`px-1.5 py-0.5 rounded font-bold text-[10px] ${POSITION_BADGE_CLASSES[offer.group]}`}
                            >
                              {offer.position}
                            </span>
                            <span className="font-display font-bold text-base text-white truncate">
                              {offer.playerName}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-mono-num text-[10px] font-bold">
                              Ort {offer.avgRating.toFixed(1)}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 mt-1.5 text-xs text-slate-300">
                            {bidderClub && <ClubCrest club={bidderClub} size={20} className="shrink-0" />}
                            <strong className="text-white truncate">{offer.biddingClubName}</strong>
                            <span className="px-1.5 py-0.5 rounded bg-[#182232] border border-[#243247] text-[10px] text-slate-400">
                              {offer.sourceType === 'player' ? 'Oyuncu Kulübü' : 'Yapay Zeka'}
                            </span>
                          </div>
                        </div>

                        <div
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border font-mono-num text-[11px] font-bold shrink-0 ${
                            isUrgent
                              ? 'bg-rose-500/15 border-rose-500/50 text-rose-300'
                              : 'bg-[#182232] border-[#243247] text-amber-300'
                          }`}
                          title="24 saat içinde yanıtlanmayan teklifler otomatik olarak geçersiz sayılır"
                        >
                          <Clock className="w-3 h-3" />
                          <LiveOfferCountdown targetMs={expiresAt} />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] bg-[#0B111A] border border-[#243247] rounded-lg p-2.5 font-mono-num">
                        <div>
                          <span className="text-slate-500 block text-[10px]">Güç / Pot</span>
                          <span className="text-white font-bold">
                            {offer.rating} / {offer.potential ?? offer.rating}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block text-[10px]">Piyasa Değeri</span>
                          <span className="text-slate-200 font-semibold">{formatTRY(mv)}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 block text-[10px]">Alış Maliyeti</span>
                          <span className="text-slate-300">
                            {hasPurchase ? formatTRY(offer.purchasePrice!) : 'İlk Kadro'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block text-[10px]">
                            {hasPurchase ? 'Kâr / Zarar' : 'Değer Farkı'}
                          </span>
                          <span className={`font-bold ${isProfit ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {isProfit ? '+' : ''}
                            {formatTRY(pnl)}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#182232] border border-[#243247]">
                        <div>
                          <div className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">
                            Teklif Edilen Bonservis
                          </div>
                          {offer.negotiatedCount > 0 && (
                            <div className="text-[10px] text-sky-300">
                              Pazarlık Turu: {offer.negotiatedCount}/3
                            </div>
                          )}
                        </div>
                        <span className="font-mono-num text-lg font-extrabold text-amber-400">
                          {formatTRY(offer.fee)}
                        </span>
                      </div>

                      {offer.counterNote && (
                        <div className="text-[11px] text-sky-200 bg-sky-500/10 border border-sky-500/30 rounded-lg px-2.5 py-1.5">
                          {offer.counterNote}
                        </div>
                      )}

                      {isCounterOpen && (
                        <div className="bg-[#0B111A] border border-amber-500/40 rounded-lg p-3 space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-amber-300">
                              Karşı Teklif Tutarı (₺)
                            </span>
                            <button
                              type="button"
                              onClick={() => setCounterOfferId(null)}
                              className="text-slate-400 hover:text-white cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <input
                            type="number"
                            step={50000}
                            min={offer.fee + 50000}
                            value={counterInput}
                            onChange={(e) => setCounterInput(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg bg-[#121A26] border border-[#243247] font-mono-num text-sm text-white"
                          />
                          <div className="flex flex-wrap gap-1.5">
                            {[1.1, 1.2, 1.35, 1.5].map((mult) => {
                              const val = Math.round((offer.fee * mult) / 50_000) * 50_000;
                              return (
                                <button
                                  key={mult}
                                  type="button"
                                  onClick={() => setCounterInput(String(val))}
                                  className="px-2 py-1 rounded bg-[#182232] hover:bg-[#243247] border border-[#243247] text-[10px] font-mono-num text-slate-300 cursor-pointer"
                                >
                                  +%{Math.round((mult - 1) * 100)} ({formatTRY(val)})
                                </button>
                              );
                            })}
                          </div>
                          <button
                            type="button"
                            onClick={() => submitCounterOffer(offer)}
                            disabled={!Number.isFinite(Number(counterInput)) || Number(counterInput) <= offer.fee}
                            className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-[#0B111A] font-bold text-xs cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" />
                            Karşı Teklifi Gönder
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => onAcceptIncomingOffer(offer.id)}
                        className="flex-1 py-2 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0B111A] font-bold text-xs cursor-pointer"
                      >
                        Kabul Et
                      </button>
                      <button
                        type="button"
                        onClick={() => (isCounterOpen ? setCounterOfferId(null) : openCounterForm(offer))}
                        className="flex-1 py-2 px-3 rounded-lg bg-amber-500/20 hover:bg-amber-500 hover:text-[#0B111A] border border-amber-500/45 text-amber-300 font-bold text-xs cursor-pointer whitespace-nowrap"
                      >
                        Karşı Teklif Gönder
                      </button>
                      <button
                        type="button"
                        onClick={() => onRejectIncomingOffer(offer.id)}
                        className="py-2 px-3 rounded-lg bg-[#182232] hover:bg-rose-500/20 border border-rose-500/40 text-rose-300 font-bold text-xs cursor-pointer"
                      >
                        Reddet
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
      <div className="bg-[#121A26] border border-[#243247] rounded-xl overflow-hidden w-full min-w-0">
        {sourceTab === 'market' ? (
          <>
            {/* Mobile & Tablet Card List (zero horizontal overflow) */}
            <div className="lg:hidden divide-y divide-[#243247]">
              {filteredMarket.map((p) => {
                const isProtected = p.bid !== null && p.bid.status === 'negotiating';
                const ask = p.bid?.lastCounterAmount ?? p.askingPrice;
                const mv = calculateMarketValue(p.rating, p.age);
                const diff = mv - ask;
                return (
                  <div
                    key={p.id}
                    className={`p-3 space-y-2 ${isProtected ? 'bg-amber-500/8' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0 flex-1">
                        <span
                          className={`inline-block px-1.5 py-0.5 rounded font-bold text-[10px] shrink-0 mt-0.5 ${POSITION_BADGE_CLASSES[p.group]}`}
                        >
                          {p.position}
                        </span>
                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => inspectMarketPlayer(p)}
                            className="font-semibold text-white hover:text-emerald-300 hover:underline underline-offset-2 text-left text-xs truncate max-w-full block cursor-pointer"
                          >
                            {p.name}
                          </button>
                          <div className="text-[10px] text-slate-400 truncate">
                            {p.originClub} · {p.age}y · {p.nationality}
                            {p.isRegen && <span className="ml-1 text-amber-300 font-semibold">★ 17Y</span>}
                          </div>
                        </div>
                      </div>
                      <div className="text-right font-mono-num shrink-0">
                        <div className="text-xs">
                          <span className="font-bold text-emerald-400">{p.rating}</span>
                          <span className="text-slate-500">/{p.potential}</span>
                        </div>
                        {isProtected && (
                          <div className="text-[9.5px] text-amber-300 font-semibold flex items-center justify-end gap-0.5">
                            <ShieldCheck className="w-3 h-3" />%{p.bid?.patience}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="font-mono-num text-[11px] min-w-0">
                        {p.isFreeAgent ? (
                          <span className="text-emerald-400 font-bold">
                            Serbest · Maaş {formatTRY(p.wage)}
                          </span>
                        ) : (
                          <>
                            <span className="font-semibold text-white">{formatTRY(ask)}</span>
                            <span className={`ml-1.5 text-[10px] ${diff >= 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
                              {diff >= 0 ? `+${formatTRY(diff)}` : `+${formatTRY(Math.abs(diff))} üstü`}
                            </span>
                          </>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => openNegotiation(p)}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                          isProtected
                            ? 'bg-amber-500 hover:bg-amber-400 text-[#0B111A]'
                            : 'bg-emerald-500/20 hover:bg-emerald-500 text-emerald-300 hover:text-[#0B111A] border border-emerald-500/40'
                        }`}
                      >
                        {isProtected ? 'Devam Et' : 'Teklif Ver'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Full Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#182232] text-slate-400 uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="py-2.5 px-3 text-left">Mevki</th>
                    <th className="py-2.5 px-3 text-left">Oyuncu</th>
                    <th className="py-2.5 px-3 text-left">Kulüp</th>
                    <th className="py-2.5 px-2 text-center">Yaş</th>
                    <th className="py-2.5 px-2 text-center">Güç / Pot</th>
                    <th className="py-2.5 px-3 text-right">Piyasa Değeri</th>
                    <th className="py-2.5 px-3 text-right">İstenen / Fark</th>
                    <th className="py-2.5 px-3 text-left">Durum</th>
                    <th className="py-2.5 px-3 text-right">İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#243247]">
                  {filteredMarket.map((p) => {
                    const isProtected = p.bid !== null && p.bid.status === 'negotiating';
                    return (
                      <tr
                        key={p.id}
                        className={`transition-colors ${
                          isProtected ? 'bg-amber-500/8' : 'hover:bg-[#182232]/70'
                        }`}
                      >
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className={`inline-block px-2 py-0.5 rounded font-bold text-[10px] ${POSITION_BADGE_CLASSES[p.group]}`}
                          >
                            {p.position}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <button
                            type="button"
                            onClick={() => inspectMarketPlayer(p)}
                            className="font-semibold text-white hover:text-emerald-300 hover:underline underline-offset-2 text-left cursor-pointer"
                            title="Yetenek ve sözleşme detaylarını aç"
                          >
                            {p.name}
                          </button>
                          {p.isRegen && (
                            <span className="ml-1.5 text-[10px] font-semibold text-amber-300">★ 17Y</span>
                          )}
                          <div className="text-[10px] text-slate-400">{p.nationality}</div>
                        </td>
                        <td className="py-2.5 px-3 text-slate-300">{p.originClub}</td>
                        <td className="py-2.5 px-2 text-center font-mono-num text-slate-300">{p.age}</td>
                        <td className="py-2.5 px-2 text-center font-mono-num">
                          <span className="font-bold text-emerald-400">{p.rating}</span>
                          <span className="text-slate-500"> / {p.potential}</span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num text-slate-300 whitespace-nowrap">
                          {formatTRY(calculateMarketValue(p.rating, p.age))}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num whitespace-nowrap">
                          {p.isFreeAgent ? (
                            <div>
                              <div className="font-bold text-emerald-400">Serbest (₺0)</div>
                              <div className="text-[10px] text-emerald-300">Sadece Maaş: {formatTRY(p.wage)}</div>
                            </div>
                          ) : (() => {
                            const ask = p.bid?.lastCounterAmount ?? p.askingPrice;
                            const mv = calculateMarketValue(p.rating, p.age);
                            const diff = mv - ask;
                            return (
                              <div>
                                <div className="font-semibold text-white">{formatTRY(ask)}</div>
                                <div className={`text-[10px] ${diff >= 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
                                  {diff >= 0 ? `Fırsat +${formatTRY(diff)}` : `+${formatTRY(Math.abs(diff))} üstü`}
                                </div>
                              </div>
                            );
                          })()}
                        </td>
                        <td className="py-2.5 px-3">
                          {isProtected ? (
                            <div className="flex items-center gap-1 text-amber-300 font-semibold whitespace-nowrap text-[11px]">
                              <ShieldCheck className="w-3.5 h-3.5" />
                              Korunuyor (%{p.bid?.patience})
                            </div>
                          ) : (
                            <span className="text-slate-500">Müsait</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <button
                            onClick={() => openNegotiation(p)}
                            className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                              isProtected
                                ? 'bg-amber-500 hover:bg-amber-400 text-[#0B111A]'
                                : 'bg-emerald-500/20 hover:bg-emerald-500 text-emerald-300 hover:text-[#0B111A] border border-emerald-500/40'
                            }`}
                          >
                            {isProtected ? 'Pazarlığa Devam' : 'Teklif Ver'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <>
            {/* Mobile & Tablet Card List for Listings + League Clubs (zero horizontal overflow) */}
            <div className="lg:hidden divide-y divide-[#243247]">
              {activeListings.map((listing) => {
                const p = listing.player;
                const sellerClub = clubs.find((c) => c.id === listing.sellerClubId) ?? null;
                const isOwn = listing.sellerClubId === userClubId;
                return (
                  <div key={`m_listing_${listing.id}`} className="p-3 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0 flex-1">
                        <span
                          className={`inline-block px-1.5 py-0.5 rounded font-bold text-[10px] shrink-0 mt-0.5 ${POSITION_BADGE_CLASSES[p.group]}`}
                        >
                          {p.position}
                        </span>
                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() =>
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
                                clubName: listing.sellerClubShort,
                                isRegen: p.isRegen,
                                fitness: p.fitness,
                                form: p.form,
                                goals: p.goals,
                                assists: p.assists,
                                yellowCards: p.yellowCards,
                                redCards: p.redCards,
                                injuryWeeks: p.injuryWeeks,
                                suspendedMatches: p.suspendedMatches,
                                attributes: p.attributes,
                                saleListing: {
                                  listingId: listing.id,
                                  askingPrice: listing.askingPrice,
                                  expiresAt: listing.expiresAt,
                                  isOwn,
                                },
                              })
                            }
                            className="font-semibold text-white hover:text-sky-300 hover:underline underline-offset-2 text-left text-xs truncate max-w-full block cursor-pointer"
                          >
                            {p.name}
                          </button>
                          <div className="flex items-center gap-1.5 text-[10px] text-slate-400 truncate">
                            {sellerClub && <ClubCrest club={sellerClub} size={14} className="shrink-0" />}
                            <span className="truncate">{listing.sellerClubShort} · {p.age}y</span>
                          </div>
                        </div>
                      </div>
                      <div className="text-right font-mono-num shrink-0">
                        <div className="text-xs">
                          <span className="font-bold text-emerald-400">{p.rating}</span>
                          <span className="text-slate-500">/{p.potential}</span>
                        </div>
                        <div className="text-[10px] font-semibold text-amber-300">
                          {formatTRY(listing.askingPrice)}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      {isOwn ? (
                        <button
                          type="button"
                          onClick={() => onCancelTransferListing?.(listing.id)}
                          className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-amber-500/20 hover:bg-amber-500 hover:text-[#0B111A] border border-amber-500/45 text-amber-300 cursor-pointer whitespace-nowrap"
                        >
                          Listeden Çek
                        </button>
                      ) : (
                        <>
                          {onLoanClubPlayer && (
                            <button
                              type="button"
                              onClick={() => onLoanClubPlayer(listing.sellerClubId, p.id)}
                              className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-emerald-500/20 hover:bg-emerald-500 text-emerald-300 hover:text-[#0B111A] border border-emerald-500/40 cursor-pointer whitespace-nowrap"
                            >
                              Kirala
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={budget < listing.askingPrice}
                            onClick={() => onBuyListedPlayer?.(listing.id)}
                            className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-sky-500/20 hover:bg-sky-500 disabled:opacity-45 text-sky-300 hover:text-[#0B111A] border border-sky-500/40 cursor-pointer whitespace-nowrap"
                          >
                            Satın Al
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
              {leaguePlayersList.map(({ club, player, askFee }) => (
                <div key={`m_${player.id}`} className="p-3 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0 flex-1">
                      <span
                        className={`inline-block px-1.5 py-0.5 rounded font-bold text-[10px] shrink-0 mt-0.5 ${POSITION_BADGE_CLASSES[player.group]}`}
                      >
                        {player.position}
                      </span>
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => inspectClubPlayer(player, club)}
                          className="font-semibold text-white hover:text-sky-300 hover:underline underline-offset-2 text-left text-xs truncate max-w-full block cursor-pointer"
                        >
                          {player.name}
                        </button>
                        <div className="flex items-center gap-1.5 text-[10px] text-slate-400 truncate">
                          <ClubCrest club={club} size={14} className="shrink-0" />
                          <span className="truncate">{club.shortName} · {player.age}y</span>
                        </div>
                      </div>
                    </div>
                    <div className="text-right font-mono-num shrink-0">
                      <div className="text-xs">
                        <span className="font-bold text-emerald-400">{player.rating}</span>
                        <span className="text-slate-500">/{player.potential}</span>
                      </div>
                      <div className="text-[10px] font-semibold text-amber-300">
                        {formatTRY(askFee)}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    {onLoanClubPlayer && (
                      <button
                        type="button"
                        onClick={() => onLoanClubPlayer(club.id, player.id)}
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-emerald-500/20 hover:bg-emerald-500 text-emerald-300 hover:text-[#0B111A] border border-emerald-500/40 cursor-pointer whitespace-nowrap"
                      >
                        Kirala
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openClubNegotiation(club, player, askFee)}
                      className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-sky-500/20 hover:bg-sky-500 text-sky-300 hover:text-[#0B111A] border border-sky-500/40 cursor-pointer whitespace-nowrap"
                    >
                      Bonservis Ver
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Full Table (fluid width, zero forced overflow) */}
            <div className="hidden lg:block overflow-x-auto">
            <table className="w-full table-auto text-xs">
              <thead className="bg-[#182232] text-slate-400 uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-2.5 px-3 text-left">Mevki</th>
                  <th className="py-2.5 px-3 text-left">Oyuncu</th>
                  <th className="py-2.5 px-3 text-left">Kulüp</th>
                  <th className="py-2.5 px-2 text-center">Yaş</th>
                  <th className="py-2.5 px-2 text-center">Güç / Pot</th>
                  <th className="py-2.5 px-3 text-right">Piyasa Değeri</th>
                  <th className="py-2.5 px-3 text-right">Tahmini Bonservis</th>
                  <th className="py-2.5 px-3 text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#243247]">
                {activeListings.map((listing) => {
                  const p = listing.player;
                  const sellerClub = clubs.find((c) => c.id === listing.sellerClubId) ?? null;
                  const isOwn = listing.sellerClubId === userClubId;
                  return (
                    <tr key={`listing_${listing.id}`} className="hover:bg-[#182232]/70 transition-colors">
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded font-bold text-[10px] ${POSITION_BADGE_CLASSES[p.group]}`}
                        >
                          {p.position}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 overflow-hidden">
                        <button
                          type="button"
                          onClick={() =>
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
                              clubName: listing.sellerClubShort,
                              isRegen: p.isRegen,
                              fitness: p.fitness,
                              form: p.form,
                              goals: p.goals,
                              assists: p.assists,
                              yellowCards: p.yellowCards,
                              redCards: p.redCards,
                              injuryWeeks: p.injuryWeeks,
                              suspendedMatches: p.suspendedMatches,
                              attributes: p.attributes,
                              saleListing: {
                                listingId: listing.id,
                                askingPrice: listing.askingPrice,
                                expiresAt: listing.expiresAt,
                                isOwn,
                              },
                            })
                          }
                          className="block max-w-full truncate font-semibold text-white hover:text-sky-300 hover:underline underline-offset-2 text-left cursor-pointer"
                          title="Yetenek ve sözleşme detaylarını aç"
                        >
                          {p.name}
                        </button>
                        <div className="text-[10px] text-slate-400 truncate">
                          {p.nationality} · {p.contractYears} yıl sözleşme
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2 min-w-0">
                          {sellerClub && <ClubCrest club={sellerClub} size={20} className="shrink-0" />}
                          <span className="text-slate-200 truncate">{listing.sellerClubShort}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono-num text-slate-300">{p.age}</td>
                      <td className="py-2.5 px-2 text-center font-mono-num whitespace-nowrap">
                        <span className="font-bold text-emerald-400">{p.rating}</span>
                        <span className="text-slate-500"> / {p.potential}</span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num text-slate-300 whitespace-nowrap">
                        {formatTRY(p.marketValue)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num font-semibold text-amber-300 whitespace-nowrap">
                        {formatTRY(listing.askingPrice)}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        {isOwn ? (
                          <button
                            type="button"
                            onClick={() => onCancelTransferListing?.(listing.id)}
                            className="min-w-[98px] text-center px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-amber-500/20 hover:bg-amber-500 hover:text-[#0B111A] border border-amber-500/45 text-amber-300 transition-colors cursor-pointer"
                          >
                            Listeden Çek
                          </button>
                        ) : (
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {onLoanClubPlayer && (
                              <button
                                type="button"
                                onClick={() => onLoanClubPlayer(listing.sellerClubId, p.id)}
                                title="Bonservis ödemeden sadece maaşını ödeyerek 1 sezonluk kirala"
                                className="min-w-[98px] text-center px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-emerald-500/20 hover:bg-emerald-500 text-emerald-300 hover:text-[#0B111A] border border-emerald-500/40 transition-colors cursor-pointer"
                              >
                                1 Sezon Kirala
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={budget < listing.askingPrice}
                              onClick={() => onBuyListedPlayer?.(listing.id)}
                              className="min-w-[98px] text-center px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-sky-500/20 hover:bg-sky-500 disabled:opacity-45 text-sky-300 hover:text-[#0B111A] border border-sky-500/40 transition-colors cursor-pointer"
                            >
                              Satın Al
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {leaguePlayersList.map(({ club, player, askFee }) => (
                  <tr key={player.id} className="hover:bg-[#182232]/70 transition-colors">
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`inline-block px-2 py-0.5 rounded font-bold text-[10px] ${POSITION_BADGE_CLASSES[player.group]}`}
                      >
                        {player.position}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 overflow-hidden">
                      <button
                        type="button"
                        onClick={() => inspectClubPlayer(player, club)}
                        className="block max-w-full truncate font-semibold text-white hover:text-sky-300 hover:underline underline-offset-2 text-left cursor-pointer"
                        title="Yetenek ve sözleşme detaylarını aç"
                      >
                        {player.name}
                      </button>
                      <div className="text-[10px] text-slate-400 truncate">
                        {player.nationality} · {player.contractYears} yıl sözleşme
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <ClubCrest club={club} size={20} className="shrink-0" />
                        <span className="text-slate-200 truncate">{club.shortName}</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-center font-mono-num text-slate-300">{player.age}</td>
                    <td className="py-2.5 px-2 text-center font-mono-num whitespace-nowrap">
                      <span className="font-bold text-emerald-400">{player.rating}</span>
                      <span className="text-slate-500"> / {player.potential}</span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num text-slate-300 whitespace-nowrap">
                      {formatTRY(player.marketValue)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num font-semibold text-amber-300 whitespace-nowrap">
                      {formatTRY(askFee)}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {onLoanClubPlayer && (
                          <button
                            type="button"
                            onClick={() => onLoanClubPlayer(club.id, player.id)}
                            title="Bonservis ödemeden sadece maaşını ödeyerek 1 sezonluk kirala"
                            className="min-w-[98px] text-center px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-emerald-500/20 hover:bg-emerald-500 text-emerald-300 hover:text-[#0B111A] border border-emerald-500/40 transition-colors cursor-pointer"
                          >
                            1 Sezon Kirala
                          </button>
                        )}
                        <button
                          onClick={() => openClubNegotiation(club, player, askFee)}
                          className="min-w-[98px] text-center px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-sky-500/20 hover:bg-sky-500 text-sky-300 hover:text-[#0B111A] border border-sky-500/40 transition-colors cursor-pointer"
                        >
                          Bonservis Ver
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </>
        )}
      </div>
      )}

      {/* Free Market Negotiation Modal */}
      {activePlayer && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-[#121A26] border border-[#243247] rounded-xl max-w-lg w-full p-6">
            <div className="flex items-start justify-between gap-4 mb-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className={`px-2 py-0.5 rounded font-bold text-[10px] ${POSITION_BADGE_CLASSES[activePlayer.group]}`}>
                    {activePlayer.position}
                  </span>
                  <span className="text-xs text-slate-400">{activePlayer.originClub}</span>
                </div>
                <h3 className="font-display text-xl font-bold text-white">{activePlayer.name}</h3>
                <p className="text-xs text-slate-400 font-mono-num">
                  Yaş {activePlayer.age} · Güç {activePlayer.rating} / Potansiyel {activePlayer.potential} · Maaş {formatTRY(activePlayer.wage)}
                </p>
              </div>
              <button
                onClick={() => setActivePlayerId(null)}
                className="p-1.5 rounded-lg hover:bg-[#182232] text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 mb-4 text-xs">
              <div className="bg-[#182232] border border-[#243247] rounded-lg p-3">
                <div className="text-slate-400">Kulübün İstediği</div>
                <div className="font-mono-num text-base font-bold text-amber-400 mt-0.5">
                  {formatTRY(activePlayer.bid?.lastCounterAmount ?? activePlayer.askingPrice)}
                </div>
              </div>
              <div className="bg-[#182232] border border-[#243247] rounded-lg p-3">
                <div className="text-slate-400">Mevcut Bütçeniz</div>
                <div className="font-mono-num text-base font-bold text-emerald-400 mt-0.5">
                  {formatTRY(budget)}
                </div>
              </div>
            </div>

            <div className="mb-4">
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">Karşı Kulübün Sabır Limiti</span>
                <span className="font-mono-num font-semibold text-white">
                  %{activePlayer.bid?.patience ?? 100}
                </span>
              </div>
              <div className="w-full h-2 bg-[#243247] rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    (activePlayer.bid?.patience ?? 100) >= 60
                      ? 'bg-emerald-500'
                      : (activePlayer.bid?.patience ?? 100) >= 35
                        ? 'bg-amber-500'
                        : 'bg-rose-500'
                  }`}
                  style={{ width: `${activePlayer.bid?.patience ?? 100}%` }}
                />
              </div>
            </div>

            {activePlayer.bid && (
              <div className="mb-4 p-3 rounded-lg bg-[#182232] border border-[#243247] text-xs text-slate-200 leading-relaxed">
                <div className="text-[11px] font-semibold text-amber-400 mb-0.5">
                  Tur {activePlayer.bid.rounds} · Kulüp Yanıtı
                </div>
                {activePlayer.bid.message}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Teklif Tutarınız (₺)</label>
                <input
                  type="number"
                  step={50000}
                  min={100000}
                  value={bidInput}
                  onChange={(e) => setBidInput(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg bg-[#0B111A] border border-[#243247] font-mono-num text-sm text-white"
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {[0.8, 0.9, 0.95, 1.0].map((mult) => {
                    const base = activePlayer.bid?.lastCounterAmount ?? activePlayer.askingPrice;
                    const val = Math.round((base * mult) / 50000) * 50000;
                    return (
                      <button
                        key={mult}
                        onClick={() => setBidInput(String(val))}
                        className="px-2.5 py-1 rounded bg-[#182232] hover:bg-[#243247] border border-[#243247] text-[11px] font-mono-num text-slate-300 cursor-pointer"
                      >
                        %{Math.round(mult * 100)} ({formatTRY(val)})
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  onClick={handleSendOffer}
                  className="flex-1 py-2.5 px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0B111A] font-semibold text-sm transition-colors cursor-pointer"
                >
                  Teklifi Gönder
                </button>
                {activePlayer.bid?.lastCounterAmount && (
                  <button
                    onClick={() => {
                      onAcceptCounter(activePlayer.id);
                      setActivePlayerId(null);
                    }}
                    disabled={budget < activePlayer.bid.lastCounterAmount}
                    className="py-2.5 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-[#0B111A] font-semibold text-sm transition-colors cursor-pointer"
                  >
                    Karşı Teklifi Kabul Et
                  </button>
                )}
              </div>

              {activePlayer.bid && (
                <button
                  onClick={() => {
                    onCancelBid(activePlayer.id);
                    setActivePlayerId(null);
                  }}
                  className="w-full py-2 text-xs text-rose-400 hover:text-rose-300 cursor-pointer"
                >
                  Pazarlıktan Çekil (Korumayı Kaldır)
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Inter-Club Bonservis Negotiation Modal */}
      {clubDeal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-[#121A26] border border-[#243247] rounded-xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <ClubCrest club={clubDeal.club} size={22} />
                  <span className="text-xs text-slate-400">{clubDeal.club.name}</span>
                </div>
                <h3 className="font-display text-lg font-bold text-white">{clubDeal.player.name}</h3>
                <p className="text-xs text-slate-400 font-mono-num">
                  {clubDeal.player.position} · Güç {clubDeal.player.rating}/{clubDeal.player.potential} · Piyasa {formatTRY(clubDeal.player.marketValue)}
                </p>
              </div>
              <button
                onClick={() => setClubDeal(null)}
                className="p-1.5 rounded-lg hover:bg-[#182232] text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="bg-[#182232] border border-[#243247] rounded-lg p-3">
                <div className="text-slate-400">Tahmini Bonservis</div>
                <div className="font-mono-num text-base font-bold text-amber-400">
                  {formatTRY(clubDeal.askFee)}
                </div>
              </div>
              <div className="bg-[#182232] border border-[#243247] rounded-lg p-3">
                <div className="text-slate-400">Bütçeniz</div>
                <div className="font-mono-num text-base font-bold text-emerald-400">
                  {formatTRY(budget)}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Bonservis Teklifiniz (₺)</label>
              <input
                type="number"
                step={50000}
                min={100000}
                value={bidInput}
                onChange={(e) => setBidInput(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg bg-[#0B111A] border border-[#243247] font-mono-num text-sm text-white"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {[0.88, 0.96, 1.0, 1.1].map((mult) => {
                  const val = Math.round((clubDeal.askFee * mult) / 50000) * 50000;
                  return (
                    <button
                      key={mult}
                      onClick={() => setBidInput(String(val))}
                      className="px-2 py-1 rounded bg-[#182232] hover:bg-[#243247] border border-[#243247] text-[10px] font-mono-num text-slate-300 cursor-pointer"
                    >
                      %{Math.round(mult * 100)}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              onClick={handleConfirmClubBuy}
              className="w-full py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-[#0B111A] font-bold text-sm cursor-pointer"
            >
              Resmi Teklifi Gönder & Transfer Et
            </button>
          </div>
        </div>
      )}

      <PlayerDetailPopover
        player={inspectPlayer}
        budget={budget}
        onBuyListedPlayer={onBuyListedPlayer}
        onCancelTransferListing={onCancelTransferListing}
        onClose={() => setInspectPlayer(null)}
      />
    </div>
  );
};
