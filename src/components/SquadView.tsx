import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Bandage,
  Ban,
  Info,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Users,
} from 'lucide-react';
import { Club, Player, TacticPresetId } from '../types';
import {
  FORMATIONS,
  POSITION_BADGE_CLASSES,
  TACTIC_PRESET_MAP,
  TACTIC_PRESETS,
} from '../data/clubs';
import { getBench, getClubRating, getPlayerInjuryHours, getStarters, isPlayerUnavailable } from '../utils/engine';
import { InspectablePlayer, PlayerDetailPopover } from './PlayerDetailPopover';
import { RecoverySupportBar } from './RecoverySupportBar';

interface SquadViewProps {
  club: Club;
  diamonds?: number;
  vipActive?: boolean;
  adCooldownUntil?: number;
  lastNaturalRegenAt?: number;
  onSelectTacticPreset: (presetId: TacticPresetId) => void;
  onUpdatePlayerPosition: (playerId: string, x: number, y: number) => void;
  onResetCustomPositions: () => void;
  onSwapPlayers: (playerAId: string, playerBId: string) => void;
  onAutoFixLineup: () => void;
  onHealPlayer?: (playerId: string, payment: 'diamonds' | 'ad' | 'vip') => void;
  onTrainPlayer?: (playerId: string) => void;
  onRenewContract?: (playerId: string) => void;
  onListForTransfer?: (playerId: string, askingPrice: number) => void;
  onTerminateContract?: (playerId: string) => void;
  onOpenTransfer?: () => void;
  onClaimAdRecovery?: () => void;
  onSpendFullEnergy?: () => void;
  onSpendHealAllInjuries?: () => void;
}

