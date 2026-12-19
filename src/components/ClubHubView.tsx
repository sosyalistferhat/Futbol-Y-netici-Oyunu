import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Building2,
  Dumbbell,
  Globe2,
  Play,
  Radio,
  Store,
  Trophy,
  Users,
} from 'lucide-react';
import { Club, NavSection } from '../types';
import { getClubRating, sortStandings } from '../utils/engine';
import { ClubCrest } from './ClubCrest';
import { LiveOfferCountdown } from './LiveClock';
import { CampusBuildingId, IsometricBuildingArt } from './IsometricCampusBuildings';

interface ClubHubViewProps {
  state: {
    gameMode?: 'online' | 'career';
    boardConfidence: number;
    marketPlayers: unknown[];
    season: number;
    diamonds?: number;
    vipActive?: boolean;
    standings: Parameters<typeof sortStandings>[0];
  };
  userClub: Club;
  incomingCount: number;
  liveMatchBanner?: {
    matchup: string;
    label: string;
  } | null;
  nextEveningMatchAt: number;
  nextDayMatchAt: number;
  daytimeCompToday: 'cup' | 'champions';
  isLiveWindowOpenGlobal?: boolean;
  isCupLiveWindow?: boolean;
  onWatchLive?: () => void;
  onWatchLiveKind?: (kind: 'league' | 'cup' | 'champions') => void;
  onOpenShop: () => void;
  onNavigate: (section: NavSection) => void;
}

interface MapNodeConfig {
  id: CampusBuildingId;
  section?: NavSection;
  label: string;
  tag?: string;
  tagTone?: 'emerald' | 'amber' | 'rose' | 'sky';
  icon: React.FC<{ className?: string }>;
  isHero?: boolean;
  /** Landscape 1120x660 coords (%) */
  lx: number;
  ly: number;
  /** Portrait 500x780 coords (%) */
  px: number;
  py: number;
}

