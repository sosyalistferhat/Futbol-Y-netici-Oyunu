import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeftRight,
  Award,
  Banknote,
  CalendarClock,
  Clock,
  Crown,
  Dumbbell,
  FileSignature,
  Gem,
  HeartPulse,
  History,
  PlayCircle,
  Shield,
  Sparkles,
  Star,
  Tag,
  Trophy,
  UserMinus,
  X,
} from 'lucide-react';
import { CompetitionCareerStat, PlayerAttributes, PositionCode, PositionGroup } from '../types';
import { computePlayerAttributes, POSITION_BADGE_CLASSES } from '../data/clubs';
import { formatTRY, getContractRenewalFee, getReleaseSeveranceFee } from '../utils/engine';
import { LiveOfferCountdown } from './LiveClock';

export interface InspectablePlayer {
  id: string;
  name: string;
  age: number;
  nationality: string;
  position: PositionCode;
  group: PositionGroup;
  rating: number;
  potential: number;
  wage: number;
  contractYears: number;
  marketValue?: number;
  purchasePrice?: number;
  clubName?: string;
  primaryColor?: string;
  secondaryColor?: string;
  isRegen?: boolean;
  isLoaned?: boolean;
  fitness?: number;
  morale?: number;
  health?: number;
  form?: number;
  goals?: number;
  assists?: number;
  yellowCards?: number;
  redCards?: number;
  injuryWeeks?: number;
  injuryHours?: number;
  suspendedMatches?: number;
  attributes?: PlayerAttributes;
  careerStats?: {
    league: CompetitionCareerStat;
    champions: CompetitionCareerStat;
    cup: CompetitionCareerStat;
  };
  clubTrophiesCount?: {
    league?: number;
    champions?: number;
    cup?: number;
  };
  saleListing?: {
    listingId: string;
    askingPrice: number;
    expiresAt: number;
    isOwn?: boolean;
  };
}

interface PlayerDetailPopoverProps {
  player: InspectablePlayer | null;
  diamonds?: number;
  vipActive?: boolean;
  isUserPlayer?: boolean;
  squadCount?: number;
  budget?: number;
  onHealPlayer?: (playerId: string, payment: 'diamonds' | 'ad' | 'vip') => void;
  onTrainPlayer?: (playerId: string) => void;
  onRenewContract?: (playerId: string) => void;
  onListForTransfer?: (playerId: string, askingPrice: number) => void;
  onTerminateContract?: (playerId: string) => void;
  onBuyListedPlayer?: (listingId: string) => void;
  onCancelTransferListing?: (listingId: string) => void;
  onOpenTransfer?: () => void;
  onClose: () => void;
}

const STAT_META: Array<{ key: keyof PlayerAttributes; label: string; short: string; color: string }> = [
  { key: 'pace', label: 'Hız', short: 'HIZ', color: 'bg-sky-400' },
  { key: 'shooting', label: 'Şut', short: 'ŞUT', color: 'bg-rose-400' },
  { key: 'passing', label: 'Pas', short: 'PAS', color: 'bg-emerald-400' },
  { key: 'dribbling', label: 'Top Sürme', short: 'DRB', color: 'bg-amber-400' },
  { key: 'defending', label: 'Defans', short: 'DEF', color: 'bg-indigo-400' },
  { key: 'physical', label: 'Fizik', short: 'FİZ', color: 'bg-orange-400' },
];

const SKIN_TONES = ['#F4C9A5', '#E2AC7E', '#C98956', '#915728', '#F6D5B8'];
const HAIR_TONES = ['#111827', '#291B12', '#5B3A21', '#334155', '#92400E'];

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function statTextColor(v: number): string {
  if (v >= 82) return 'text-emerald-400';
  if (v >= 70) return 'text-amber-300';
  return 'text-slate-300';
}