export const SquadView: React.FC<SquadViewProps> = ({
  club,
  diamonds = 0,
  vipActive = false,
  adCooldownUntil = 0,
  lastNaturalRegenAt,
  onSelectTacticPreset,
  onUpdatePlayerPosition,
  onResetCustomPositions,
  onSwapPlayers,
  onAutoFixLineup,
  onHealPlayer,
  onTrainPlayer,
  onRenewContract,
  onListForTransfer,
  onTerminateContract,
  onOpenTransfer,
  onClaimAdRecovery,
  onSpendFullEnergy,
  onSpendHealAllInjuries,
}) => {
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [inspectPlayer, setInspectPlayer] = useState<InspectablePlayer | null>(null);
  const [mobileTab, setMobileTab] = useState<'pitch' | 'starters' | 'bench'>('pitch');
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragCoords, setDragCoords] = useState<{ x: number; y: number } | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const pitchRef = useRef<HTMLDivElement | null>(null);

  const activePreset = TACTIC_PRESET_MAP[club.tacticPreset] ?? TACTIC_PRESET_MAP.dengeli;
  const starters = useMemo(() => getStarters(club), [club]);
  const bench = useMemo(() => getBench(club), [club]);
  const slots = FORMATIONS[club.formation] ?? FORMATIONS['4-3-3'];
  const avgRating = getClubRating(club);
  const selectedPlayer = club.players.find((p) => p.id === selectedPlayerId) ?? null;
  const customCount = Object.keys(club.customPositions ?? {}).length;
  const unavailableStarters = starters.filter(isPlayerUnavailable);

  const openDetail = (p: Player, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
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

  const handlePlayerClick = (playerId: string) => {
    if (!selectedPlayerId) {
      setSelectedPlayerId(playerId);
      return;
    }
    if (selectedPlayerId === playerId) {
      setSelectedPlayerId(null);
      return;
    }
    onSwapPlayers(selectedPlayerId, playerId);
    setSelectedPlayerId(null);
  };

  // Convert pointer position inside vertical 2D pitch (own goal at bottom, attack up)
  // to normalized engine coords (own goal at x=0, attack x=1, y=0.08..0.92 left-to-right)
  const pointerToOwnCoords = (clientX: number, clientY: number) => {
    const rect = pitchRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 0.25, y: 0.5 };
    const nx = Math.max(0.08, Math.min(0.92, (clientX - rect.left) / rect.width));
    const ny = Math.max(0.06, Math.min(0.94, (clientY - rect.top) / rect.height));
    return {
      x: Number((1 - ny).toFixed(3)),
      y: Number(nx.toFixed(3)),
    };
  };

  const handleTokenPointerDown = (e: React.PointerEvent, playerId: string) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragStartRef.current = { x: e.clientX, y: e.clientY, moved: false };
    setDraggingId(playerId);
    setDragCoords(pointerToOwnCoords(e.clientX, e.clientY));
  };

  const handleTokenPointerMove = (e: React.PointerEvent) => {
    if (!draggingId || !dragStartRef.current) return;
    const dist = Math.hypot(e.clientX - dragStartRef.current.x, e.clientY - dragStartRef.current.y);
    if (dist > 6) dragStartRef.current.moved = true;
    setDragCoords(pointerToOwnCoords(e.clientX, e.clientY));
  };

  const handleTokenPointerUp = (e: React.PointerEvent, playerId: string) => {
    if (!draggingId) return;
    const moved = dragStartRef.current?.moved ?? false;
    const finalCoords = pointerToOwnCoords(e.clientX, e.clientY);
    dragStartRef.current = null;
    setDraggingId(null);
    setDragCoords(null);
    if (moved) {
      onUpdatePlayerPosition(playerId, finalCoords.x, finalCoords.y);
    } else {
      handlePlayerClick(playerId);
    }
  };

  const renderPlayerRow = (p: Player, label: string, isStarter: boolean) => {
    const isSelected = selectedPlayerId === p.id;
    const injured = (p.injuryWeeks ?? 0) > 0;
    const suspended = (p.suspendedMatches ?? 0) > 0;
    const tired = p.fitness < 70;

    return (
      <div
        key={p.id}
        onClick={() => handlePlayerClick(p.id)}
        className={`w-full text-left flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border transition-colors cursor-pointer ${
          isSelected
            ? 'bg-amber-500/20 border-amber-400'
            : injured || suspended
              ? 'bg-rose-500/10 border-rose-500/35 hover:border-rose-400'
              : 'bg-[#182232] border-[#243247] hover:border-emerald-500/50'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span
            className={`px-1.5 py-0.5 rounded text-[9px] font-bold shrink-0 ${POSITION_BADGE_CLASSES[p.group]}`}
          >
            {label}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1 min-w-0">
              <button
                type="button"
                onClick={(e) => openDetail(p, e)}
                className="text-xs font-semibold text-white hover:text-emerald-300 truncate text-left cursor-pointer underline-offset-2 hover:underline"
                title="Oyuncu detaylarını gör"
              >
                {p.name}
              </button>
              {p.isRegen && <Sparkles className="w-3 h-3 text-amber-300 shrink-0" />}
            </div>
            <div className="flex items-center gap-1.5 text-[10px] font-mono-num text-slate-400">
              <span>{p.age}y</span>
              <span className={tired ? 'text-rose-400 font-bold' : p.fitness < 82 ? 'text-amber-300' : 'text-emerald-300'}>
                %{p.fitness}
              </span>
              {(p.yellowCards ?? 0) > 0 && (
                <span className="text-amber-400" title="Sarı kart">
                  ■{p.yellowCards}
                </span>
              )}
              {injured && (
                <button
                  type="button"
                  onClick={(e) => openDetail(p, e)}
                  title="10 Elmas veya 1 Reklam ile Hemen İyileştir"
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-500/45 text-rose-300 hover:bg-rose-500/35 font-bold cursor-pointer"
                >
                  <Bandage className="w-2.5 h-2.5" />
                  {p.injuryWeeks}h · İyileştir
                </button>
              )}
              {suspended && (
                <span className="inline-flex items-center gap-0.5 text-rose-400 font-bold">
                  <Ban className="w-2.5 h-2.5" />
                  {p.suspendedMatches}m
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 font-mono-num">
          <button
            type="button"
            onClick={(e) => openDetail(p, e)}
            title="Oyuncu Bilgi Kartı"
            className="p-1 rounded hover:bg-[#243247] text-slate-400 hover:text-emerald-300 cursor-pointer"
          >
            <Info className="w-3.5 h-3.5" />
          </button>
          <div className="text-right leading-tight">
            <div className={`text-xs font-bold ${isStarter ? 'text-emerald-400' : 'text-slate-100'}`}>
              {p.rating}
            </div>
            <div className="text-[9px] text-slate-500">/{p.potential}</div>
          </div>
          {isSelected ? (
            <ArrowLeftRight className="w-3.5 h-3.5 text-amber-300" />
          ) : selectedPlayer ? (
            <span className="text-[9px] font-bold text-emerald-300 px-1 py-0.5 rounded bg-emerald-500/15">
              Al
            </span>
          ) : null}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-3 flex-1 min-h-[calc(100dvh-4.5rem)] lg:h-[calc(100dvh-5.5rem)] flex flex-col min-w-0">
      {/* Compact Header Strip */}
      <div className="bg-[#121A26] border border-[#243247] rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <Users className="w-5 h-5 text-emerald-400 shrink-0" />
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold text-white leading-tight truncate">
              Kadro & Taktik Tahtası
            </h2>
            <p className="text-[11px] text-slate-400 font-mono-num">
              {club.players.length} Oyuncu · İlk 11 Gücü:{' '}
              <span className="text-emerald-400 font-bold">{avgRating}</span> · {activePreset.name}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {unavailableStarters.length > 0 && (
            <button
              onClick={onAutoFixLineup}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/50 text-[11px] font-semibold text-rose-200 cursor-pointer"
            >
              <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
              {unavailableStarters.length} Eksik · Oto Değiştir
            </button>
          )}
          {customCount > 0 && (
            <button
              onClick={onResetCustomPositions}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#182232] hover:bg-[#243247] border border-[#243247] text-[11px] font-semibold text-amber-300 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Dizilişi Sıfırla ({customCount})
            </button>
          )}
        </div>
      </div>

      {/* Recovery & Hourly Regen Bar */}
      {onClaimAdRecovery && onSpendFullEnergy && onSpendHealAllInjuries && (
        <div className="shrink-0">
          <RecoverySupportBar
            club={club}
            diamonds={diamonds}
            vipActive={vipActive}
            adCooldownUntil={adCooldownUntil}
            lastNaturalRegenAt={lastNaturalRegenAt}
            compact
            onClaimAdRecovery={onClaimAdRecovery}
            onSpendFullEnergy={onSpendFullEnergy}
            onSpendHealAllInjuries={onSpendHealAllInjuries}
          />
        </div>
      )}

      {/* Swap notice bar */}
      {selectedPlayer && (
        <div className="bg-amber-500/15 border border-amber-500/45 rounded-lg px-3 py-2 flex items-center justify-between gap-2 text-xs text-amber-100 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <ArrowLeftRight className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="truncate">
              <strong>{selectedPlayer.name}</strong> seçildi. Yer değiştirmek için başka bir oyuncuya dokunun.
            </span>
          </div>
          <button
            onClick={() => setSelectedPlayerId(null)}
            className="text-[11px] font-bold text-amber-300 hover:text-white shrink-0 cursor-pointer"
          >
            Vazgeç
          </button>
        </div>
      )}

      {/* Mobile Tab Switcher */}
      <div className="grid grid-cols-3 gap-1 bg-[#121A26] border border-[#243247] rounded-xl p-1 lg:hidden shrink-0">
        {([
          { id: 'pitch', label: 'Dikey Saha' },
          { id: 'starters', label: `İlk 11 (${starters.length})` },
          { id: 'bench', label: `Yedek (${bench.length})` },
        ] as const).map((tab) => (
          <button
            key={tab.id}
            onClick={() => setMobileTab(tab.id)}
            className={`py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              mobileTab === tab.id ? 'bg-emerald-500 text-[#0B111A]' : 'text-slate-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Main 2-Column Workspace */}
      <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-12 gap-3.5">
        {/* LEFT COLUMN: 5 Tactic Presets + Full-Height VERTICAL Pitch */}
        <div
          className={`lg:col-span-5 flex-1 flex flex-col gap-2.5 min-h-0 ${
            mobileTab !== 'pitch' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="bg-[#121A26] border border-[#243247] rounded-xl p-2 shrink-0">
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
              {TACTIC_PRESETS.map((preset) => {
                const active = club.tacticPreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    onClick={() => onSelectTacticPreset(preset.id)}
                    title={preset.description}
                    className={`px-1.5 py-1.5 rounded-lg border text-center transition-colors cursor-pointer ${
                      active
                        ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                        : 'bg-[#182232] border-[#243247] text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <div className="text-[10px] font-bold leading-tight truncate">{preset.shortName}</div>
                    <div className="text-[9px] font-mono-num opacity-75">{preset.formation}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Full-Column VERTICAL (Portrait) Tactical Pitch — Zero empty bottom space */}
          <div className="flex-1 min-h-[420px] lg:min-h-0 bg-[#121A26] border border-[#243247] rounded-xl p-2.5 flex flex-col">
            <div
              ref={pitchRef}
              className="relative flex-1 w-full h-full rounded-xl border-2 border-emerald-200/50 overflow-hidden select-none touch-none"
              style={{
                background:
                  'repeating-linear-gradient(to bottom, #166534 0%, #166534 10%, #15803d 10%, #15803d 20%)',
              }}
            >
              {/* Crisp Vertical SVG Pitch Markings */}
              <svg
                className="absolute inset-0 w-full h-full pointer-events-none"
                viewBox="0 0 100 160"
                preserveAspectRatio="none"
              >
                <rect x="2.5" y="2.5" width="95" height="155" fill="none" stroke="rgba(255,255,255,0.58)" strokeWidth="0.65" />
                <line x1="2.5" y1="80" x2="97.5" y2="80" stroke="rgba(255,255,255,0.58)" strokeWidth="0.65" />
                <circle cx="50" cy="80" r="14" fill="none" stroke="rgba(255,255,255,0.58)" strokeWidth="0.65" />
                <circle cx="50" cy="80" r="1.2" fill="rgba(255,255,255,0.85)" />
                {/* Opponent Goal Penalty Box (TOP) */}
                <rect x="20" y="2.5" width="60" height="24" fill="none" stroke="rgba(255,255,255,0.58)" strokeWidth="0.65" />
                <rect x="35" y="2.5" width="30" height="8.5" fill="none" stroke="rgba(255,255,255,0.58)" strokeWidth="0.65" />
                <circle cx="50" cy="19" r="0.9" fill="rgba(255,255,255,0.75)" />
                {/* Own Goal Penalty Box (BOTTOM) */}
                <rect x="20" y="133.5" width="60" height="24" fill="none" stroke="rgba(255,255,255,0.58)" strokeWidth="0.65" />
                <rect x="35" y="149" width="30" height="8.5" fill="none" stroke="rgba(255,255,255,0.58)" strokeWidth="0.65" />
                <circle cx="50" cy="141" r="0.9" fill="rgba(255,255,255,0.75)" />
              </svg>

              {/* Subtle direction tags */}
              <div className="absolute top-1.5 left-1/2 -translate-x-1/2 text-[9px] font-bold uppercase tracking-widest text-white/45 pointer-events-none">
                Hücum ▲
              </div>
              <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 text-[9px] font-bold uppercase tracking-widest text-white/45 pointer-events-none">
                Kendi Kalesi
              </div>

              {/* Draggable Player Tokens — Using balanced vertical tx/ty coordinates! */}
              {starters.slice(0, 11).map((p, idx) => {
                const slot = slots[idx] ?? slots[slots.length - 1];
                const custom = club.customPositions?.[p.id];
                const isDragging = draggingId === p.id && dragCoords;

                // Map slot.ty (0.16 FWD top .. 0.92 GK bottom) cleanly across the full vertical pitch!
                // When custom position exists (stored as ownX 0..1 bottom->top, ownY 0..1 left->right), convert smoothly.
                const rawLeft = isDragging
                  ? dragCoords.y * 100
                  : custom
                    ? custom.y * 100
                    : slot.tx * 100;
                const rawTop = isDragging
                  ? (1 - dragCoords.x) * 100
                  : custom
                    ? (1 - custom.x) * 100
                    : slot.ty * 100;

                // Keep wingers comfortably inside pitch edges so names never clip
                const leftPct = Math.max(11, Math.min(89, rawLeft));
                const topPct = Math.max(8, Math.min(91, rawTop));

                const isSelected = selectedPlayerId === p.id;
                const unavail = isPlayerUnavailable(p);
                const tired = p.fitness < 70;
                const shortLast = p.name.split(' ').slice(-1)[0].slice(0, 11);

                // Edge-aware label anchoring so right-wing & left-wing names never overflow!
                const labelAlignClass =
                  leftPct <= 22
                    ? 'left-0'
                    : leftPct >= 78
                      ? 'right-0'
                      : 'left-1/2 -translate-x-1/2';

                return (
                  <div
                    key={p.id}
                    onPointerDown={(e) => handleTokenPointerDown(e, p.id)}
                    onPointerMove={handleTokenPointerMove}
                    onPointerUp={(e) => handleTokenPointerUp(e, p.id)}
                    onPointerCancel={(e) => handleTokenPointerUp(e, p.id)}
                    style={{
                      left: `${leftPct}%`,
                      top: `${topPct}%`,
                      transform: 'translate(-50%, -50%)',
                    }}
                    className={`absolute cursor-grab active:cursor-grabbing ${
                      isDragging ? 'z-30 scale-110' : isSelected ? 'z-20 scale-105' : 'z-10'
                    }`}
                  >
                    <div
                      className={`relative w-9 h-9 rounded-full flex items-center justify-center font-mono-num text-xs font-extrabold shadow-lg border-2 ${
                        isSelected
                          ? 'ring-2 ring-amber-300 border-white'
                          : unavail
                            ? 'border-rose-400 ring-2 ring-rose-500/60'
                            : 'border-white/90'
                      }`}
                      style={{
                        backgroundColor: p.group === 'GK' ? '#D97706' : club.primaryColor,
                        color: p.group === 'GK' ? '#FFFFFF' : club.secondaryColor,
                      }}
                    >
                      {p.rating}
                      {unavail && (
                        <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white flex items-center justify-center border border-white">
                          <ShieldAlert className="w-2.5 h-2.5" />
                        </span>
                      )}
                      {!unavail && tired && (
                        <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-amber-400 border border-[#0B111A]" />
                      )}
                    </div>
                    <div
                      className={`absolute top-full mt-0.5 ${labelAlignClass} px-1.5 py-0.5 rounded bg-[#0B111A]/90 text-[9px] font-semibold text-white whitespace-nowrap shadow border border-white/10 pointer-events-none`}
                    >
                      <span className="text-emerald-300 mr-0.5">{slot.label}</span>
                      {shortLast}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400 shrink-0">
              <span>Sürükle: konum · İsim: detay kartı · Satır: takas</span>
              <span className="font-mono-num font-bold text-slate-300">{club.formation}</span>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Side-by-Side İlk 11 & Yedekler */}
        <div
          className={`lg:col-span-7 flex-1 grid grid-cols-1 lg:grid-cols-2 gap-3 min-h-0 ${
            mobileTab === 'pitch' ? 'hidden lg:grid' : 'grid'
          }`}
        >
          <div
            className={`bg-[#121A26] border border-[#243247] rounded-xl flex-1 flex flex-col min-h-0 overflow-hidden ${
              mobileTab === 'bench' ? 'hidden lg:flex' : 'flex'
            }`}
          >
            <div className="px-3 py-2 border-b border-[#243247] flex items-center justify-between shrink-0 bg-[#182232]/60">
              <h3 className="font-display font-bold text-white text-xs sm:text-sm">İlk 11</h3>
              <span className="text-[10px] font-mono-num text-emerald-400">Ort {avgRating}</span>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
              {starters.map((p, idx) => renderPlayerRow(p, slots[idx]?.label ?? p.position, true))}
            </div>
          </div>

          <div
            className={`bg-[#121A26] border border-[#243247] rounded-xl flex-1 flex flex-col min-h-0 overflow-hidden ${
              mobileTab === 'starters' ? 'hidden lg:flex' : 'flex'
            }`}
          >
            <div className="px-3 py-2 border-b border-[#243247] flex items-center justify-between shrink-0 bg-[#182232]/60">
              <h3 className="font-display font-bold text-white text-xs sm:text-sm">Yedekler</h3>
              <span className="text-[10px] font-mono-num text-slate-400">{bench.length} Oyuncu</span>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
              {bench.map((p) => renderPlayerRow(p, p.position, false))}
            </div>
          </div>
        </div>
      </div>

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
                };
              })()
            : null
        }
        diamonds={diamonds}
        vipActive={vipActive}
        isUserPlayer
        squadCount={club.players.length}
        onHealPlayer={onHealPlayer}
        onTrainPlayer={onTrainPlayer}
        onRenewContract={onRenewContract}
        onListForTransfer={onListForTransfer}
        onTerminateContract={onTerminateContract}
        onOpenTransfer={onOpenTransfer}
        onClose={() => setInspectPlayer(null)}
      />
    </div>
  );
};