export const ClubHubView: React.FC<ClubHubViewProps> = ({
  state,
  userClub,
  incomingCount,
  liveMatchBanner = null,
  nextEveningMatchAt,
  nextDayMatchAt,
  daytimeCompToday,
  isLiveWindowOpenGlobal = false,
  isCupLiveWindow = false,
  onWatchLive,
  onWatchLiveKind,
  onOpenShop,
  onNavigate,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [dims, setDims] = useState<{ w: number; h: number }>({ w: 1120, h: 660 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let rafId = 0;
    const update = () => {
      const nextW = el.clientWidth || window.innerWidth || 1120;
      const nextH = el.clientHeight || window.innerHeight || 660;
      setDims((prev) => (prev.w === nextW && prev.h === nextH ? prev : { w: nextW, h: nextH }));
    };
    const scheduleUpdate = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(update);
    };
    update();
    const ro = new ResizeObserver(scheduleUpdate);
    ro.observe(el);
    window.addEventListener('resize', scheduleUpdate);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('resize', scheduleUpdate);
    };
  }, []);

  const isCareer = state.gameMode === 'career';
  const clubRating = getClubRating(userClub);
  const avgFitness = Math.round(
    userClub.players.reduce((s, p) => s + p.fitness, 0) / Math.max(1, userClub.players.length)
  );
  const injuredCount = userClub.players.filter((p) => (p.injuryWeeks ?? 0) > 0).length;
  const sorted = sortStandings(state.standings);
  const leagueRank = Math.max(1, sorted.findIndex((s) => s.clubId === userClub.id) + 1);
  const isLiveNow = Boolean(liveMatchBanner);
  const diamonds = state.diamonds ?? 0;

  // Zoomed-in virtual campus dimensions to trim unused dark outer margins
  // while keeping zero-scroll auto-fit on PC, tablet, and portrait mobile.
  const isPortrait = dims.w < dims.h * 1.05;
  const BASE_W = isPortrait ? 500 : 1120;
  const BASE_H = isPortrait ? 780 : 660;
  const fitScale = Math.min(dims.w / BASE_W, dims.h / BASE_H);

  const nodes: MapNodeConfig[] = [
    // Central Hero Building: Maçlar & Canlı (Stadyum)
    {
      id: 'match',
      section: 'match',
      label: 'Maçlar & Canlı',
      tag: isLiveNow ? 'CANLI İZLE' : isCareer ? 'Kariyer' : 'Stadyum',
      tagTone: isLiveNow ? 'rose' : 'amber',
      icon: isLiveNow ? Radio : Play,
      isHero: true,
      lx: 50,
      ly: 50,
      px: 50,
      py: 50,
    },
    // Surrounding 8 Campus Buildings connected by isometric roads
    {
      id: 'training',
      section: 'training',
      label: 'Antrenman & Sağlık',
      tag: injuredCount > 0 ? `${injuredCount} Sakat` : `%${avgFitness}`,
      tagTone: injuredCount > 0 ? 'rose' : 'emerald',
      icon: Dumbbell,
      lx: 13,
      ly: 24,
      px: 23,
      py: 10.5,
    },
    {
      id: 'transfer',
      section: 'transfer',
      label: 'Transfer Pazarı',
      tag: incomingCount > 0 ? `${incomingCount} Teklif` : `${state.marketPlayers.length} Oyuncu`,
      tagTone: incomingCount > 0 ? 'rose' : 'sky',
      icon: ArrowLeftRight,
      lx: 37,
      ly: 15,
      px: 77,
      py: 10.5,
    },
    {
      id: 'squad',
      section: 'squad',
      label: 'Kadro & Taktik',
      tag: `Güç ${clubRating}`,
      tagTone: 'emerald',
      icon: Users,
      lx: 63,
      ly: 15,
      px: 22,
      py: 29,
    },
    // Mid-Right Building: Kulüp Ana Merkezi (swapped with Maçlar & Canlı)
    {
      id: 'hq',
      section: 'dashboard',
      label: isPortrait ? 'Kulüp Merkezi' : `${userClub.shortName} · Kulüp Ana Merkezi`,
      tag: `Yönetim %${state.boardConfidence}`,
      tagTone: 'amber',
      icon: Trophy,
      lx: 87,
      ly: 24,
      px: 78,
      py: 29,
    },
    {
      id: 'stadium',
      section: 'stadium',
      label: 'Kulüp Yerleşkesi',
      tag: `Lv.${userClub.stadiumLevel}`,
      tagTone: 'amber',
      icon: Building2,
      lx: 13,
      ly: 76,
      px: 22,
      py: 71,
    },
    {
      id: 'league',
      section: 'league',
      label: 'Lig & Kupalar',
      tag: isPortrait ? `${leagueRank}. · 3 Kupa` : `${leagueRank}. Sıra · 3 Turnuva`,
      tagTone: 'emerald',
      icon: Trophy,
      lx: 37,
      ly: 85,
      px: 78,
      py: 71,
    },
    {
      id: 'leaderboard',
      section: 'leaderboard',
      label: 'Sezon & Liderlik',
      tag: `İlk 100 · S${state.season}`,
      tagTone: 'amber',
      icon: Globe2,
      lx: 63,
      ly: 85,
      px: 23,
      py: 89.5,
    },
    {
      id: 'shop',
      label: 'Finans & Mağaza',
      tag: state.vipActive ? `VIP · ${diamonds} Elmas` : `${diamonds} Elmas`,
      tagTone: state.vipActive ? 'amber' : 'sky',
      icon: Store,
      lx: 87,
      ly: 76,
      px: 77,
      py: 89.5,
    },
  ];

  const handleNodeClick = (node: MapNodeConfig) => {
    if (node.id === 'shop') {
      onOpenShop();
      return;
    }
    if (node.id === 'match' && isLiveNow && onWatchLive) {
      onWatchLive();
      return;
    }
    if (node.section) {
      onNavigate(node.section);
    }
  };

  const badgeClass = (tone?: MapNodeConfig['tagTone'], pulse?: boolean) => {
    if (tone === 'rose') {
      return `bg-rose-600 text-white border-rose-300 ${pulse ? 'animate-pulse' : ''}`;
    }
    if (tone === 'sky') return 'bg-sky-900 text-sky-100 border-sky-300';
    if (tone === 'amber') return 'bg-amber-900 text-amber-100 border-amber-300';
    return 'bg-emerald-900 text-emerald-100 border-emerald-300';
  };

  // Crisp campus trees placed cleanly in open turf lanes
  const treeCoords: Array<[number, number]> = isPortrait
    ? [
        [250, 52],
        [40, 212],
        [460, 212],
        [44, 390],
        [456, 390],
        [40, 568],
        [460, 568],
        [250, 728],
      ]
    : [
        [72, 330],
        [1048, 330],
        [560, 76],
        [560, 584],
        [308, 330],
        [812, 330],
      ];

  return (
    <div
      ref={containerRef}
      className="w-full h-full overflow-hidden relative flex items-center justify-center bg-[#0C2B21]"
    >
      {/* Zoomed-In Auto-Fit Isometric Campus Canvas */}
      <div
        style={{
          width: `${BASE_W}px`,
          height: `${BASE_H}px`,
          transform: `scale(${fitScale})`,
          transformOrigin: 'center center',
        }}
        className="relative shrink-0 select-none"
      >
        {/* Sharp-Edge Isometric Campus Turf, Lawns, Asphalt Roads, Roundabout & Trees */}
        <svg
          viewBox={`0 0 ${BASE_W} ${BASE_H}`}
          shapeRendering="geometricPrecision"
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        >
          {/* Crisp Two-Tone Isometric Lawn Base */}
          <rect x="0" y="0" width={BASE_W} height={BASE_H} fill="#0F3528" />
          {isPortrait ? (
            <>
              <polygon
                points="250,12 488,390 250,768 12,390"
                fill="#144735"
                stroke="#34D399"
                strokeOpacity="0.45"
                strokeWidth="2.5"
              />
              <polygon
                points="250,92 430,390 250,688 70,390"
                fill="#195942"
                stroke="#FACC15"
                strokeOpacity="0.32"
                strokeWidth="2"
              />
            </>
          ) : (
            <>
              <polygon
                points="560,16 1100,330 560,644 20,330"
                fill="#144735"
                stroke="#34D399"
                strokeOpacity="0.45"
                strokeWidth="2.5"
              />
              <polygon
                points="560,96 968,330 560,564 152,330"
                fill="#195942"
                stroke="#FACC15"
                strokeOpacity="0.32"
                strokeWidth="2"
              />
            </>
          )}

          {/* Perimeter Ring Road connecting the 8 outer buildings */}
          {(() => {
            const outer = nodes.filter((n) => !n.isHero);
            const ordered = isPortrait
              ? [outer[0], outer[1], outer[3], outer[5], outer[7], outer[6], outer[4], outer[2]]
              : [outer[0], outer[1], outer[2], outer[3], outer[7], outer[6], outer[5], outer[4]];
            const pts = ordered
              .map(
                (n) =>
                  `${((isPortrait ? n.px : n.lx) / 100) * BASE_W},${((isPortrait ? n.py : n.ly) / 100) * BASE_H}`
              )
              .join(' ');
            return (
              <>
                <polygon
                  points={pts}
                  fill="none"
                  stroke="#0F172A"
                  strokeWidth={isPortrait ? 24 : 28}
                  strokeLinejoin="round"
                />
                <polygon
                  points={pts}
                  fill="none"
                  stroke="#334155"
                  strokeWidth={isPortrait ? 18 : 22}
                  strokeLinejoin="round"
                />
                <polygon
                  points={pts}
                  fill="none"
                  stroke="#E2E8F0"
                  strokeWidth="2"
                  strokeDasharray="12 10"
                  strokeLinejoin="round"
                  opacity="0.7"
                />
              </>
            );
          })()}

          {/* Radial Asphalt Roads from Central HQ to Every Building */}
          {nodes
            .filter((n) => !n.isHero)
            .map((n) => {
              const cx = BASE_W / 2;
              const cy = BASE_H / 2;
              const nx = ((isPortrait ? n.px : n.lx) / 100) * BASE_W;
              const ny = ((isPortrait ? n.py : n.ly) / 100) * BASE_H;
              return (
                <g key={`road-${n.id}`}>
                  <line
                    x1={cx}
                    y1={cy}
                    x2={nx}
                    y2={ny}
                    stroke="#0F172A"
                    strokeWidth={isPortrait ? 22 : 26}
                    strokeLinecap="round"
                  />
                  <line
                    x1={cx}
                    y1={cy}
                    x2={nx}
                    y2={ny}
                    stroke="#334155"
                    strokeWidth={isPortrait ? 16 : 20}
                    strokeLinecap="round"
                  />
                  <line
                    x1={cx}
                    y1={cy}
                    x2={nx}
                    y2={ny}
                    stroke="#F8FAFC"
                    strokeWidth="2"
                    strokeDasharray="10 10"
                    strokeLinecap="round"
                    opacity="0.7"
                  />
                </g>
              );
            })}

          {/* Crisp Central Roundabout Boulevard around Central Stadium */}
          <ellipse
            cx={BASE_W / 2}
            cy={BASE_H / 2}
            rx={isPortrait ? 148 : 206}
            ry={isPortrait ? 104 : 132}
            fill="#19523E"
            stroke="#0F172A"
            strokeWidth={isPortrait ? 24 : 28}
          />
          <ellipse
            cx={BASE_W / 2}
            cy={BASE_H / 2}
            rx={isPortrait ? 148 : 206}
            ry={isPortrait ? 104 : 132}
            fill="none"
            stroke="#334155"
            strokeWidth={isPortrait ? 18 : 22}
          />
          <ellipse
            cx={BASE_W / 2}
            cy={BASE_H / 2}
            rx={isPortrait ? 148 : 206}
            ry={isPortrait ? 104 : 132}
            fill="none"
            stroke="#FACC15"
            strokeWidth="2.5"
            strokeDasharray="14 8"
          />

          {/* Sharp-Edged Campus Trees */}
          {treeCoords.map(([tx, ty], idx) => (
            <g key={`tree-${idx}`}>
              <ellipse cx={tx + 3} cy={ty + 8} rx="12" ry="6" fill="#061D15" />
              <circle cx={tx} cy={ty} r="11" fill="#16A34A" stroke="#052E16" strokeWidth="1.8" />
              <circle cx={tx - 3} cy={ty - 3} r="6" fill="#4ADE80" />
            </g>
          ))}
        </svg>

        {/* Interactive ~50% Larger 2.5D Buildings + High-Contrast Bold Labels */}
        {nodes.map((node) => {
          const Icon = node.icon;
          const isHero = Boolean(node.isHero);
          const isLiveStadium = node.id === 'match' && isLiveNow;
          const xPct = isPortrait ? node.px : node.lx;
          const yPct = isPortrait ? node.py : node.ly;

          const buildingW = isHero
            ? isPortrait
              ? 238
              : 336
            : isPortrait
              ? 182
              : 244;
          const buildingH = isHero
            ? isPortrait
              ? 148
              : 214
            : isPortrait
              ? 112
              : 160;

          return (
            <div
              key={node.id}
              style={{
                left: `${xPct}%`,
                top: `${yPct}%`,
                transform: 'translate(-50%, -50%)',
                ...(isHero ? { width: `${buildingW}px`, height: `${buildingH}px` } : {}),
              }}
              className={`absolute flex flex-col items-center ${
                isHero ? 'z-20' : 'z-10 hover:z-30'
              }`}
            >
              <button
                type="button"
                onClick={() => handleNodeClick(node)}
                className={
                  isHero
                    ? 'group relative w-full h-full flex items-center justify-center cursor-pointer focus-visible:outline-none'
                    : 'group flex flex-col items-center cursor-pointer focus-visible:outline-none'
                }
              >
                {/* Crisp, Bold, High-Contrast Label Plate Directly Above Building */}
                {isHero ? (
                  <div
                    style={{ left: '50%', transform: 'translateX(-50%)' }}
                    className="absolute bottom-full mb-0.5 w-max pointer-events-auto"
                  >
                    <div
                      className={`inline-flex items-center gap-1.5 rounded-lg border-2 px-2.5 py-1 transition-transform duration-150 group-hover:scale-105 ${
                        isLiveStadium
                          ? 'bg-[#360C1A] border-rose-300 text-white'
                          : 'bg-[#051811] border-amber-400 text-amber-100'
                      }`}
                    >
                      <Icon
                        className={`shrink-0 ${isPortrait ? 'w-3.5 h-3.5' : 'w-4 h-4'} ${
                          isLiveStadium ? 'text-rose-300' : 'text-amber-300'
                        }`}
                      />
                      <span
                        className={`font-display font-black whitespace-nowrap leading-none tracking-tight ${
                          isPortrait ? 'text-[14px]' : 'text-[16px]'
                        }`}
                      >
                        {node.label}
                      </span>
                      {node.tag && (
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono-num font-extrabold border whitespace-nowrap leading-none ${
                            isPortrait ? 'text-[10.5px]' : 'text-[11.5px]'
                          } ${badgeClass(node.tagTone, isLiveStadium)}`}
                        >
                          {node.tag}
                        </span>
                      )}
                    </div>
                  </div>
                ) : (
                  <div
                    className="mb-0.5 inline-flex items-center gap-1.5 rounded-lg border-2 px-2.5 py-1 transition-transform duration-150 group-hover:scale-105 bg-[#04140F] border-emerald-400 text-white group-hover:border-amber-300"
                  >
                    {node.id === 'hq' ? (
                      <ClubCrest club={userClub} size={isPortrait ? 16 : 18} className="shrink-0" />
                    ) : (
                      <Icon
                        className={`shrink-0 ${isPortrait ? 'w-3.5 h-3.5' : 'w-4 h-4'} text-amber-300`}
                      />
                    )}
                    <span
                      className={`font-display font-black whitespace-nowrap leading-none tracking-tight ${
                        isPortrait ? 'text-[12.5px]' : 'text-[14px]'
                      }`}
                    >
                      {node.label}
                    </span>
                    {node.tag && (
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono-num font-extrabold border whitespace-nowrap leading-none ${
                          isPortrait ? 'text-[10.5px]' : 'text-[11.5px]'
                        } ${badgeClass(node.tagTone, false)}`}
                      >
                        {node.tag}
                      </span>
                    )}
                  </div>
                )}

                {/* Large, Sharp-Edge 2.5D Isometric Building SVG Artwork */}
                <div
                  style={{ width: `${buildingW}px`, height: `${buildingH}px` }}
                  className="relative flex items-center justify-center transition-transform duration-150 group-hover:scale-[1.04] group-active:scale-95"
                >
                  <IsometricBuildingArt
                    id={node.id}
                    club={userClub}
                    isLiveWindow={isLiveNow}
                    className="w-full h-full object-contain"
                  />
                </div>
              </button>

              {/* Center Stadium Countdown & Live Match Badge Directly Below Building */}
              {node.id === 'match' && (
                isLiveStadium && liveMatchBanner ? (
                  <button
                    type="button"
                    onClick={() => onWatchLive?.()}
                    style={{ left: '50%', transform: 'translateX(-50%)' }}
                    className="absolute top-full -mt-1.5 w-max inline-flex items-center justify-center gap-1.5 px-3.5 py-1 rounded-full bg-rose-600 hover:bg-rose-500 border-2 border-white text-white font-extrabold text-[11.5px] sm:text-xs shadow-lg whitespace-nowrap cursor-pointer"
                  >
                    <Radio className="w-3.5 h-3.5 shrink-0" />
                    <span>CANLI İZLE · {liveMatchBanner.matchup}</span>
                  </button>
                ) : (
                  <div
                    style={{ left: '50%', transform: 'translateX(-50%)' }}
                    className="absolute top-full -mt-1.5 w-max inline-flex items-center justify-center gap-1.5 bg-[#04140F]/95 border-2 border-amber-400/80 rounded-xl px-2.5 py-1 shadow-xl whitespace-nowrap"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        isLiveWindowOpenGlobal && onWatchLiveKind
                          ? onWatchLiveKind('league')
                          : onNavigate('league')
                      }
                      className={`px-1.5 py-0.5 rounded-lg text-[10.5px] sm:text-[11.5px] font-mono-num font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        isLiveWindowOpenGlobal
                          ? 'bg-rose-600 text-white'
                          : 'text-slate-100 hover:bg-white/10'
                      }`}
                    >
                      21:00 Lig{' '}
                      <LiveOfferCountdown
                        targetMs={nextEveningMatchAt}
                        zeroLabel="CANLI"
                        className={isLiveWindowOpenGlobal ? 'text-white font-extrabold' : 'text-emerald-300 font-extrabold'}
                      />
                    </button>
                    <span className="text-emerald-500/50 text-xs font-bold shrink-0">|</span>
                    <button
                      type="button"
                      onClick={() =>
                        isCupLiveWindow && onWatchLiveKind
                          ? onWatchLiveKind(daytimeCompToday)
                          : onNavigate(daytimeCompToday === 'champions' ? 'champions' : 'cup')
                      }
                      className={`px-1.5 py-0.5 rounded-lg text-[10.5px] sm:text-[11.5px] font-mono-num font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        isCupLiveWindow
                          ? 'bg-rose-600 text-white'
                          : 'text-slate-100 hover:bg-white/10'
                      }`}
                    >
                      14:00 {daytimeCompToday === 'champions' ? 'ŞL' : 'Kupa'}{' '}
                      <LiveOfferCountdown
                        targetMs={nextDayMatchAt}
                        zeroLabel="CANLI"
                        className={isCupLiveWindow ? 'text-white font-extrabold' : 'text-amber-300 font-extrabold'}
                      />
                    </button>
                  </div>
                )
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
