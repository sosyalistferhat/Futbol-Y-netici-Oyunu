import React, { useEffect, useState } from 'react';
import {
  ArrowUpCircle,
  Building2,
  Check,
  Crown,
  Dumbbell,
  Edit3,
  Gem,
  GraduationCap,
  HeartPulse,
  Lock,
  MapPin,
  Palette,
  PlayCircle,
  Sparkles,
  Ticket,
  Wallet,
} from 'lucide-react';
import { Club } from '../types';
import {
  calculateTicketIncome,
  calculateWeeklyFinance,
  formatTRY,
  getFacilityUpgradeCost,
  getStadiumExpandCost,
} from '../utils/engine';
import { ClubCrest, CREST_SHOP_ITEMS, CrestShapeId } from './ClubCrest';
import { KIT_SHOP_ITEMS, KitPatternId, KitPreview } from './KitPreview';
import { ClubRenameModal } from './ClubRenameModal';

export type FacilityKey = 'stadium' | 'academy' | 'medical' | 'training';

interface StadiumViewProps {
  club: Club;
  vipActive?: boolean;
  diamonds?: number;
  currentWeek?: number;
  lastStandardScoutWeek?: number | null;
  lastVipScoutWeek?: number | null;
  onExpandStadium: () => void;
  onUpgradeFacility: (key: 'academy' | 'medical' | 'training') => void;
  onChangeTicketPrice: (price: number) => void;
  onRenameClub?: (
    payload: { name: string; shortName: string; shortCode: string; stadiumName: string },
    payment: 'diamonds' | 'ad' | 'vip'
  ) => void;
  onSelectOrUnlockCrest?: (shape: CrestShapeId, payment: 'free' | 'diamonds' | 'ad' | 'vip') => void;
  onSelectOrUnlockKit?: (pattern: KitPatternId, payment: 'free' | 'diamonds' | 'ad' | 'vip') => void;
  onRunScout?: (tier: 'standard' | 'special' | 'vip', payment: 'free' | 'diamonds' | 'ad' | 'vip') => void;
  onOpenShop?: () => void;
}