const ProceduralAvatar: React.FC<{
  seedKey: string;
  primaryColor: string;
  secondaryColor: string;
  isGK: boolean;
}> = ({ seedKey, primaryColor, secondaryColor, isGK }) => {
  const h = useMemo(() => hashStr(seedKey), [seedKey]);
  const skin = SKIN_TONES[h % SKIN_TONES.length];
  const hair = HAIR_TONES[(h >>> 4) % HAIR_TONES.length];
  const hairStyle = (h >>> 8) % 3;
  const hasBeard = ((h >>> 11) % 3) === 0;
  const kitBg = isGK ? '#D97706' : primaryColor;
  const kitTrim = isGK ? '#0B111A' : secondaryColor;

  return (
    <svg
      viewBox="0 0 80 80"
      className="w-16 h-16 rounded-2xl border-2 border-amber-400/50 bg-gradient-to-b from-[#064E3B] to-[#0B1412] shrink-0 shadow-lg"
      aria-hidden="true"
    >
      <circle cx="40" cy="40" r="38" fill="rgba(16,185,129,0.08)" />
      {/* Shoulders & Jersey */}
      <path d="M12 80 C14 58, 25 53, 40 53 C55 53, 66 58, 68 80 Z" fill={kitBg} />
      <path d="M30 53 L40 62 L50 53" fill="none" stroke={kitTrim} strokeWidth="3.5" strokeLinecap="round" />
      {/* Neck */}
      <rect x="34" y="43" width="12" height="12" rx="4" fill={skin} />
      {/* Ears */}
      <circle cx="25" cy="31" r="3.5" fill={skin} />
      <circle cx="55" cy="31" r="3.5" fill={skin} />
      {/* Head */}
      <ellipse cx="40" cy="30" rx="14.5" ry="17" fill={skin} />
      {/* Hair */}
      {hairStyle === 0 && (
        <path d="M25 28 C25 14, 55 14, 55 28 C52 21, 28 21, 25 28 Z" fill={hair} />
      )}
      {hairStyle === 1 && (
        <path d="M24 29 C23 11, 57 10, 56 29 C53 20, 44 17, 38 19 C32 17, 26 22, 24 29 Z" fill={hair} />
      )}
      {hairStyle === 2 && (
        <path d="M26 25 C27 15, 53 15, 54 25 L51 20 L29 20 Z" fill={hair} />
      )}
      {/* Eyes & Brows */}
      <line x1="31.5" y1="26.5" x2="36.5" y2="26.5" stroke="#1E293B" strokeWidth="1.6" strokeLinecap="round" />
      <line x1="43.5" y1="26.5" x2="48.5" y2="26.5" stroke="#1E293B" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="34" cy="30" r="1.7" fill="#0F172A" />
      <circle cx="46" cy="30" r="1.7" fill="#0F172A" />
      {/* Mouth */}
      <path d="M36 38 Q40 40.5 44 38" fill="none" stroke="#7C2D12" strokeWidth="1.6" strokeLinecap="round" />
      {hasBeard && (
        <path d="M28 34 C29 44, 51 44, 52 34 C50 42, 30 42, 28 34 Z" fill={hair} opacity="0.55" />
      )}
    </svg>
  );
};

const HexRadarChart: React.FC<{ attrs: PlayerAttributes }> = ({ attrs }) => {
  const cx = 90;
  const cy = 84;
  const maxR = 54;
  const values = STAT_META.map((s) => Math.max(20, Math.min(99, attrs[s.key])));

  const pt = (idx: number, val: number) => {
    const angle = -Math.PI / 2 + (idx / 6) * Math.PI * 2;
    const r = (val / 100) * maxR;
    return [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r] as const;
  };

  const rings = [40, 70, 100];
  const polyPoints = values.map((v, i) => pt(i, v).join(',')).join(' ');

  return (
    <svg viewBox="0 0 180 170" className="w-full max-w-[178px] mx-auto" aria-label="Oyuncu Özellik Radarı">
      {rings.map((lvl) => (
        <polygon
          key={lvl}
          points={STAT_META.map((_, i) => pt(i, lvl).join(',')).join(' ')}
          fill="none"
          stroke="rgba(16,185,129,0.22)"
          strokeWidth="1"
        />
      ))}
      {STAT_META.map((s, i) => {
        const [x2, y2] = pt(i, 100);
        const [lx, ly] = pt(i, 120);
        return (
          <g key={s.key}>
            <line x1={cx} y1={cy} x2={x2} y2={y2} stroke="rgba(148,163,184,0.2)" strokeWidth="1" />
            <text
              x={lx}
              y={ly}
              textAnchor="middle"
              dominantBaseline="middle"
              fill="#CBD5E1"
              fontSize="8.5"
              fontWeight="700"
            >
              {s.short}
            </text>
          </g>
        );
      })}
      <polygon
        points={polyPoints}
        fill="rgba(16, 185, 129, 0.28)"
        stroke="#F59E0B"
        strokeWidth="2"
      />
      {values.map((v, i) => {
        const [px, py] = pt(i, v);
        return <circle key={i} cx={px} cy={py} r="2.8" fill="#FACC15" stroke="#064E3B" strokeWidth="1" />;
      })}
    </svg>
  );
};

export const PlayerDetailPopover: React.FC<PlayerDetailPopoverProps> = ({
  player,
  diamonds = 0,
  vipActive = false,
  isUserPlayer = false,
  squadCount = 22,
  budget,
  onHealPlayer,
  onTrainPlayer,
  onRenewContract,
  onListForTransfer,
  onTerminateContract,
  onBuyListedPlayer,
  onCancelTransferListing,
  onOpenTransfer,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'history'>('overview');
  const [adPlaying, setAdPlaying] = useState(false);
  const [adLeft, setAdLeft] = useState(0);
  const [actionPanel, setActionPanel] = useState<'none' | 'list' | 'terminate'>('none');
  const [listPrice, setListPrice] = useState<number>(0);

  const mvBase = player ? Math.max(100_000, player.marketValue ?? player.rating * 45_000) : 500_000;
  const minListPrice = Math.max(50_000, Math.round((mvBase * 0.7) / 25_000) * 25_000);
  const maxListPrice = Math.max(minListPrice + 50_000, Math.round((mvBase * 1.5) / 25_000) * 25_000);

  useEffect(() => {
    setActiveTab('overview');
    setAdPlaying(false);
    setAdLeft(0);
    setActionPanel('none');
    setListPrice(Math.max(100_000, Math.round(mvBase / 25_000) * 25_000));
  }, [player?.id, mvBase]);

  useEffect(() => {
    if (!adPlaying || !player) return;
    if (adLeft <= 0) {
      setAdPlaying(false);
      onHealPlayer?.(player.id, 'ad');
      onClose();
      return;
    }
    const id = window.setTimeout(() => setAdLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(id);
  }, [adPlaying, adLeft, player, onHealPlayer, onClose]);

  if (!player) return null;

  const attrs = computePlayerAttributes(
    `${player.name}_${player.position}`,
    player.rating,
    player.group,
    player.age,
    player.attributes
  );

  const isEliteStar = player.rating >= 80 || player.potential >= 85;
  const contractUrgent = player.contractYears <= 1;
  const renewFee = getContractRenewalFee(player);
  const severanceFee = getReleaseSeveranceFee(player);
  const squadTooSmallForTermination = squadCount <= 18;
  const clampedListPrice = Math.min(maxListPrice, Math.max(minListPrice, listPrice || mvBase));

  const leagueStats = player.careerStats?.league ?? {
    matches: player.goals || player.assists ? Math.max(1, (player.goals ?? 0) + (player.assists ?? 0)) : 0,
    goals: player.goals ?? 0,
    assists: player.assists ?? 0,
  };
  const clStats = player.careerStats?.champions ?? { matches: 0, goals: 0, assists: 0 };
  const cupStats = player.careerStats?.cup ?? { matches: 0, goals: 0, assists: 0 };
  const totalMatches = leagueStats.matches + clStats.matches + cupStats.matches;
  const totalGoals = leagueStats.goals + clStats.goals + cupStats.goals;
  const totalAssists = leagueStats.assists + clStats.assists + cupStats.assists;

  const honors: string[] = [];
  if (isEliteStar) honors.push('Elit Yıldız Statüsü (80+ Güç / 85+ Potansiyel)');
  if (player.isRegen) honors.push('Altyapı & Genç Yetenek Mezunu');
  if ((player.clubTrophiesCount?.league ?? 0) > 0) {
    honors.push(`Anadolu Ligi Şampiyonluğu (×${player.clubTrophiesCount?.league})`);
  }
  if ((player.clubTrophiesCount?.champions ?? 0) > 0) {
    honors.push(`Şampiyonlar Ligi Kupası (×${player.clubTrophiesCount?.champions})`);
  }
  if ((player.clubTrophiesCount?.cup ?? 0) > 0) {
    honors.push(`Ulusal Kupa Şampiyonluğu (×${player.clubTrophiesCount?.cup})`);
  }
  if (totalGoals >= 10) honors.push(`Kulüp Golcüsü (${totalGoals} Kariyer Golü)`);

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-[3px] flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-gradient-to-b from-[#0E1E1A] to-[#0E1520] border border-amber-500/40 rounded-2xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-4 sm:p-5 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <ProceduralAvatar
              seedKey={`${player.id}_${player.name}`}
              primaryColor={player.primaryColor ?? '#10B981'}
              secondaryColor={player.secondaryColor ?? '#F59E0B'}
              isGK={player.group === 'GK'}
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 mb-1">
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${POSITION_BADGE_CLASSES[player.group]}`}>
                  {player.position}
                </span>
                {isEliteStar && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-[10px] font-bold text-amber-300">
                    <Star className="w-2.5 h-2.5 fill-current" /> Elit Yıldız
                  </span>
                )}
                {player.isLoaned && (
                  <span className="px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/40 text-[10px] font-bold text-sky-300">
                    Kiralık
                  </span>
                )}
                {player.isRegen && (
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-300">
                    <Sparkles className="w-3 h-3" /> Genç Yıldız
                  </span>
                )}
              </div>
              <h3 className="font-display text-lg sm:text-xl font-extrabold text-white truncate">
                {player.name}
              </h3>
              <p className="text-xs text-slate-300 flex items-center gap-1.5 flex-wrap">
                <span>{player.nationality}</span>
                <span>·</span>
                <span>{player.age} yaş</span>
                {player.clubName && (
                  <>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 text-emerald-300">
                      <Shield className="w-3 h-3" />
                      {player.clubName}
                    </span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2 shrink-0">
            <div className="text-right font-mono-num bg-[#071310] border border-emerald-500/40 rounded-xl px-3 py-1.5">
              <div className="text-xl font-extrabold text-amber-400 leading-tight">{player.rating}</div>
              <div className="text-[10px] text-emerald-300">Pot {player.potential}</div>
            </div>
            <button
              onClick={onClose}
              aria-label="Kapat"
              className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 2-Tab Navigation */}
        <div className="grid grid-cols-2 gap-1.5 bg-[#081210] border border-emerald-500/25 rounded-xl p-1">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'overview'
                ? 'bg-gradient-to-r from-emerald-500 to-amber-400 text-[#071310]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            Genel Özellikler
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'history'
                ? 'bg-gradient-to-r from-emerald-500 to-amber-400 text-[#071310]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            Geçmiş Verileri
          </button>
        </div>

        {activeTab === 'overview' ? (
          <div className="space-y-3.5">
            {/* Attributes Bars + Hexagonal Radar */}
            <div className="bg-[#091512] border border-emerald-500/25 rounded-xl p-3.5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
              <div className="sm:col-span-7 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5 text-emerald-400" />
                  Teknik & Fiziksel Değerler
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                  {STAT_META.map(({ key, label, color }) => {
                    const val = attrs[key];
                    return (
                      <div key={key} className="space-y-0.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-300 font-medium">{label}</span>
                          <span className={`font-mono-num font-bold ${statTextColor(val)}`}>{val}</span>
                        </div>
                        <div className="w-full h-1.5 bg-[#1B2B26] rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${color}`}
                            style={{ width: `${Math.min(100, Math.max(15, val))}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Condition / Morale / Health Bars */}
                {(typeof player.fitness === 'number' || typeof player.morale === 'number' || typeof player.health === 'number') && (
                  <div className="pt-2 border-t border-emerald-500/20 grid grid-cols-3 gap-2 text-[10px] font-mono-num">
                    {typeof player.fitness === 'number' && (
                      <div>
                        <div className="flex justify-between text-slate-400 mb-0.5">
                          <span>Kond.</span>
                          <strong className={player.fitness < 60 ? 'text-rose-400' : 'text-emerald-300'}>%{player.fitness}</strong>
                        </div>
                        <div className="h-1 bg-[#1B2B26] rounded-full overflow-hidden">
                          <div className="h-full bg-emerald-400" style={{ width: `${player.fitness}%` }} />
                        </div>
                      </div>
                    )}
                    {typeof player.morale === 'number' && (
                      <div>
                        <div className="flex justify-between text-slate-400 mb-0.5">
                          <span>Moral</span>
                          <strong className="text-amber-300">%{player.morale}</strong>
                        </div>
                        <div className="h-1 bg-[#1B2B26] rounded-full overflow-hidden">
                          <div className="h-full bg-amber-400" style={{ width: `${player.morale}%` }} />
                        </div>
                      </div>
                    )}
                    {typeof player.health === 'number' && (
                      <div>
                        <div className="flex justify-between text-slate-400 mb-0.5">
                          <span>Sağlık</span>
                          <strong className={player.health < 70 ? 'text-rose-400' : 'text-sky-300'}>%{player.health}</strong>
                        </div>
                        <div className="h-1 bg-[#1B2B26] rounded-full overflow-hidden">
                          <div className="h-full bg-sky-400" style={{ width: `${player.health}%` }} />
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="sm:col-span-5 flex items-center justify-center">
                <HexRadarChart attrs={attrs} />
              </div>
            </div>

            {/* Market Value, Wage, Contract Status */}
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="bg-[#0F1E1A] border border-emerald-500/25 rounded-xl p-2.5">
                <div className="text-[10px] text-slate-400 mb-0.5">Piyasa Değeri</div>
                <div className="font-mono-num font-bold text-amber-300 text-xs sm:text-sm truncate">
                  {formatTRY(player.marketValue ?? player.rating * 45_000)}
                </div>
              </div>
              <div className="bg-[#0F1E1A] border border-emerald-500/25 rounded-xl p-2.5">
                <div className="flex items-center gap-1 text-slate-400 text-[10px] mb-0.5">
                  <Banknote className="w-3 h-3 text-emerald-400" />
                  Maaş
                </div>
                <div className="font-mono-num font-bold text-white text-xs sm:text-sm truncate">
                  {formatTRY(player.wage)}
                </div>
              </div>
              <div
                className={`border rounded-xl p-2.5 ${
                  contractUrgent ? 'bg-amber-500/12 border-amber-500/50' : 'bg-[#0F1E1A] border-emerald-500/25'
                }`}
              >
                <div className="flex items-center gap-1 text-slate-400 text-[10px] mb-0.5">
                  <CalendarClock className={`w-3 h-3 ${contractUrgent ? 'text-amber-400' : 'text-emerald-400'}`} />
                  Sözleşme
                </div>
                <div className={`font-mono-num font-bold text-xs sm:text-sm ${contractUrgent ? 'text-amber-300' : 'text-white'}`}>
                  {player.isLoaned ? '1 Sezon Kiralık' : `${player.contractYears} Yıl`}
                </div>
              </div>
            </div>

            {/* 24-Hour Transfer Sale Countdown Card (shown only inside Player Detail Card) */}
            {player.saleListing && player.saleListing.expiresAt > Date.now() && (
              <div className="bg-amber-500/12 border border-amber-400/50 rounded-xl p-3 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 font-bold text-amber-300">
                    <Clock className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>Satılık • Kalan Süre:</span>
                    <LiveOfferCountdown targetMs={player.saleListing.expiresAt} className="font-mono-num text-white" />
                  </div>
                  <span className="font-mono-num font-extrabold text-amber-300">
                    {formatTRY(player.saleListing.askingPrice)}
                  </span>
                </div>
                <p className="text-[11px] text-slate-300">
                  24 saat içinde satın alınmazsa satılık durumu otomatik olarak kalkar ve oyuncu kendi kulübüne geri döner.
                </p>
                {(onBuyListedPlayer || onCancelTransferListing) && (
                  <div className="pt-0.5">
                    {player.saleListing.isOwn && onCancelTransferListing ? (
                      <button
                        type="button"
                        onClick={() => {
                          onCancelTransferListing(player.saleListing!.listingId);
                          onClose();
                        }}
                        className="w-full py-2 px-3 rounded-lg bg-[#182232] hover:bg-amber-500 hover:text-[#0B111A] border border-amber-400/50 text-amber-300 font-bold text-xs cursor-pointer transition-colors"
                      >
                        Satış Listesinden Çek
                      </button>
                    ) : !player.saleListing.isOwn && onBuyListedPlayer ? (
                      <button
                        type="button"
                        disabled={typeof budget === 'number' && budget < player.saleListing.askingPrice}
                        onClick={() => {
                          onBuyListedPlayer(player.saleListing!.listingId);
                          onClose();
                        }}
                        className="w-full py-2 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-[#0B111A] font-extrabold text-xs cursor-pointer transition-colors"
                      >
                        Satın Al ({formatTRY(player.saleListing.askingPrice)})
                      </button>
                    ) : null}
                  </div>
                )}
              </div>
            )}

            {/* Instant Injury Healing Strip */}
            {(player.injuryWeeks ?? 0) > 0 && onHealPlayer && (
              <div className="bg-rose-500/10 border border-rose-500/40 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-rose-300">
                  <span className="inline-flex items-center gap-1.5">
                    <HeartPulse className="w-4 h-4" />
                    Hemen İyileştir ({player.injuryHours ? `${player.injuryHours} saat` : `${player.injuryWeeks} hafta`} kaldı)
                  </span>
                </div>
                {adPlaying ? (
                  <div className="text-center text-xs font-bold text-sky-300 py-1.5">
                    Kısa reklam gösteriliyor... {adLeft} sn
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {vipActive && (
                      <button
                        type="button"
                        onClick={() => {
                          onHealPlayer(player.id, 'vip');
                          onClose();
                        }}
                        className="flex-1 inline-flex items-center justify-center gap-1 py-2 px-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0B111A] font-bold text-[11px] cursor-pointer"
                      >
                        <Crown className="w-3.5 h-3.5" />
                        VIP Ücretsiz
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={diamonds < 10}
                      onClick={() => {
                        onHealPlayer(player.id, 'diamonds');
                        onClose();
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1 py-2 px-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-45 text-[#0B111A] font-bold text-[11px] cursor-pointer"
                    >
                      <Gem className="w-3.5 h-3.5" />
                      10 Elmas
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAdPlaying(true);
                        setAdLeft(4);
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1 py-2 px-2.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500 hover:text-[#0B111A] border border-emerald-500/45 text-emerald-300 font-bold text-[11px] cursor-pointer"
                    >
                      <PlayCircle className="w-3.5 h-3.5" />
                      1 Reklam İzle
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Player Card Quick Actions */}
            {(onOpenTransfer || onTrainPlayer || onRenewContract || onListForTransfer || onTerminateContract) && (
              <div className="space-y-2.5 pt-1">
                <div className="flex flex-wrap gap-2">
                  {onOpenTransfer && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenTransfer();
                      }}
                      className="flex-1 min-w-[130px] inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#112520] hover:bg-[#17332C] border border-emerald-500/35 text-emerald-200 text-xs font-bold cursor-pointer"
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                      Transfer / Teklif
                    </button>
                  )}
                  {isUserPlayer && onTrainPlayer && (
                    <button
                      type="button"
                      disabled={(player.fitness ?? 100) < 60 || player.rating >= player.potential}
                      onClick={() => {
                        onTrainPlayer(player.id);
                      }}
                      className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500 hover:text-[#071310] disabled:opacity-45 border border-emerald-500/45 text-emerald-300 text-xs font-bold cursor-pointer"
                    >
                      <Dumbbell className="w-3.5 h-3.5" />
                      Antrenman / Güçlendir
                    </button>
                  )}
                  {isUserPlayer && onRenewContract && !player.isLoaned && (
                    <button
                      type="button"
                      onClick={() => onRenewContract(player.id)}
                      className="flex-1 min-w-[155px] inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-amber-500/20 hover:bg-amber-500 hover:text-[#071310] border border-amber-500/45 text-amber-300 text-xs font-bold cursor-pointer"
                    >
                      <FileSignature className="w-3.5 h-3.5" />
                      Sözleşme Yenile ({formatTRY(renewFee)})
                    </button>
                  )}
                  {isUserPlayer && onListForTransfer && !player.isLoaned && (
                    <button
                      type="button"
                      onClick={() => setActionPanel((cur) => (cur === 'list' ? 'none' : 'list'))}
                      className={`flex-1 min-w-[150px] inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                        actionPanel === 'list'
                          ? 'bg-sky-500 text-[#071310] border-sky-400'
                          : 'bg-sky-500/18 hover:bg-sky-500 hover:text-[#071310] border-sky-400/50 text-sky-300'
                      }`}
                    >
                      <Tag className="w-3.5 h-3.5" />
                      Transfer Listesine Koy
                    </button>
                  )}
                  {isUserPlayer && onTerminateContract && (
                    <button
                      type="button"
                      onClick={() => setActionPanel((cur) => (cur === 'terminate' ? 'none' : 'terminate'))}
                      className={`flex-1 min-w-[125px] inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                        actionPanel === 'terminate'
                          ? 'bg-rose-500 text-white border-rose-400'
                          : 'bg-rose-500/15 hover:bg-rose-500 hover:text-white border-rose-500/45 text-rose-300'
                      }`}
                    >
                      <UserMinus className="w-3.5 h-3.5" />
                      Kov (Fesih)
                    </button>
                  )}
                </div>

                {/* Inline Panel: Put on 24h Transfer List (70% - 150% Market Value) */}
                {isUserPlayer && onListForTransfer && actionPanel === 'list' && (
                  <div className="bg-[#09181A] border border-sky-400/50 rounded-xl p-3 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sky-300">
                        24 Saatlik Transfer Listesi Fiyatı (%70 – %150)
                      </span>
                      <span className="font-mono-num font-extrabold text-amber-300">
                        {formatTRY(clampedListPrice)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={minListPrice}
                      max={maxListPrice}
                      step={25_000}
                      value={clampedListPrice}
                      onChange={(e) => setListPrice(Number(e.target.value))}
                      className="w-full accent-sky-400 cursor-pointer"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {[0.7, 0.85, 1.0, 1.25, 1.5].map((mult) => {
                        const preset = Math.min(
                          maxListPrice,
                          Math.max(minListPrice, Math.round((mvBase * mult) / 25_000) * 25_000)
                        );
                        return (
                          <button
                            key={mult}
                            type="button"
                            onClick={() => setListPrice(preset)}
                            className={`px-2 py-1 rounded-md border font-mono-num text-[10px] font-bold cursor-pointer ${
                              Math.abs(clampedListPrice - preset) < 15_000
                                ? 'bg-sky-500 text-[#071310] border-sky-300'
                                : 'bg-[#0E2226] text-slate-300 border-sky-500/30 hover:text-white'
                            }`}
                          >
                            %{Math.round(mult * 100)}
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[11px] text-slate-300">
                      Oyuncu Lig Kulüpleri sekmesinde 24 saat boyunca &quot;Satılık&quot; olarak listelenir. Alıcı çıkmazsa süresi dolduğunda otomatik olarak kulübe geri döner.
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onListForTransfer(player.id, clampedListPrice);
                          onClose();
                        }}
                        className="flex-1 py-2 px-3 rounded-lg bg-sky-500 hover:bg-sky-400 text-[#071310] font-extrabold text-xs cursor-pointer"
                      >
                        Listeye Koy ({formatTRY(clampedListPrice)})
                      </button>
                      <button
                        type="button"
                        onClick={() => setActionPanel('none')}
                        className="py-2 px-3 rounded-lg bg-[#122226] text-slate-300 hover:text-white text-xs font-semibold cursor-pointer"
                      >
                        Vazgeç
                      </button>
                    </div>
                  </div>
                )}

                {/* Inline Panel: Dismiss / Terminate Contract */}
                {isUserPlayer && onTerminateContract && actionPanel === 'terminate' && (
                  <div className="bg-[#1D0F14] border border-rose-500/50 rounded-xl p-3 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-rose-300">Sözleşme Feshi Onayı</span>
                      <span className="font-mono-num font-bold text-amber-300">
                        Tazminat: {formatTRY(severanceFee)}
                      </span>
                    </div>
                    {squadTooSmallForTermination ? (
                      <p className="text-[11px] font-semibold text-rose-300">
                        Kadro 18 kişinin altına düşemez (Mevcut: {squadCount} oyuncu). Yeni oyuncu eklemeden fesih yapılamaz.
                      </p>
                    ) : (
                      <p className="text-[11px] text-slate-300">
                        {player.name}, {formatTRY(severanceFee)} fesih tazminatı ödenerek kadrodan hemen gönderilecek ve maaş yükünden düşülecektir.
                      </p>
                    )}
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={squadTooSmallForTermination}
                        onClick={() => {
                          onTerminateContract(player.id);
                          onClose();
                        }}
                        className="flex-1 py-2 px-3 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-45 text-white font-extrabold text-xs cursor-pointer"
                      >
                        Feshi Onayla (-{formatTRY(severanceFee)})
                      </button>
                      <button
                        type="button"
                        onClick={() => setActionPanel('none')}
                        className="py-2 px-3 rounded-lg bg-[#27151C] text-slate-300 hover:text-white text-xs font-semibold cursor-pointer"
                      >
                        Vazgeç
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3.5">
            {/* Career Stats Table across League, Champions League, National Cup */}
            <div className="bg-[#091512] border border-emerald-500/25 rounded-xl overflow-hidden">
              <div className="px-3.5 py-2.5 bg-[#0D211B] border-b border-emerald-500/25 text-xs font-bold text-amber-300">
                Turnuva Kariyer İstatistikleri
              </div>
              <table className="w-full text-xs">
                <thead className="text-[10px] uppercase tracking-wider text-slate-400 bg-[#081210]">
                  <tr>
                    <th className="py-2 px-3 text-left">Turnuva</th>
                    <th className="py-2 px-2 text-center">Maç</th>
                    <th className="py-2 px-2 text-center">Gol</th>
                    <th className="py-2 px-3 text-center">Asist</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-emerald-500/15 font-mono-num">
                  <tr>
                    <td className="py-2 px-3 font-sans font-semibold text-white">Anadolu Ligi</td>
                    <td className="py-2 px-2 text-center text-slate-300">{leagueStats.matches}</td>
                    <td className="py-2 px-2 text-center font-bold text-emerald-400">{leagueStats.goals}</td>
                    <td className="py-2 px-3 text-center text-sky-300">{leagueStats.assists}</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-sans font-semibold text-white">Şampiyonlar Ligi</td>
                    <td className="py-2 px-2 text-center text-slate-300">{clStats.matches}</td>
                    <td className="py-2 px-2 text-center font-bold text-amber-300">{clStats.goals}</td>
                    <td className="py-2 px-3 text-center text-sky-300">{clStats.assists}</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-sans font-semibold text-white">Ulusal Kupa</td>
                    <td className="py-2 px-2 text-center text-slate-300">{cupStats.matches}</td>
                    <td className="py-2 px-2 text-center font-bold text-emerald-300">{cupStats.goals}</td>
                    <td className="py-2 px-3 text-center text-sky-300">{cupStats.assists}</td>
                  </tr>
                  <tr className="bg-[#0D211B]/70 font-bold">
                    <td className="py-2 px-3 font-sans text-amber-300">Toplam Kariyer</td>
                    <td className="py-2 px-2 text-center text-white">{totalMatches}</td>
                    <td className="py-2 px-2 text-center text-amber-300">{totalGoals}</td>
                    <td className="py-2 px-3 text-center text-amber-200">{totalAssists}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Achievements & Trophies */}
            <div className="bg-[#091512] border border-emerald-500/25 rounded-xl p-3.5 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                <Trophy className="w-4 h-4 text-amber-400" />
                Başarılar & Kupalar
              </div>
              {honors.length === 0 ? (
                <p className="text-xs text-slate-400">
                  Oyuncu henüz kariyer ödülü veya kupa madalyası kazanmadı. Lig ve kupa maçlarıyla vitrinini doldurabilirsin.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {honors.map((h) => (
                    <li
                      key={h}
                      className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#0E1E1A] border border-amber-500/25 text-xs text-slate-200"
                    >
                      <Award className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