export const StadiumView: React.FC<StadiumViewProps> = ({
  club,
  vipActive = false,
  diamonds = 0,
  currentWeek = 1,
  lastStandardScoutWeek = null,
  lastVipScoutWeek = null,
  onExpandStadium,
  onUpgradeFacility,
  onChangeTicketPrice,
  onRenameClub,
  onSelectOrUnlockCrest,
  onSelectOrUnlockKit,
  onRunScout,
  onOpenShop,
}) => {
  const [selected, setSelected] = useState<FacilityKey>('stadium');
  const [renameOpen, setRenameOpen] = useState(false);
  const [cosmeticAd, setCosmeticAd] = useState<{
    kind: 'crest' | 'kit' | 'scout';
    id: string;
    secs: number;
  } | null>(null);

  useEffect(() => {
    if (!cosmeticAd) return;
    if (cosmeticAd.secs <= 0) {
      const done = cosmeticAd;
      setCosmeticAd(null);
      if (done.kind === 'crest') onSelectOrUnlockCrest?.(done.id as CrestShapeId, 'ad');
      else if (done.kind === 'kit') onSelectOrUnlockKit?.(done.id as KitPatternId, 'ad');
      else if (done.kind === 'scout') onRunScout?.('special', 'ad');
      return;
    }
    const id = window.setTimeout(
      () => setCosmeticAd((prev) => (prev ? { ...prev, secs: prev.secs - 1 } : null)),
      1000
    );
    return () => window.clearTimeout(id);
  }, [cosmeticAd, onSelectOrUnlockCrest, onSelectOrUnlockKit, onRunScout]);

  const unlockedCrests = new Set<string>(['shield', 'circle', ...(club.unlockedCrests ?? [])]);
  const unlockedKits = new Set<string>(['solid', 'stripes', ...(club.unlockedKits ?? [])]);
  const maxSquad = vipActive ? 30 : 26;
  const squadFull = club.players.length >= maxSquad;
  const standardScoutReady = lastStandardScoutWeek !== currentWeek;
  const vipScoutReady = vipActive && lastVipScoutWeek !== currentWeek;

  const stadiumLv = club.stadiumLevel || 1;
  const academyLv = club.academyLevel ?? 1;
  const medicalLv = club.medicalLevel ?? 1;
  const trainingLv = club.trainingLevel ?? 1;

  const preview = calculateTicketIncome(club);
  const finPreview = calculateWeeklyFinance(club, true, preview.income, 1, vipActive);
  const fillPct = Math.round((preview.attendance / club.stadiumCapacity) * 100);

  const facilities: Record<
    FacilityKey,
    {
      name: string;
      level: number;
      maxLevel: number;
      cost: number;
      desc: string;
      bonus: string;
      nextBonus: string;
      color: string;
      icon: React.FC<{ className?: string }>;
    }
  > = {
    stadium: {
      name: 'Ana Stadyum',
      level: stadiumLv,
      maxLevel: 10,
      cost: getStadiumExpandCost(stadiumLv),
      desc: `${club.stadiumName} (${club.stadiumCapacity.toLocaleString('tr-TR')} koltuk). Seviye arttıkça stadyum haritada büyür ve bilet hasılatı artar.`,
      bonus: `Kapasite: ${club.stadiumCapacity.toLocaleString('tr-TR')} koltuk`,
      nextBonus: `+5.000 yeni koltuk ve +%5 doluluk`,
      color: 'text-emerald-400',
      icon: Building2,
    },
    academy: {
      name: 'Altyapı Akademisi',
      level: academyLv,
      maxLevel: 8,
      cost: getFacilityUpgradeCost(academyLv),
      desc: 'Her sezon sonu kadroya katılan 17 yaş genç yeteneklerin başlangıç gücünü ve potansiyelini artırır.',
      bonus: `Genç çıkış gücü: ${Math.min(72, 60 + Math.floor((academyLv - 1) * 1.6))}+`,
      nextBonus: `Daha yüksek potansiyelli altyapı oyuncuları`,
      color: 'text-amber-400',
      icon: GraduationCap,
    },
    medical: {
      name: 'Sağlık Merkezi',
      level: medicalLv,
      maxLevel: 8,
      cost: getFacilityUpgradeCost(medicalLv),
      desc: 'Maçlarda yaşanan sakatlıkların iyileşme süresini kısaltır ve kadronun maçlara hazır çıkmasını sağlar.',
      bonus: medicalLv >= 5 ? 'Sakatlık süresi: -2 hafta' : medicalLv >= 3 ? 'Sakatlık süresi: -1 hafta' : 'Standart tedavi hızı',
      nextBonus: medicalLv + 1 >= 5 ? 'Sakatlıklarda -2 hafta' : 'Sakatlıklarda -1 hafta',
      color: 'text-rose-400',
      icon: HeartPulse,
    },
    training: {
      name: 'Antrenman Tesisleri',
      level: trainingLv,
      maxLevel: 8,
      cost: getFacilityUpgradeCost(trainingLv),
      desc: 'Haftalık antrenmanlardan kazanılan oyuncu gelişim puanını hızlandırır.',
      bonus: `Gelişim hızı: +%${(trainingLv - 1) * 8}`,
      nextBonus: `Gelişim hızı: +%${trainingLv * 8}`,
      color: 'text-blue-400',
      icon: Dumbbell,
    },
  };

  const activeInfo = facilities[selected];
  const ActiveIcon = activeInfo.icon;
  const canAfford = club.budget >= activeInfo.cost;
  const isMax = activeInfo.level >= activeInfo.maxLevel;

  // Dynamic stadium visual footprint scales with level!
  const stadiumScale = 0.84 + Math.min(10, stadiumLv) * 0.032;
  const ringStroke = 5 + stadiumLv * 1.6;

  return (
    <div className="space-y-5">
      {/* Compact Header */}
      <div className="bg-[#121A26] border border-[#243247] rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-white flex items-center gap-2">
            <MapPin className="w-5 h-5 text-emerald-400" />
            Kulüp Yerleşkesi Haritası
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {club.name} · Binalara tıklayarak seviyesini inceleyin ve yükseltin.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs font-mono-num">
          {onRenameClub && (
            <button
              type="button"
              onClick={() => setRenameOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-500/15 hover:bg-amber-500 hover:text-[#0B111A] border border-amber-500/45 text-amber-300 font-sans font-bold text-xs transition-colors cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              Kulüp & Stadyum Adını Değiştir
            </button>
          )}
          <div>
            <span className="text-slate-400 block text-[10px]">Sponsor</span>
            <span className="text-emerald-300 font-bold">{club.sponsorName ?? 'Anadolu Enerji'}</span>
          </div>
          <div className="border-l border-[#243247] pl-3">
            <span className="text-slate-400 block text-[10px]">Haftalık Bakım</span>
            <span className="text-rose-300 font-bold">-{formatTRY(finPreview.maintenanceExpense)}</span>
          </div>
        </div>
      </div>

      {/* Main Split: Interactive 2D Visual Campus Map + Selected Building Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* 2D Top-Down Clickable Campus Map */}
        <div className="lg:col-span-7 bg-[#0E1A16] border border-[#243247] rounded-2xl p-3 sm:p-4 relative overflow-hidden">
          <div className="relative w-full aspect-[16/11] rounded-xl border border-emerald-900/60 overflow-hidden bg-gradient-to-br from-[#10261C] via-[#133022] to-[#0E2119]">
            {/* Campus Roads & Landscaping SVG */}
            <svg viewBox="0 0 800 550" className="w-full h-full">
              {/* Subtle grid / parkland */}
              <defs>
                <pattern id="campusGrass" width="40" height="40" patternUnits="userSpaceOnUse">
                  <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(16,185,129,0.06)" strokeWidth="1" />
                </pattern>
              </defs>
              <rect width="800" height="550" fill="url(#campusGrass)" />

              {/* Paved connecting walkways */}
              <path
                d="M 180 155 L 400 275 L 625 160 M 195 405 L 400 275 L 620 405"
                fill="none"
                stroke="#2D3E52"
                strokeWidth="16"
                strokeLinecap="round"
              />
              <path
                d="M 180 155 L 400 275 L 625 160 M 195 405 L 400 275 L 620 405"
                fill="none"
                stroke="#475569"
                strokeWidth="2"
                strokeDasharray="8 8"
              />

              {/* Decorative trees */}
              {[
                [70, 70], [115, 55], [730, 80], [690, 50], [75, 480], [125, 500],
                [715, 480], [670, 505], [400, 48], [400, 505], [45, 275], [755, 275],
              ].map(([cx, cy], i) => (
                <g key={i}>
                  <circle cx={cx} cy={cy} r="16" fill="#0B3B24" />
                  <circle cx={cx - 3} cy={cy - 3} r="9" fill="#15803D" opacity="0.7" />
                </g>
              ))}

              {/* 1. ANA STADYUM (Center — visibly grows with stadiumLevel!) */}
              <g
                onClick={() => setSelected('stadium')}
                className="cursor-pointer transition-transform duration-300"
                style={{ transform: `translate(400px, 275px) scale(${stadiumScale})` }}
              >
                {/* Outer concrete plaza */}
                <ellipse cx="0" cy="0" rx="138" ry="96" fill={selected === 'stadium' ? '#1E3A2F' : '#1E293B'} stroke={selected === 'stadium' ? '#10B981' : '#334155'} strokeWidth={selected === 'stadium' ? 4 : 2} />
                {/* Multi-tier roof ring growing thicker with level */}
                <ellipse cx="0" cy="0" rx="118" ry="78" fill="#0F172A" stroke={club.primaryColor} strokeWidth={ringStroke} />
                {/* Glowing roof inner accent */}
                <ellipse cx="0" cy="0" rx="100" ry="62" fill="none" stroke="#E2E8F0" strokeWidth="2" strokeOpacity="0.65" />
                {/* Lush Pitch inside */}
                <rect x="-76" y="-44" width="152" height="88" rx="4" fill="#16A34A" />
                <line x1="0" y1="-44" x2="0" y2="44" stroke="rgba(255,255,255,0.75)" strokeWidth="1.5" />
                <circle cx="0" cy="0" r="14" fill="none" stroke="rgba(255,255,255,0.75)" strokeWidth="1.5" />
                {/* Label badge */}
                <rect x="-66" y="64" width="132" height="24" rx="12" fill="#0B111A" stroke="#10B981" strokeWidth="1.5" />
                <text x="0" y="80" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="700">
                  STADYUM · Sv.{stadiumLv}
                </text>
              </g>

              {/* 2. ALTYAPI AKADEMİSİ (Top Left) */}
              <g onClick={() => setSelected('academy')} className="cursor-pointer">
                <rect
                  x="90"
                  y="75"
                  width="175"
                  height="115"
                  rx="16"
                  fill="#172030"
                  stroke={selected === 'academy' ? '#F59E0B' : '#334155'}
                  strokeWidth={selected === 'academy' ? 4 : 2}
                />
                {/* Mini youth pitch + building roof */}
                <rect x="108" y="92" width="76" height="52" rx="4" fill="#15803D" />
                <line x1="146" y1="92" x2="146" y2="144" stroke="rgba(255,255,255,0.6)" strokeWidth="1" />
                <rect x="196" y="92" width="52" height="52" rx="6" fill="#F59E0B" opacity="0.85" />
                <rect x="204" y="102" width="36" height="10" rx="2" fill="#0B111A" opacity="0.4" />
                <rect x="108" y="154" width="140" height="24" rx="12" fill="#0B111A" stroke="#F59E0B" strokeWidth="1.5" />
                <text x="178" y="170" textAnchor="middle" fill="#FEF3C7" fontSize="10.5" fontWeight="700">
                  AKADEMİ · Sv.{academyLv}
                </text>
              </g>

              {/* 3. SAĞLIK MERKEZİ (Top Right) */}
              <g onClick={() => setSelected('medical')} className="cursor-pointer">
                <rect
                  x="535"
                  y="75"
                  width="175"
                  height="115"
                  rx="16"
                  fill="#172030"
                  stroke={selected === 'medical' ? '#FB7185' : '#334155'}
                  strokeWidth={selected === 'medical' ? 4 : 2}
                />
                {/* Modern clinic building with crisp medical cross */}
                <rect x="572" y="92" width="100" height="52" rx="10" fill="#E2E8F0" />
                <rect x="615" y="100" width="14" height="36" rx="2" fill="#E11D48" />
                <rect x="604" y="111" width="36" height="14" rx="2" fill="#E11D48" />
                <rect x="553" y="154" width="140" height="24" rx="12" fill="#0B111A" stroke="#FB7185" strokeWidth="1.5" />
                <text x="623" y="170" textAnchor="middle" fill="#FFE4E6" fontSize="10.5" fontWeight="700">
                  SAĞLIK · Sv.{medicalLv}
                </text>
              </g>

              {/* 4. ANTRENMAN TESİSLERİ (Bottom Right) */}
              <g onClick={() => setSelected('training')} className="cursor-pointer">
                <rect
                  x="535"
                  y="355"
                  width="175"
                  height="120"
                  rx="16"
                  fill="#172030"
                  stroke={selected === 'training' ? '#38BDF8' : '#334155'}
                  strokeWidth={selected === 'training' ? 4 : 2}
                />
                {/* Dual training pitches */}
                <rect x="552" y="372" width="66" height="56" rx="4" fill="#16A34A" />
                <rect x="626" y="372" width="66" height="56" rx="4" fill="#15803D" />
                <line x1="552" y1="400" x2="618" y2="400" stroke="rgba(255,255,255,0.6)" strokeWidth="1" />
                <line x1="626" y1="400" x2="692" y2="400" stroke="rgba(255,255,255,0.6)" strokeWidth="1" />
                <rect x="546" y="438" width="154" height="24" rx="12" fill="#0B111A" stroke="#38BDF8" strokeWidth="1.5" />
                <text x="623" y="454" textAnchor="middle" fill="#E0F2FE" fontSize="10.5" fontWeight="700">
                  ANTRENMAN · Sv.{trainingLv}
                </text>
              </g>

              {/* Bottom Left: Ticket Booth / Fan Plaza Info Node */}
              <g>
                <rect x="90" y="355" width="175" height="120" rx="16" fill="#13202E" stroke="#243247" strokeWidth="2" />
                <text x="178" y="392" textAnchor="middle" fill="#94A3B8" fontSize="10" fontWeight="600">
                  TAHMİNİ TRİBÜN DOLULUĞU
                </text>
                <text x="178" y="424" textAnchor="middle" fill="#34D399" fontSize="26" fontWeight="800">
                  %{fillPct}
                </text>
                <text x="178" y="450" textAnchor="middle" fill="#CBD5E1" fontSize="11" fontWeight="600">
                  {formatTRY(preview.income)} / maç
                </text>
              </g>
            </svg>
          </div>

          {/* Quick Building Switcher Pills for small mobile taps */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3">
            {(Object.keys(facilities) as FacilityKey[]).map((key) => {
              const f = facilities[key];
              const Icon = f.icon;
              const active = selected === key;
              return (
                <button
                  key={key}
                  onClick={() => setSelected(key)}
                  className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-500/20 border-emerald-500 text-white'
                      : 'bg-[#121A26] border-[#243247] text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${f.color}`} />
                  <span className="truncate">{f.name.split(' ')[0]}</span>
                  <span className="font-mono-num text-[10px] opacity-80">Sv.{f.level}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Building Inspector + Ticket Control */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          {/* Active Facility Upgrade Card */}
          <div className="bg-[#121A26] border border-[#243247] rounded-2xl p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-[#182232] border border-[#243247] flex items-center justify-center">
                    <ActiveIcon className={`w-5 h-5 ${activeInfo.color}`} />
                  </div>
                  <div>
                    <h3 className="font-display font-bold text-white text-lg leading-tight">
                      {activeInfo.name}
                    </h3>
                    <div className="text-xs font-mono-num text-slate-400">
                      Seviye {activeInfo.level} / {activeInfo.maxLevel}
                    </div>
                  </div>
                </div>
              </div>

              <div className="w-full h-2 bg-[#0B111A] rounded-full overflow-hidden mb-3">
                <div
                  className="h-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${Math.min(100, (activeInfo.level / activeInfo.maxLevel) * 100)}%` }}
                />
              </div>

              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed mb-4">
                {activeInfo.desc}
              </p>

              <div className="space-y-2 text-xs bg-[#182232] border border-[#243247] rounded-xl p-3.5">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Mevcut Etki</span>
                  <span className="font-semibold text-white text-right">{activeInfo.bonus}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Sonraki Seviye</span>
                  <span className="font-semibold text-emerald-400 text-right">{activeInfo.nextBonus}</span>
                </div>
                <div className="flex justify-between gap-2 pt-2 border-t border-[#243247]">
                  <span className="text-slate-400">Yükseltme Maliyeti</span>
                  <span className="font-mono-num font-bold text-amber-400">{formatTRY(activeInfo.cost)}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Kulüp Bütçesi</span>
                  <span className={`font-mono-num font-bold ${canAfford ? 'text-white' : 'text-rose-400'}`}>
                    {formatTRY(club.budget)}
                  </span>
                </div>
              </div>
            </div>

            <button
              onClick={() => {
                if (selected === 'stadium') onExpandStadium();
                else onUpgradeFacility(selected);
              }}
              disabled={isMax || !canAfford}
              className="mt-4 w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:bg-[#182232] disabled:text-slate-500 disabled:border disabled:border-[#243247] text-[#0B111A] font-bold text-sm transition-colors cursor-pointer"
            >
              <ArrowUpCircle className="w-4 h-4" />
              {isMax
                ? 'Maksimum Seviye'
                : `${activeInfo.name} Yükselt (${formatTRY(activeInfo.cost)})`}
            </button>
          </div>

          {/* Ticket Price & Sponsor Box */}
          <div className="bg-[#121A26] border border-[#243247] rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-white text-sm flex items-center gap-2">
                <Ticket className="w-4 h-4 text-amber-400" />
                Bilet Fiyatı Ayarı
              </h3>
              <span className="font-mono-num text-lg font-bold text-amber-400">
                {formatTRY(club.ticketPrice)}
              </span>
            </div>
            <input
              type="range"
              min={100}
              max={900}
              step={20}
              value={club.ticketPrice}
              onChange={(e) => onChangeTicketPrice(Number(e.target.value))}
              className="w-full accent-emerald-500 cursor-pointer"
            />
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#243247] text-xs">
              <div className="bg-[#182232] rounded-lg p-2.5">
                <div className="text-[10px] text-slate-400 flex items-center gap-1">
                  <Wallet className="w-3 h-3 text-emerald-400" /> Haftalık Sponsor
                </div>
                <div className="font-mono-num font-bold text-emerald-400 mt-0.5">
                  {formatTRY(finPreview.sponsorIncome)}
                </div>
              </div>
              <div className="bg-[#182232] rounded-lg p-2.5">
                <div className="text-[10px] text-slate-400">Forma Satışı (Tahmini)</div>
                <div className="font-mono-num font-bold text-white mt-0.5">
                  {formatTRY(finPreview.jerseyIncome)}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Academy Youth Scout Center (Standard vs Special vs VIP Elite 80+) */}
      {onRunScout && (
        <div className="bg-[#121A26] border border-[#243247] rounded-2xl p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-bold text-white text-base flex items-center gap-2">
                <GraduationCap className="w-5 h-5 text-amber-400" />
                Altyapı Akademisi Scout Merkezi
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Haftalık standart taramaya ek olarak Özel Scout veya VIP Elit Scout ile yıldız adayı keşfedin.
              </p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-lg border text-xs font-mono-num font-bold ${
                squadFull
                  ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                  : 'bg-[#182232] border-[#243247] text-slate-200'
              }`}
            >
              Kadro: {club.players.length} / {maxSquad} {vipActive ? '(VIP)' : ''}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* 1. Standard Free Weekly Scout (55-68 pot) */}
            <div className="bg-[#182232] border border-[#243247] rounded-xl p-4 flex flex-col justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-bold text-emerald-300 uppercase tracking-wider">
                  Standart Haftalık
                </div>
                <div className="font-display text-base font-bold text-white">
                  55 – 68 Potansiyel
                </div>
                <p className="text-[11px] text-slate-400">
                  Her hafta 1 adet ücretsiz altyapı taraması.
                </p>
              </div>
              <button
                type="button"
                disabled={!standardScoutReady || squadFull}
                onClick={() => onRunScout('standard', 'free')}
                className="w-full py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-[#0B111A] font-bold text-xs cursor-pointer"
              >
                {squadFull
                  ? 'Kadro Dolu'
                  : standardScoutReady
                    ? 'Ücretsiz Tara'
                    : 'Bu Hafta Kullanıldı'}
              </button>
            </div>

            {/* 2. Special Scout (15 Diamonds or Watch Ad, 70-84 pot) */}
            <div className="bg-[#182232] border border-sky-500/40 rounded-xl p-4 flex flex-col justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-bold text-sky-300 uppercase tracking-wider inline-flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" /> Özel Scout
                </div>
                <div className="font-display text-base font-bold text-white">
                  70 – 84 Potansiyel
                </div>
                <p className="text-[11px] text-slate-400">
                  Yüksek potansiyelli özel yetenek adayı bulur.
                </p>
              </div>
              {cosmeticAd?.kind === 'scout' ? (
                <div className="text-center text-xs font-bold text-sky-300 py-2">
                  Reklam gösteriliyor... {cosmeticAd.secs} sn
                </div>
              ) : (
                <div className="flex flex-col gap-1.5">
                  <button
                    type="button"
                    disabled={diamonds < 15 || squadFull}
                    onClick={() => onRunScout('special', 'diamonds')}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-45 text-[#0B111A] font-bold text-xs cursor-pointer"
                  >
                    <Gem className="w-3.5 h-3.5" />
                    15 Elmas ile Tara
                  </button>
                  <button
                    type="button"
                    disabled={squadFull}
                    onClick={() => setCosmeticAd({ kind: 'scout', id: 'special', secs: 4 })}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500 hover:text-[#0B111A] disabled:opacity-45 border border-emerald-500/40 text-emerald-300 font-bold text-[11px] cursor-pointer"
                  >
                    <PlayCircle className="w-3.5 h-3.5" />
                    Reklam İzle ile Tara
                  </button>
                </div>
              )}
            </div>

            {/* 3. VIP Elite Scout (Weekly FREE Guaranteed 80+ Potential!) */}
            <div className="bg-gradient-to-br from-amber-500/15 via-[#182232] to-[#121A26] border border-amber-500/50 rounded-xl p-4 flex flex-col justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-bold text-amber-300 uppercase tracking-wider inline-flex items-center gap-1">
                  <Crown className="w-3.5 h-3.5" /> Elit VIP Scout
                </div>
                <div className="font-display text-base font-bold text-white">
                  Garanti 80+ Potansiyel
                </div>
                <p className="text-[11px] text-slate-300">
                  Aylık VIP üyelere haftada 1 ücretsiz yıldız adayı + 30 kadro limiti!
                </p>
              </div>
              {vipActive ? (
                <button
                  type="button"
                  disabled={!vipScoutReady || squadFull}
                  onClick={() => onRunScout('vip', 'vip')}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-[#0B111A] font-bold text-xs cursor-pointer"
                >
                  <Crown className="w-3.5 h-3.5" />
                  {squadFull
                    ? 'Kadro Dolu'
                    : vipScoutReady
                      ? 'Ücretsiz VIP Tara (80+)'
                      : 'Bu Hafta Kullanıldı'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenShop}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-amber-500/20 hover:bg-amber-500 hover:text-[#0B111A] border border-amber-500/50 text-amber-300 font-bold text-xs cursor-pointer"
                >
                  <Crown className="w-3.5 h-3.5" />
                  VIP Ol ve Aç
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Cosmetics Workshop: Custom Crest Shapes & Kit Patterns */}
      {(onSelectOrUnlockCrest || onSelectOrUnlockKit) && (
        <div className="bg-[#121A26] border border-[#243247] rounded-2xl p-4 sm:p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-bold text-white text-base flex items-center gap-2">
                <Palette className="w-5 h-5 text-sky-400" />
                Arma & Forma Atölyesi (Kozmetik Mağaza)
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Standart tasarımlar ücretsizdir; özel tasarımları Elmas veya reklam izleyerek kalıcı açabilirsiniz.
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#182232] border border-[#243247] font-mono-num text-xs font-bold text-sky-300">
              <Gem className="w-3.5 h-3.5 text-sky-400" />
              {diamonds} Elmas
            </div>
          </div>

          {/* Crest Shapes */}
          <div className="space-y-2.5">
            <div className="text-xs font-bold text-slate-300 uppercase tracking-wider">
              Kulüp Arma Şekilleri
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
              {CREST_SHOP_ITEMS.map((item) => {
                const unlocked = item.isFree || unlockedCrests.has(item.id);
                const active = (club.crestShape ?? 'shield') === item.id;
                const isAdHere = cosmeticAd?.kind === 'crest' && cosmeticAd.id === item.id;
                return (
                  <div
                    key={item.id}
                    className={`rounded-xl border p-3 flex flex-col items-center gap-2 text-center ${
                      active
                        ? 'bg-emerald-500/12 border-emerald-500'
                        : 'bg-[#182232] border-[#243247]'
                    }`}
                  >
                    <ClubCrest club={{ ...club, crestShape: item.id }} size={48} />
                    <div className="text-xs font-bold text-white leading-tight">{item.label}</div>
                    {active ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400">
                        <Check className="w-3 h-3" /> Kullanımda
                      </span>
                    ) : unlocked ? (
                      <button
                        type="button"
                        onClick={() => onSelectOrUnlockCrest?.(item.id, 'free')}
                        className="w-full py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500 hover:text-[#0B111A] border border-emerald-500/40 text-emerald-300 text-[11px] font-bold cursor-pointer"
                      >
                        Seç (Ücretsiz)
                      </button>
                    ) : isAdHere ? (
                      <span className="text-[10px] font-bold text-sky-300 py-1">
                        Reklam: {cosmeticAd.secs} sn
                      </span>
                    ) : (
                      <div className="w-full space-y-1">
                        {vipActive ? (
                          <button
                            type="button"
                            onClick={() => onSelectOrUnlockCrest?.(item.id, 'vip')}
                            className="w-full py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0B111A] text-[10px] font-bold cursor-pointer"
                          >
                            VIP Aç
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={diamonds < item.diamondCost}
                              onClick={() => onSelectOrUnlockCrest?.(item.id, 'diamonds')}
                              className="w-full inline-flex items-center justify-center gap-1 py-1 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-45 text-[#0B111A] text-[10px] font-bold cursor-pointer"
                            >
                              <Lock className="w-2.5 h-2.5" /> {item.diamondCost} 💎
                            </button>
                            <button
                              type="button"
                              onClick={() => setCosmeticAd({ kind: 'crest', id: item.id, secs: 4 })}
                              className="w-full py-1 rounded-lg bg-[#121A26] hover:bg-emerald-500/20 border border-[#243247] text-emerald-300 text-[10px] font-semibold cursor-pointer"
                            >
                              Reklam İzle Aç
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Kit Patterns */}
          <div className="space-y-2.5 pt-2 border-t border-[#243247]">
            <div className="text-xs font-bold text-slate-300 uppercase tracking-wider">
              Forma Desenleri
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
              {KIT_SHOP_ITEMS.map((item) => {
                const unlocked = item.isFree || unlockedKits.has(item.id);
                const active = (club.kitPattern ?? 'solid') === item.id;
                const isAdHere = cosmeticAd?.kind === 'kit' && cosmeticAd.id === item.id;
                return (
                  <div
                    key={item.id}
                    className={`rounded-xl border p-3 flex flex-col items-center gap-2 text-center ${
                      active
                        ? 'bg-emerald-500/12 border-emerald-500'
                        : 'bg-[#182232] border-[#243247]'
                    }`}
                  >
                    <KitPreview
                      primaryColor={club.primaryColor}
                      secondaryColor={club.secondaryColor}
                      pattern={item.id}
                      size={48}
                    />
                    <div className="text-xs font-bold text-white leading-tight">{item.label}</div>
                    {active ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400">
                        <Check className="w-3 h-3" /> Kullanımda
                      </span>
                    ) : unlocked ? (
                      <button
                        type="button"
                        onClick={() => onSelectOrUnlockKit?.(item.id, 'free')}
                        className="w-full py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500 hover:text-[#0B111A] border border-emerald-500/40 text-emerald-300 text-[11px] font-bold cursor-pointer"
                      >
                        Seç
                      </button>
                    ) : isAdHere ? (
                      <span className="text-[10px] font-bold text-sky-300 py-1">
                        Reklam: {cosmeticAd.secs} sn
                      </span>
                    ) : (
                      <div className="w-full space-y-1">
                        {vipActive ? (
                          <button
                            type="button"
                            onClick={() => onSelectOrUnlockKit?.(item.id, 'vip')}
                            className="w-full py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0B111A] text-[10px] font-bold cursor-pointer"
                          >
                            VIP Aç
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={diamonds < item.diamondCost}
                              onClick={() => onSelectOrUnlockKit?.(item.id, 'diamonds')}
                              className="w-full inline-flex items-center justify-center gap-1 py-1 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-45 text-[#0B111A] text-[10px] font-bold cursor-pointer"
                            >
                              <Lock className="w-2.5 h-2.5" /> {item.diamondCost} 💎
                            </button>
                            <button
                              type="button"
                              onClick={() => setCosmeticAd({ kind: 'kit', id: item.id, secs: 4 })}
                              className="w-full py-1 rounded-lg bg-[#121A26] hover:bg-emerald-500/20 border border-[#243247] text-emerald-300 text-[10px] font-semibold cursor-pointer"
                            >
                              Reklam İzle Aç
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {onRenameClub && (
        <ClubRenameModal
          open={renameOpen}
          club={club}
          diamonds={diamonds}
          vipActive={vipActive}
          onClose={() => setRenameOpen(false)}
          onConfirmRename={onRenameClub}
        />
      )}
    </div>
  );
};
