import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  FastForward,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Club, MatchEvent, OnlineMatchReplay, WeatherMode } from '../types';
import {
  playCrowdGasp,
  playCrowdSwell,
  playGoalCheer,
  playKick,
  playPostHit,
  playSaveSound,
  playWhistle,
  startCrowdAmbience,
  stopAllAmbience,
} from '../utils/audio';
import { buildClubAwayKit, colorDistance } from '../utils/kits';
import { getStarters } from '../utils/engine';
import {
  Pitch3DLiveState,
  Pitch3DPlayerEntry,
  Pitch3DScene,
} from './Pitch3DScene';

interface Live2DMatchViewerProps {
  replay: OnlineMatchReplay;
  mode: 'live' | 'highlights' | 'summary';
  soundMuted: boolean;
  onToggleMute: () => void;
  onFinishLive?: () => void;
  onClose: () => void;
  /** Optional real club records for exact kits, squad names, and stadium atmosphere */
  homeClub?: Club;
  awayClub?: Club;
}

interface SimNode {
  playerId: string;
  name: string;
  shirtNumber: number;
  team: 'home' | 'away';
  isGK: boolean;
  slotIdx: number;
  baseX: number;
  baseY: number;
  x: number;
  y: number;
  role: 'gk' | 'def' | 'mid' | 'fwd';
  stamina: number;
  yellowCards: number;
  sentOff: boolean;
}

const HOME_FORMATION: Array<{ x: number; y: number; role: SimNode['role']; num: number }> = [
  { x: 0.055, y: 0.5, role: 'gk', num: 1 },
  { x: 0.2, y: 0.16, role: 'def', num: 2 },
  { x: 0.18, y: 0.39, role: 'def', num: 4 },
  { x: 0.18, y: 0.61, role: 'def', num: 5 },
  { x: 0.2, y: 0.84, role: 'def', num: 3 },
  { x: 0.38, y: 0.22, role: 'mid', num: 8 },
  { x: 0.35, y: 0.5, role: 'mid', num: 6 },
  { x: 0.38, y: 0.78, role: 'mid', num: 10 },
  { x: 0.56, y: 0.2, role: 'fwd', num: 7 },
  { x: 0.62, y: 0.5, role: 'fwd', num: 9 },
  { x: 0.56, y: 0.8, role: 'fwd', num: 11 },
];

const FALLBACK_NAMES_HOME = [
  'K. Yılmaz',
  'M. Çelik',
  'A. Demir',
  'S. Kaya',
  'E. Şahin',
  'O. Aydın',
  'H. Yıldız',
  'B. Öztürk',
  'Y. Arslan',
  'K. Aksoy',
  'F. Koç',
];

const FALLBACK_NAMES_AWAY = [
  'L. Silva',
  'D. Costa',
  'R. Santos',
  'T. Martins',
  'P. Alves',
  'J. Mendes',
  'N. Oliveira',
  'A. Sousa',
  'G. Rocha',
  'M. Lopes',
  'V. Pereira',
];

// Full 90-minute match in ~3.5 real minutes (210s) at 1x speed
const LIVE_TOTAL_SECONDS_1X = 210;
const HIGHLIGHT_DURATION_SEC = 4.2;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function makeSyntheticClub(
  id: string,
  name: string,
  shortCode: string,
  primaryColor: string,
  secondaryColor: string,
  accentColor: string,
  stadiumName: string
): Club {
  return {
    id,
    name,
    shortName: name,
    shortCode,
    city: '',
    primaryColor,
    secondaryColor,
    accentColor,
    crestStyle: 'shield',
    budget: 0,
    reputation: 70,
    stadiumName,
    stadiumCapacity: 32000,
    stadiumLevel: 2,
    ticketPrice: 100,
    formation: '4-3-3',
    tacticPreset: 'dengeli',
    customPositions: {},
    players: [],
  };
}

function extractActorName(ev: MatchEvent): string | undefined {
  if (ev.playerName && ev.playerName.trim()) return ev.playerName.trim();
  const match = ev.text.match(/#\d+\s+([A-ZÇĞİÖŞÜa-zçğıöşü]+(?:\s+[A-ZÇĞİÖŞÜa-zçğıöşü.]+)?)/);
  return match?.[1];
}

export const Live2DMatchViewer: React.FC<Live2DMatchViewerProps> = ({
  replay,
  mode,
  soundMuted,
  onToggleMute,
  onFinishLive,
  onClose,
  homeClub,
  awayClub,
}) => {
  const [activeMode, setActiveMode] = useState<'live' | 'highlights' | 'summary'>(mode);
  const [playing, setPlaying] = useState(mode !== 'summary');
  const [speed, setSpeed] = useState<1 | 2 | 4>(1);
  const [currentMinute, setCurrentMinute] = useState(mode === 'summary' ? 90 : 0);
  const [homeScore, setHomeScore] = useState(mode === 'summary' ? replay.homeGoals : 0);
  const [awayScore, setAwayScore] = useState(mode === 'summary' ? replay.awayGoals : 0);
  const [feed, setFeed] = useState<MatchEvent[]>(mode === 'summary' ? replay.events : []);
  const [goalFlash, setGoalFlash] = useState<string | null>(null);
  const [finished, setFinished] = useState(mode === 'summary');
  const [highlightIdx, setHighlightIdx] = useState(0);

  const effectiveAwayColor = useMemo(() => {
    if (colorDistance(replay.homeColor, replay.awayColor) >= 115) return replay.awayColor;
    return buildClubAwayKit(replay.awayColor, replay.homeColor).primary;
  }, [replay.homeColor, replay.awayColor]);

  const resolvedHomeClub = useMemo<Club>(() => {
    if (homeClub) return homeClub;
    return makeSyntheticClub(
      replay.homeClubId,
      replay.homeName,
      replay.homeCode,
      replay.homeColor,
      '#FFFFFF',
      '#F59E0B',
      `${replay.homeName} Stadyumu`
    );
  }, [homeClub, replay.homeClubId, replay.homeName, replay.homeCode, replay.homeColor]);

  const resolvedAwayClub = useMemo<Club>(() => {
    if (awayClub) return awayClub;
    return makeSyntheticClub(
      replay.awayClubId,
      replay.awayName,
      replay.awayCode,
      effectiveAwayColor,
      '#FFFFFF',
      '#38BDF8',
      `${replay.awayName} Stadyumu`
    );
  }, [awayClub, replay.awayClubId, replay.awayName, replay.awayCode, effectiveAwayColor]);

  const weatherMode: WeatherMode = useMemo(() => {
    if (replay.competition === 'champions' || replay.competition === 'league') return 'night';
    return 'day';
  }, [replay.competition]);

  // Aggregate summary stats (with clean fallbacks derived from events for older saved replays)
  const summaryData = useMemo(() => {
    const yellowsHome =
      replay.stats?.homeYellows ??
      replay.events.filter((e) => e.type === 'yellow' && e.clubId === replay.homeClubId).length;
    const yellowsAway =
      replay.stats?.awayYellows ??
      replay.events.filter((e) => e.type === 'yellow' && e.clubId === replay.awayClubId).length;
    const redsHome =
      replay.stats?.homeReds ??
      replay.events.filter((e) => e.type === 'red' && e.clubId === replay.homeClubId).length;
    const redsAway =
      replay.stats?.awayReds ??
      replay.events.filter((e) => e.type === 'red' && e.clubId === replay.awayClubId).length;
    const shotEvHome = replay.events.filter(
      (e) =>
        e.clubId === replay.homeClubId &&
        (e.type === 'goal' || e.type === 'save' || e.type === 'post' || e.type === 'chance')
    ).length;
    const shotEvAway = replay.events.filter(
      (e) =>
        e.clubId === replay.awayClubId &&
        (e.type === 'goal' || e.type === 'save' || e.type === 'post' || e.type === 'chance')
    ).length;
    const homeShots = replay.stats?.homeShots ?? Math.max(replay.homeGoals, shotEvHome);
    const awayShots = replay.stats?.awayShots ?? Math.max(replay.awayGoals, shotEvAway);
    const homeOnTarget =
      replay.stats?.homeOnTarget ??
      Math.min(
        homeShots,
        replay.homeGoals +
          Math.max(0, replay.events.filter((e) => e.clubId === replay.homeClubId && e.type === 'save').length)
      );
    const awayOnTarget =
      replay.stats?.awayOnTarget ??
      Math.min(
        awayShots,
        replay.awayGoals +
          Math.max(0, replay.events.filter((e) => e.clubId === replay.awayClubId && e.type === 'save').length)
      );
    const homeCorners =
      replay.stats?.homeCorners ??
      replay.events.filter((e) => e.type === 'corner' && e.clubId === replay.homeClubId).length;
    const awayCorners =
      replay.stats?.awayCorners ??
      replay.events.filter((e) => e.type === 'corner' && e.clubId === replay.awayClubId).length;
    const homePossession = replay.stats?.homePossession ?? 50;
    const awayPossession = replay.stats?.awayPossession ?? 100 - homePossession;
    const cardEvents = replay.events
      .filter((e) => e.type === 'yellow' || e.type === 'red')
      .sort((a, b) => a.minute - b.minute);
    const goalEvents = replay.events
      .filter((e) => e.type === 'goal')
      .sort((a, b) => a.minute - b.minute);
    return {
      homeShots,
      awayShots,
      homeOnTarget,
      awayOnTarget,
      homeCorners,
      awayCorners,
      homePossession,
      awayPossession,
      yellowsHome,
      yellowsAway,
      redsHome,
      redsAway,
      cardEvents,
      goalEvents,
    };
  }, [replay]);

  // Build ordered key moments for highlight replay (ensure at least 1 summary event)
  const highlights = useMemo<MatchEvent[]>(() => {
    const filtered = replay.events
      .filter(
        (e) =>
          e.type === 'goal' ||
          e.type === 'post' ||
          e.type === 'save' ||
          e.type === 'chance' ||
          e.type === 'yellow' ||
          e.type === 'red'
      )
      .sort((a, b) => a.minute - b.minute);
    if (filtered.length > 0) return filtered;
    return [
      {
        minute: 90,
        type: 'whistle',
        clubId: replay.homeClubId,
        text: `Maç Sonu: ${replay.homeName} ${replay.homeGoals} - ${replay.awayGoals} ${replay.awayName}`,
      },
    ];
  }, [replay]);

  const sortedEvents = useMemo(
    () => [...replay.events].sort((a, b) => a.minute - b.minute),
    [replay.events]
  );

  // Build 22 named 3D player nodes from real starters (or realistic fallback names including replay scorers)
  const buildInitialNodes = useMemo(() => {
    return (): SimNode[] => {
      const hStarters = homeClub ? getStarters(homeClub).slice(0, 11) : [];
      const aStarters = awayClub ? getStarters(awayClub).slice(0, 11) : [];
      const hScorers = replay.goalScorers.filter((g) => g.clubId === replay.homeClubId).map((g) => g.playerName);
      const aScorers = replay.goalScorers.filter((g) => g.clubId === replay.awayClubId).map((g) => g.playerName);

      const homeNodes: SimNode[] = HOME_FORMATION.map((slot, idx) => {
        const real = hStarters[idx];
        const fallbackName =
          idx === 9 && hScorers[0]
            ? hScorers[0]
            : idx === 8 && hScorers[1]
              ? hScorers[1]
              : idx === 10 && hScorers[2]
                ? hScorers[2]
                : FALLBACK_NAMES_HOME[idx];
        return {
          playerId: real?.id ?? `rh_${idx}`,
          name: real?.name ?? fallbackName,
          shirtNumber: real?.shirtNumber ?? slot.num,
          team: 'home',
          isGK: slot.role === 'gk',
          slotIdx: idx,
          baseX: slot.x,
          baseY: slot.y,
          x: slot.x,
          y: slot.y,
          role: slot.role,
          stamina: 88,
          yellowCards: 0,
          sentOff: false,
        };
      });

      const awayNodes: SimNode[] = HOME_FORMATION.map((slot, idx) => {
        const real = aStarters[idx];
        const fallbackName =
          idx === 9 && aScorers[0]
            ? aScorers[0]
            : idx === 8 && aScorers[1]
              ? aScorers[1]
              : idx === 10 && aScorers[2]
                ? aScorers[2]
                : FALLBACK_NAMES_AWAY[idx];
        return {
          playerId: real?.id ?? `ra_${idx}`,
          name: real?.name ?? fallbackName,
          shirtNumber: real?.shirtNumber ?? slot.num,
          team: 'away',
          isGK: slot.role === 'gk',
          slotIdx: idx,
          baseX: 1 - slot.x,
          baseY: 1 - slot.y,
          x: 1 - slot.x,
          y: 1 - slot.y,
          role: slot.role,
          stamina: 88,
          yellowCards: 0,
          sentOff: false,
        };
      });

      return [...homeNodes, ...awayNodes];
    };
  }, [homeClub, awayClub, replay.goalScorers, replay.homeClubId, replay.awayClubId]);

  const live3DRef = useRef<Pitch3DLiveState>({
    players: [],
    ballX: 0.5,
    ballY: 0.5,
    ballHeight: 0,
    ballTargetX: 0.5,
    ballTargetY: 0.5,
    showPassLine: false,
    possession: 'home',
    carrierIdx: 9,
    celebrating: false,
    scoringSide: null,
    celebratorIdx: null,
    shakeTimer: 0,
    netRippleLeft: 0,
    netRippleRight: 0,
    goalFlashPulse: 0,
    shotTrailActive: false,
    kickPlayerIdx: -1,
    kickAmount: 0,
    headerPlayerIdx: -1,
    headerAmount: 0,
    tacklePlayerIdx: -1,
    tackleAmount: 0,
    crowdExcitement: 0.15,
    gkDiveSide: null,
    gkDiveDir: 1,
    gkDiveAmount: 0,
    pendingSplashes: [],
    bubbles: [],
    isRunning: mode !== 'summary',
  });

  const simRef = useRef({
    elapsedSec: 0,
    ballX: 0.5,
    ballY: 0.5,
    ballHeight: 0,
    targetX: 0.5,
    targetY: 0.5,
    targetHeight: 0,
    attackSide: 'home' as 'home' | 'away',
    lastEventIdx: -1,
    goalFlashTimer: 0,
    finishedFired: false,
    nodes: buildInitialNodes(),
    highlightElapsed: 0,
    highlightIdx: 0,
    lastFxKey: '',
    kickIdx: -1,
    kickTimer: 0,
    tackleIdx: -1,
    tackleTimer: 0,
    gkDiveSide: null as 'home' | 'away' | null,
    gkDiveDir: 1,
    gkDiveTimer: 0,
    netRippleLeft: 0,
    netRippleRight: 0,
    shakeTimer: 0,
    goalFlashPulse: 0,
    crowdExcitement: 0.2,
    celebrating: false,
    scoringSide: null as 'home' | 'away' | null,
    celebratorIdx: null as number | null,
    carrierIdx: 9,
    shotTrailActive: false,
    showPassLine: false,
    homeReds: 0,
    awayReds: 0,
    cornerY: 0.44,
    phaseTargetOffset: 0.12,
  });

  const pushBubble = (
    playerId: string,
    text: string,
    variant: 'goal' | 'save' | 'post' | 'card' | 'tackle' | 'pass',
    durationMs = 1500
  ) => {
    const now = performance.now();
    const filtered = live3DRef.current.bubbles.filter((b) => b.expiresAt > now && b.playerId !== playerId);
    filtered.unshift({
      id: `${playerId}_${now}`,
      playerId,
      text,
      variant,
      expiresAt: now + durationMs,
      duration: durationMs,
    });
    live3DRef.current.bubbles = filtered.slice(0, 3);
  };

  const syncTo3D = () => {
    const s = simRef.current;
    const live = live3DRef.current;
    const entries: Pitch3DPlayerEntry[] = live.players;
    if (entries.length !== s.nodes.length) {
      live.players = s.nodes.map((n) => ({
        playerId: n.playerId,
        name: n.name,
        shirtNumber: n.shirtNumber,
        team: n.team,
        isGK: n.isGK,
        x: n.x,
        y: n.y,
        stamina: n.stamina,
        yellowCards: n.yellowCards,
        sentOff: n.sentOff,
      }));
    } else {
      for (let i = 0; i < s.nodes.length; i++) {
        const n = s.nodes[i];
        const e = entries[i];
        e.playerId = n.playerId;
        e.name = n.name;
        e.shirtNumber = n.shirtNumber;
        e.x = n.x;
        e.y = n.y;
        e.stamina = n.stamina;
        e.yellowCards = n.yellowCards;
        e.sentOff = n.sentOff;
      }
    }
    live.ballX = s.ballX;
    live.ballY = s.ballY;
    live.ballHeight = s.ballHeight;
    live.ballTargetX = s.targetX;
    live.ballTargetY = s.targetY;
    live.showPassLine = s.showPassLine;
    live.possession = s.attackSide;
    live.carrierIdx = s.carrierIdx;
    live.celebrating = s.celebrating;
    live.scoringSide = s.scoringSide;
    live.celebratorIdx = s.celebratorIdx;
    live.shakeTimer = s.shakeTimer;
    live.netRippleLeft = s.netRippleLeft;
    live.netRippleRight = s.netRippleRight;
    live.goalFlashPulse = s.goalFlashPulse;
    live.shotTrailActive = s.shotTrailActive;
    live.kickPlayerIdx = s.kickIdx;
    live.kickAmount = s.kickTimer > 0 ? Math.min(1, s.kickTimer / 0.36) : 0;
    live.tacklePlayerIdx = s.tackleIdx;
    live.tackleAmount = s.tackleTimer > 0 ? Math.min(1, s.tackleTimer / 0.52) : 0;
    live.crowdExcitement = s.crowdExcitement;
    live.gkDiveSide = s.gkDiveSide;
    live.gkDiveDir = s.gkDiveDir;
    live.gkDiveAmount = s.gkDiveTimer > 0 ? Math.min(1, s.gkDiveTimer / 0.85) : 0;
    live.isRunning = playing && !finished && activeMode !== 'summary';
  };

  const resetSimulationState = () => {
    const s = simRef.current;
    s.elapsedSec = 0;
    s.lastEventIdx = -1;
    s.goalFlashTimer = 0;
    s.finishedFired = false;
    s.highlightElapsed = 0;
    s.highlightIdx = 0;
    s.lastFxKey = '';
    s.kickIdx = -1;
    s.kickTimer = 0;
    s.tackleIdx = -1;
    s.tackleTimer = 0;
    s.gkDiveSide = null;
    s.gkDiveTimer = 0;
    s.netRippleLeft = 0;
    s.netRippleRight = 0;
    s.shakeTimer = 0;
    s.goalFlashPulse = 0;
    s.crowdExcitement = 0.2;
    s.celebrating = false;
    s.scoringSide = null;
    s.celebratorIdx = null;
    s.shotTrailActive = false;
    s.showPassLine = false;
    s.ballX = 0.5;
    s.ballY = 0.5;
    s.ballHeight = 0;
    s.targetX = 0.5;
    s.targetY = 0.5;
    s.targetHeight = 0;
    s.homeReds = 0;
    s.awayReds = 0;
    s.nodes = buildInitialNodes();
    live3DRef.current.bubbles = [];
    syncTo3D();
  };

  useEffect(() => {
    setActiveMode(mode);
    if (mode === 'summary') {
      simRef.current.finishedFired = true;
      stopAllAmbience();
      setCurrentMinute(90);
      setHomeScore(replay.homeGoals);
      setAwayScore(replay.awayGoals);
      setFeed([...replay.events].sort((a, b) => a.minute - b.minute));
      setFinished(true);
      setPlaying(false);
      setGoalFlash(null);
      return;
    }
    resetSimulationState();
    if (!soundMuted) startCrowdAmbience(false);
    playWhistle(soundMuted);
    setSpeed(1);
    setCurrentMinute(0);
    setHomeScore(0);
    setAwayScore(0);
    setFeed([]);
    setFinished(false);
    setGoalFlash(null);
    setHighlightIdx(0);
    setPlaying(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replay.fixtureId, mode]);

  useEffect(() => {
    if (activeMode === 'summary' || !playing || finished || soundMuted) {
      stopAllAmbience();
    } else {
      startCrowdAmbience(false);
    }
    return () => {
      stopAllAmbience();
    };
  }, [activeMode, playing, finished, soundMuted]);

  const handleRestart = () => {
    setActiveMode('highlights');
    resetSimulationState();
    setSpeed(1);
    setCurrentMinute(0);
    setHomeScore(0);
    setAwayScore(0);
    setFeed([]);
    setFinished(false);
    setGoalFlash(null);
    setHighlightIdx(0);
    setPlaying(true);
    playWhistle(soundMuted);
  };

  const resolveActorIndex = (side: 'home' | 'away', ev: MatchEvent, preferredRole: SimNode['role'] = 'fwd'): number => {
    const s = simRef.current;
    const baseOffset = side === 'home' ? 0 : 11;
    const hint = extractActorName(ev)?.toLowerCase();
    if (hint) {
      const idx = s.nodes.findIndex(
        (n) => n.team === side && (n.name.toLowerCase().includes(hint) || hint.includes(n.name.toLowerCase().split(' ').slice(-1)[0]))
      );
      if (idx >= 0) return idx;
    }
    if (preferredRole === 'def') return baseOffset + (ev.minute % 2 === 0 ? 2 : 3);
    if (preferredRole === 'mid') return baseOffset + (ev.minute % 2 === 0 ? 7 : 5);
    return baseOffset + (ev.minute % 3 === 0 ? 8 : ev.minute % 3 === 1 ? 9 : 10);
  };

  // Drive the 3D stadium engine smoothly using the exact existing highlight & live timing
  useEffect(() => {
    if (activeMode === 'summary') return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      const s = simRef.current;

      // Decay visual FX timers smoothly
      if (s.kickTimer > 0) s.kickTimer = Math.max(0, s.kickTimer - dt);
      if (s.tackleTimer > 0) s.tackleTimer = Math.max(0, s.tackleTimer - dt);
      if (s.gkDiveTimer > 0) s.gkDiveTimer = Math.max(0, s.gkDiveTimer - dt);
      if (s.netRippleLeft > 0) s.netRippleLeft = Math.max(0, s.netRippleLeft - dt * 0.85);
      if (s.netRippleRight > 0) s.netRippleRight = Math.max(0, s.netRippleRight - dt * 0.85);
      if (s.shakeTimer > 0) s.shakeTimer = Math.max(0, s.shakeTimer - dt);
      if (s.goalFlashPulse > 0) s.goalFlashPulse = Math.max(0, s.goalFlashPulse - dt * 0.7);
      if (s.crowdExcitement > 0.18) s.crowdExcitement = Math.max(0.18, s.crowdExcitement - dt * 0.35);

      let activeSide: 'home' | 'away' = s.attackSide;
      let desiredPositions: Array<{ x: number; y: number }> | null = null;
      let activeHighlightActor = -1;
      let activeHighlightDefender = -1;

      if (playing && !finished) {
        if (activeMode === 'live') {
          s.elapsedSec = Math.min(LIVE_TOTAL_SECONDS_1X, s.elapsedSec + dt);
          const minute = Math.min(93, Math.floor((s.elapsedSec / LIVE_TOTAL_SECONDS_1X) * 93));
          setCurrentMinute((prev) => (prev !== minute ? minute : prev));
          s.showPassLine = s.goalFlashTimer <= 0;

          while (
            s.lastEventIdx + 1 < sortedEvents.length &&
            sortedEvents[s.lastEventIdx + 1].minute <= minute
          ) {
            s.lastEventIdx += 1;
            const ev = sortedEvents[s.lastEventIdx];
            const isHome = ev.clubId === replay.homeClubId;
            const side: 'home' | 'away' = isHome ? 'home' : 'away';
            const defSide: 'home' | 'away' = isHome ? 'away' : 'home';
            s.attackSide = side;
            activeSide = side;
            const actorIdx = resolveActorIndex(side, ev, ev.type === 'yellow' || ev.type === 'red' ? 'def' : 'fwd');
            s.carrierIdx = actorIdx;
            setFeed((prev) => [ev, ...prev].slice(0, 8));

            if (ev.type === 'goal') {
              s.targetX = isHome ? 1.008 : -0.008;
              s.targetY = 0.45 + (ev.minute % 2 === 0 ? 0.08 : -0.02);
              s.targetHeight = 0.08;
              s.kickIdx = actorIdx;
              s.kickTimer = 0.36;
              s.gkDiveSide = defSide;
              s.gkDiveDir = ev.minute % 2 === 0 ? 1 : -1;
              s.gkDiveTimer = 0.85;
              s.shotTrailActive = true;
              if (isHome) s.netRippleRight = 1.0;
              else s.netRippleLeft = 1.0;
              s.goalFlashPulse = 1.0;
              s.crowdExcitement = 1.0;
              s.celebrating = true;
              s.scoringSide = side;
              s.celebratorIdx = actorIdx;
              s.goalFlashTimer = 2.0;
              setGoalFlash(`GOL! ${ev.text}`);
              pushBubble(s.nodes[actorIdx]?.playerId ?? '', 'GOL!', 'goal', 1700);
              if (isHome) setHomeScore((v) => v + 1);
              else setAwayScore((v) => v + 1);
              playGoalCheer(soundMuted);
            } else if (ev.type === 'post') {
              s.targetX = isHome ? 0.96 : 0.04;
              s.targetY = 0.43;
              s.targetHeight = 0.14;
              s.kickIdx = actorIdx;
              s.kickTimer = 0.36;
              s.shakeTimer = 0.4;
              s.shotTrailActive = true;
              pushBubble(s.nodes[actorIdx]?.playerId ?? '', 'Direkten döndü!', 'post', 1400);
              playPostHit(soundMuted);
            } else if (ev.type === 'save') {
              s.targetX = isHome ? 0.955 : 0.045;
              s.targetY = 0.47;
              s.targetHeight = 0.09;
              s.kickIdx = actorIdx;
              s.kickTimer = 0.36;
              s.gkDiveSide = defSide;
              s.gkDiveDir = -1;
              s.gkDiveTimer = 0.85;
              s.shotTrailActive = true;
              s.crowdExcitement = 0.72;
              pushBubble(s.nodes[defSide === 'home' ? 0 : 11]?.playerId ?? '', 'Müthiş kurtarış!', 'save', 1400);
              playSaveSound(soundMuted);
            } else if (ev.type === 'yellow' || ev.type === 'red') {
              s.tackleIdx = actorIdx;
              s.tackleTimer = 0.52;
              const node = s.nodes[actorIdx];
              if (node) {
                if (ev.type === 'red') {
                  node.sentOff = true;
                  if (isHome) s.homeReds += 1;
                  else s.awayReds += 1;
                  pushBubble(node.playerId, 'Kırmızı kart!', 'card', 1600);
                } else {
                  node.yellowCards += 1;
                  pushBubble(node.playerId, 'Sarı kart!', 'card', 1500);
                }
              }
              playWhistle(soundMuted);
            } else {
              s.targetX = isHome ? 0.74 : 0.26;
              s.targetY = 0.22 + Math.random() * 0.56;
              s.targetHeight = 0.04;
              s.shotTrailActive = false;
              playKick(soundMuted);
            }
          }

          if (s.elapsedSec >= LIVE_TOTAL_SECONDS_1X && !s.finishedFired) {
            s.finishedFired = true;
            setHomeScore(replay.homeGoals);
            setAwayScore(replay.awayGoals);
            setFinished(true);
            setPlaying(false);
            stopAllAmbience();
            playWhistle(soundMuted);
            onFinishLive?.();
          }

          if (s.goalFlashTimer <= 0 && Math.random() < 0.03) {
            const bias = s.attackSide === 'home' ? 0.56 : 0.44;
            s.targetX = Math.max(0.1, Math.min(0.9, bias + (Math.random() - 0.5) * 0.48));
            s.targetY = Math.max(0.12, Math.min(0.88, 0.5 + (Math.random() - 0.5) * 0.66));
            s.targetHeight = Math.random() < 0.25 ? 0.08 : 0.01;
            s.shotTrailActive = false;
          }
        } else {
          // Highlights replay mode: EXACT 4.2s duration per highlight at 1x, scaled by speed (1x/2x/4x)
          s.highlightElapsed += dt * speed;
          const ev = highlights[s.highlightIdx];
          if (ev) {
            const isHome = ev.clubId === replay.homeClubId;
            const side: 'home' | 'away' = isHome ? 'home' : 'away';
            const defSide: 'home' | 'away' = isHome ? 'away' : 'home';
            const dir = isHome ? 1 : -1;
            const p = Math.min(1, s.highlightElapsed / HIGHLIGHT_DURATION_SEC);
            s.attackSide = side;
            activeSide = side;

            const midIdx = resolveActorIndex(side, ev, 'mid');
            const fwdIdx = resolveActorIndex(side, ev, 'fwd');
            const defIdx = resolveActorIndex(defSide, ev, 'def');
            const gkIdx = defSide === 'home' ? 0 : 11;
            activeHighlightActor = fwdIdx;
            activeHighlightDefender = defIdx;

            const entryKey = `start_${s.highlightIdx}`;
            if (s.lastFxKey !== entryKey && p < 0.14) {
              s.lastFxKey = entryKey;
              s.celebrating = false;
              s.scoringSide = null;
              s.celebratorIdx = null;
              s.shotTrailActive = false;
              s.phaseTargetOffset = (s.highlightIdx % 2 === 0 ? 1 : -1) * 0.14;
              s.cornerY = s.highlightIdx % 2 === 0 ? 0.43 : 0.57;
              setCurrentMinute(ev.minute);
              setHighlightIdx(s.highlightIdx);
              setFeed((prev) => (prev[0] === ev ? prev : [ev, ...prev].slice(0, 8)));

              // Position start frame near midfield for crisp broadcast build-up
              const startX = isHome ? 0.42 : 0.58;
              const startY = 0.5 - s.phaseTargetOffset * 0.6;
              s.ballX = startX;
              s.ballY = startY;
              s.ballHeight = 0.01;
              s.carrierIdx = midIdx;
              if (ev.type === 'goal' || ev.type === 'save' || ev.type === 'post' || ev.type === 'chance') {
                playKick(soundMuted);
              }
            }

            // Build dynamic per-node tactical targets for each highlight phase
            desiredPositions = s.nodes.map((n) => {
              const isAtk = n.team === side;
              const shiftX = (s.ballX - 0.5) * (n.role === 'gk' ? 0.05 : isAtk ? 0.44 : 0.34);
              const shiftY = (s.ballY - 0.5) * (n.role === 'gk' ? 0.14 : 0.32);
              return {
                x: Math.max(0.04, Math.min(0.96, n.baseX + shiftX)),
                y: Math.max(0.06, Math.min(0.94, n.baseY + shiftY)),
              };
            });

            if (ev.type === 'goal') {
              const midPos = { x: isHome ? 0.48 : 0.52, y: 0.5 - s.phaseTargetOffset * 0.5 };
              const boxRun = { x: isHome ? 0.81 : 0.19, y: 0.5 + s.phaseTargetOffset * 0.35 };
              const goalNet = { x: isHome ? 1.008 : -0.008, y: s.cornerY };

              desiredPositions[midIdx] = { x: midPos.x + dir * p * 0.16, y: midPos.y };
              desiredPositions[fwdIdx] = {
                x: lerp(isHome ? 0.64 : 0.36, boxRun.x + dir * 0.03, Math.min(1, p / 0.55)),
                y: lerp(0.5 + s.phaseTargetOffset * 0.9, boxRun.y, Math.min(1, p / 0.55)),
              };
              desiredPositions[defIdx] = {
                x: lerp(isHome ? 0.78 : 0.22, isHome ? 0.86 : 0.14, Math.min(1, p / 0.65)),
                y: boxRun.y + (s.phaseTargetOffset > 0 ? 0.08 : -0.08),
              };

              if (p < 0.24) {
                const tp = p / 0.24;
                s.carrierIdx = midIdx;
                s.targetX = lerp(midPos.x, isHome ? 0.63 : 0.37, tp);
                s.targetY = lerp(midPos.y, 0.5 + s.phaseTargetOffset * 0.55, tp);
                s.targetHeight = 0.02;
                s.showPassLine = true;
                s.shotTrailActive = false;
              } else if (p < 0.48) {
                // Splitting pass behind the defense!
                const tp = (p - 0.24) / 0.24;
                s.carrierIdx = fwdIdx;
                s.targetX = lerp(isHome ? 0.63 : 0.37, boxRun.x, tp);
                s.targetY = lerp(0.5 + s.phaseTargetOffset * 0.55, boxRun.y, tp);
                s.targetHeight = Math.sin(tp * Math.PI) * 0.08;
                s.showPassLine = true;
                s.crowdExcitement = 0.55 + tp * 0.25;
                if (s.lastFxKey !== `pass_${s.highlightIdx}`) {
                  s.lastFxKey = `pass_${s.highlightIdx}`;
                  s.kickIdx = midIdx;
                  s.kickTimer = 0.32;
                  playKick(soundMuted);
                }
              } else if (p < 0.66) {
                // Powerful strike curving into the 3D goal net!
                const tp = (p - 0.48) / 0.18;
                s.targetX = lerp(boxRun.x, goalNet.x, tp);
                s.targetY = lerp(boxRun.y, goalNet.y, tp);
                s.targetHeight = Math.sin(tp * Math.PI) * 0.11 + 0.03;
                s.showPassLine = false;
                s.shotTrailActive = true;
                s.crowdExcitement = 0.92;
                if (s.lastFxKey !== `shot_${s.highlightIdx}`) {
                  s.lastFxKey = `shot_${s.highlightIdx}`;
                  s.kickIdx = fwdIdx;
                  s.kickTimer = 0.36;
                  s.gkDiveSide = defSide;
                  s.gkDiveDir = s.cornerY > 0.5 ? (defSide === 'home' ? -1 : 1) : defSide === 'home' ? 1 : -1;
                  s.gkDiveTimer = 0.85;
                  playCrowdSwell(soundMuted);
                  playKick(soundMuted);
                }
              } else {
                // Goal celebration & net ripple!
                s.targetX = isHome ? 0.992 : 0.008;
                s.targetY = s.cornerY;
                s.targetHeight = 0.01;
                s.showPassLine = false;
                s.shotTrailActive = false;
                s.celebrating = true;
                s.scoringSide = side;
                s.celebratorIdx = fwdIdx;
                desiredPositions[fwdIdx] = {
                  x: isHome ? 0.92 : 0.08,
                  y: s.cornerY > 0.5 ? 0.84 : 0.16,
                };
                if (s.lastFxKey !== `goal_${s.highlightIdx}`) {
                  s.lastFxKey = `goal_${s.highlightIdx}`;
                  if (isHome) s.netRippleRight = 1.0;
                  else s.netRippleLeft = 1.0;
                  s.goalFlashPulse = 1.0;
                  s.crowdExcitement = 1.0;
                  s.shakeTimer = 0.3;
                  s.goalFlashTimer = 1.6;
                  setGoalFlash(`GOL! ${ev.text}`);
                  pushBubble(s.nodes[fwdIdx]?.playerId ?? '', 'GOL!', 'goal', 1650);
                  if (isHome) setHomeScore((v) => Math.min(replay.homeGoals, v + 1));
                  else setAwayScore((v) => Math.min(replay.awayGoals, v + 1));
                  playGoalCheer(soundMuted);
                }
              }
            } else if (ev.type === 'save' || ev.type === 'post') {
              const boxRun = { x: isHome ? 0.78 : 0.22, y: 0.5 + s.phaseTargetOffset * 0.45 };
              const targetMouth = { x: isHome ? 0.96 : 0.04, y: ev.type === 'post' ? 0.425 : s.cornerY };
              desiredPositions[fwdIdx] = {
                x: lerp(isHome ? 0.6 : 0.4, boxRun.x, Math.min(1, p / 0.46)),
                y: boxRun.y,
              };
              if (p < 0.44) {
                const tp = p / 0.44;
                s.carrierIdx = fwdIdx;
                s.targetX = lerp(isHome ? 0.52 : 0.48, boxRun.x, tp);
                s.targetY = lerp(0.5 - s.phaseTargetOffset * 0.4, boxRun.y, tp);
                s.targetHeight = 0.02;
                s.showPassLine = true;
                s.shotTrailActive = false;
              } else if (p < 0.64) {
                const tp = (p - 0.44) / 0.2;
                s.targetX = lerp(boxRun.x, targetMouth.x, tp);
                s.targetY = lerp(boxRun.y, targetMouth.y, tp);
                s.targetHeight = Math.sin(tp * Math.PI) * 0.12 + 0.04;
                s.showPassLine = false;
                s.shotTrailActive = true;
                s.crowdExcitement = 0.76;
                if (s.lastFxKey !== `sp_${s.highlightIdx}`) {
                  s.lastFxKey = `sp_${s.highlightIdx}`;
                  s.kickIdx = fwdIdx;
                  s.kickTimer = 0.36;
                  s.gkDiveSide = defSide;
                  s.gkDiveDir = s.cornerY > 0.5 ? (defSide === 'home' ? -1 : 1) : defSide === 'home' ? 1 : -1;
                  s.gkDiveTimer = 0.85;
                  playKick(soundMuted);
                }
              } else {
                const tp = (p - 0.64) / 0.36;
                s.targetX = lerp(targetMouth.x, isHome ? 0.82 : 0.18, tp);
                s.targetY = lerp(targetMouth.y, ev.type === 'post' ? 0.72 : 0.24, tp);
                s.targetHeight = Math.max(0.01, (1 - tp) * 0.16);
                s.shotTrailActive = false;
                if (s.lastFxKey !== `endsp_${s.highlightIdx}`) {
                  s.lastFxKey = `endsp_${s.highlightIdx}`;
                  if (ev.type === 'post') {
                    s.shakeTimer = 0.42;
                    playPostHit(soundMuted);
                    pushBubble(s.nodes[fwdIdx]?.playerId ?? '', 'Direkten döndü!', 'post', 1450);
                  } else {
                    playSaveSound(soundMuted);
                    pushBubble(s.nodes[gkIdx]?.playerId ?? '', 'Müthiş kurtarış!', 'save', 1450);
                  }
                  playCrowdGasp(soundMuted);
                }
              }
            } else if (ev.type === 'yellow' || ev.type === 'red') {
              const spotX = isHome ? 0.46 : 0.54;
              const spotY = 0.5 + s.phaseTargetOffset * 0.85;
              const foulDefIdx = resolveActorIndex(side, ev, 'def');
              const oppAtkIdx = resolveActorIndex(defSide, ev, 'fwd');
              desiredPositions[foulDefIdx] = { x: lerp(spotX - dir * 0.08, spotX, Math.min(1, p / 0.5)), y: spotY };
              desiredPositions[oppAtkIdx] = { x: spotX + dir * 0.018, y: spotY };
              s.carrierIdx = oppAtkIdx;
              s.targetX = spotX;
              s.targetY = spotY;
              s.targetHeight = 0.01;
              s.showPassLine = false;
              s.shotTrailActive = false;
              if (p >= 0.45 && s.lastFxKey !== `card_${s.highlightIdx}`) {
                s.lastFxKey = `card_${s.highlightIdx}`;
                s.tackleIdx = foulDefIdx;
                s.tackleTimer = 0.52;
                const node = s.nodes[foulDefIdx];
                if (node) {
                  if (ev.type === 'red') {
                    node.sentOff = true;
                    pushBubble(node.playerId, 'Kırmızı kart!', 'card', 1650);
                  } else {
                    node.yellowCards += 1;
                    pushBubble(node.playerId, 'Sarı kart!', 'card', 1550);
                  }
                }
                playWhistle(soundMuted);
                playCrowdGasp(soundMuted);
              }
            } else if (ev.type === 'chance') {
              const boxRun = { x: isHome ? 0.82 : 0.18, y: 0.5 + s.phaseTargetOffset * 0.5 };
              desiredPositions[fwdIdx] = {
                x: lerp(isHome ? 0.58 : 0.42, boxRun.x, Math.min(1, p / 0.5)),
                y: boxRun.y,
              };
              if (p < 0.5) {
                s.targetX = lerp(isHome ? 0.5 : 0.5, boxRun.x, p / 0.5);
                s.targetY = lerp(0.5 - s.phaseTargetOffset * 0.4, boxRun.y, p / 0.5);
                s.targetHeight = 0.02;
                s.showPassLine = true;
              } else {
                const tp = (p - 0.5) / 0.5;
                s.targetX = lerp(boxRun.x, isHome ? 1.02 : -0.02, tp);
                s.targetY = lerp(boxRun.y, s.phaseTargetOffset > 0 ? 0.72 : 0.28, tp);
                s.targetHeight = Math.sin(tp * Math.PI) * 0.14;
                s.showPassLine = false;
                s.shotTrailActive = tp < 0.65;
                if (s.lastFxKey !== `ch_${s.highlightIdx}`) {
                  s.lastFxKey = `ch_${s.highlightIdx}`;
                  s.kickIdx = fwdIdx;
                  s.kickTimer = 0.36;
                  playKick(soundMuted);
                  playCrowdGasp(soundMuted);
                  pushBubble(s.nodes[fwdIdx]?.playerId ?? '', 'Az farkla dışarı!', 'pass', 1350);
                }
              }
            } else {
              s.targetX = 0.5 + Math.sin(p * Math.PI * 2) * 0.18 * dir;
              s.targetY = 0.5 + Math.cos(p * Math.PI * 2) * 0.2;
              s.targetHeight = 0.02;
              s.showPassLine = true;
              s.shotTrailActive = false;
            }
          }

          if (s.highlightElapsed >= HIGHLIGHT_DURATION_SEC) {
            s.highlightElapsed = 0;
            s.celebrating = false;
            s.scoringSide = null;
            s.celebratorIdx = null;
            s.shotTrailActive = false;
            if (s.highlightIdx + 1 < highlights.length) {
              s.highlightIdx += 1;
            } else if (!s.finishedFired) {
              s.finishedFired = true;
              setHomeScore(replay.homeGoals);
              setAwayScore(replay.awayGoals);
              setFinished(true);
              setPlaying(false);
              stopAllAmbience();
              playWhistle(soundMuted);
            }
          }
        }
      }

      if (s.goalFlashTimer > 0) {
        s.goalFlashTimer = Math.max(0, s.goalFlashTimer - dt);
        if (s.goalFlashTimer === 0) {
          setGoalFlash(null);
          s.celebrating = false;
          s.scoringSide = null;
          s.celebratorIdx = null;
        }
      }

      // Smoothly interpolate ball & height into the 3D scene
      const ballRate = activeMode === 'highlights' ? Math.min(1, dt * 8.5 * speed) : Math.min(1, dt * 5.2);
      s.ballX += (s.targetX - s.ballX) * ballRate;
      s.ballY += (s.targetY - s.ballY) * ballRate;
      s.ballHeight += (s.targetHeight - s.ballHeight) * ballRate;

      // Smoothly move 22 player rigs
      for (let i = 0; i < s.nodes.length; i++) {
        const n = s.nodes[i];
        if (n.sentOff) continue;
        let tx: number;
        let ty: number;
        if (desiredPositions && desiredPositions[i]) {
          tx = desiredPositions[i].x;
          ty = desiredPositions[i].y;
        } else {
          const shiftX = (s.ballX - 0.5) * (n.role === 'gk' ? 0.05 : n.role === 'def' ? 0.24 : 0.38);
          const shiftY = (s.ballY - 0.5) * (n.role === 'gk' ? 0.14 : 0.3);
          tx = Math.max(0.04, Math.min(0.96, n.baseX + shiftX));
          ty = Math.max(0.06, Math.min(0.94, n.baseY + shiftY));
        }
        const moveRate = i === activeHighlightActor || i === activeHighlightDefender ? Math.min(1, dt * 4.5 * speed) : Math.min(1, dt * 3.1 * (activeMode === 'highlights' ? speed : 1));
        n.x += (tx - n.x) * moveRate;
        n.y += (ty - n.y) * moveRate;
      }

      s.attackSide = activeSide;
      syncTo3D();
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, finished, activeMode, speed, sortedEvents, highlights, replay, soundMuted, onFinishLive]);

  return (
    <div className="fixed inset-0 z-50 bg-[#0B111A]/95 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-5xl bg-[#121A26] border border-[#243247] rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[96vh]">
        {/* Header Scoreboard */}
        <div className="px-4 py-2.5 bg-[#0E1520] border-b border-[#243247] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                activeMode === 'live'
                  ? 'bg-rose-500/20 border border-rose-500/50 text-rose-300'
                  : activeMode === 'summary'
                    ? 'bg-amber-500/20 border border-amber-500/50 text-amber-300'
                    : 'bg-sky-500/20 border border-sky-500/50 text-sky-300'
              }`}
            >
              {activeMode === 'live' ? 'Canlı 3D' : activeMode === 'summary' ? 'Maç Sonu Özeti' : 'Maç Özeti'}
            </span>
            <span className="text-xs text-slate-400 truncate">
              {replay.competition === 'champions'
                ? 'Şampiyonlar Ligi'
                : replay.competition === 'cup'
                  ? 'Ulusal Kupa'
                  : 'Anadolu Ligi'}
            </span>
            {replay.bonusApplied && (
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold">
                <Radio className="w-3 h-3" />
                +%1.5 Canlı Kenar
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 font-mono-num">
            <span className="text-xs sm:text-sm font-bold text-white">{replay.homeCode}</span>
            <span className="px-3 py-1 rounded-lg bg-[#182232] border border-[#243247] text-base sm:text-lg font-extrabold text-white">
              {activeMode === 'summary' ? `${replay.homeGoals} - ${replay.awayGoals}` : `${homeScore} - ${awayScore}`}
            </span>
            <span className="text-xs sm:text-sm font-bold text-white">{replay.awayCode}</span>
            <span className="text-xs font-bold text-emerald-400 w-10 text-right">
              {activeMode === 'summary' ? 'MS' : `${currentMinute}'`}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={onToggleMute}
              className="p-1.5 rounded-lg bg-[#182232] border border-[#243247] text-slate-300 hover:text-white cursor-pointer"
              title="Sesi aç/kapat"
            >
              {soundMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg bg-[#182232] border border-[#243247] text-slate-300 hover:text-white cursor-pointer"
              title="Kapat"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Post-Match Summary Screen (direct display when match is already finished) */}
        {activeMode === 'summary' ? (
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4 bg-[#0B111A]">
            {/* Score Hero */}
            <div className="bg-gradient-to-br from-[#0F241D] via-[#121A26] to-[#111D2D] border border-emerald-500/35 rounded-2xl p-4 sm:p-5 text-center space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-widest text-amber-300">
                Maç Tamamlandı · Maç Sonu Özeti
              </div>
              <div className="flex items-center justify-center gap-3 sm:gap-6">
                <div className="flex-1 min-w-0 text-right">
                  <div className="font-display text-sm sm:text-xl font-extrabold text-white truncate">
                    {replay.homeName}
                  </div>
                  <div className="text-[11px] font-mono-num text-slate-400">{replay.homeCode}</div>
                </div>
                <div className="px-4 py-2 rounded-xl bg-[#0B111A] border border-amber-400/50 font-mono-num text-2xl sm:text-4xl font-extrabold text-white shrink-0">
                  {replay.homeGoals} - {replay.awayGoals}
                </div>
                <div className="flex-1 min-w-0 text-left">
                  <div className="font-display text-sm sm:text-xl font-extrabold text-white truncate">
                    {replay.awayName}
                  </div>
                  <div className="text-[11px] font-mono-num text-slate-400">{replay.awayCode}</div>
                </div>
              </div>
              {replay.attendance > 0 && (
                <div className="text-[11px] text-slate-400 font-mono-num">
                  Seyirci: {replay.attendance.toLocaleString('tr-TR')}
                  {replay.ticketIncome > 0 ? ` · Bilet Geliri: ₺${replay.ticketIncome.toLocaleString('tr-TR')}` : ''}
                </div>
              )}
            </div>

            {/* Goals & Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Scorers */}
              <div className="bg-[#121A26] border border-[#243247] rounded-xl p-3.5 space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-300">Goller</h4>
                {replay.goalScorers.length === 0 && summaryData.goalEvents.length === 0 ? (
                  <p className="text-xs text-slate-500">Bu maçta gol atılmadı.</p>
                ) : (
                  <div className="space-y-1.5 text-xs">
                    {summaryData.goalEvents.length > 0
                      ? summaryData.goalEvents.map((ev, i) => (
                          <div key={`g_${i}`} className="flex items-start gap-2">
                            <span className="font-mono-num font-bold text-emerald-400 w-8 shrink-0">
                              {ev.minute}&apos;
                            </span>
                            <span className="text-white font-semibold">{ev.text}</span>
                          </div>
                        ))
                      : replay.goalScorers.map((g, i) => (
                          <div key={`gs_${i}`} className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-white">
                              ⚽ {g.playerName}
                              {g.assistName ? (
                                <span className="text-slate-400 font-normal"> (Asist: {g.assistName})</span>
                              ) : null}
                            </span>
                            <span className="text-[10px] font-mono-num text-emerald-300 shrink-0">
                              {g.clubId === replay.homeClubId ? replay.homeCode : replay.awayCode}
                            </span>
                          </div>
                        ))}
                  </div>
                )}
              </div>

              {/* Cards */}
              <div className="bg-[#121A26] border border-[#243247] rounded-xl p-3.5 space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-amber-300">
                  Sarı &amp; Kırmızı Kartlar
                </h4>
                {summaryData.cardEvents.length === 0 ? (
                  <p className="text-xs text-slate-500">Maçta kart gösterilmedi.</p>
                ) : (
                  <div className="space-y-1.5 text-xs">
                    {summaryData.cardEvents.map((ev, i) => (
                      <div key={`c_${i}`} className="flex items-start gap-2">
                        <span className="font-mono-num font-bold text-amber-300 w-8 shrink-0">
                          {ev.minute}&apos;
                        </span>
                        <span className={`font-semibold ${ev.type === 'red' ? 'text-rose-300' : 'text-amber-200'}`}>
                          {ev.type === 'red' ? '🟥 ' : '🟨 '}
                          {ev.text}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Match Statistics */}
            <div className="bg-[#121A26] border border-[#243247] rounded-xl p-3.5 sm:p-4 space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-sky-300 text-center">
                Maç İstatistikleri
              </h4>
              {[
                { label: 'Topla Oynama', h: `%${summaryData.homePossession}`, a: `%${summaryData.awayPossession}`, hv: summaryData.homePossession, av: summaryData.awayPossession },
                { label: 'Toplam Şut', h: `${summaryData.homeShots}`, a: `${summaryData.awayShots}`, hv: summaryData.homeShots, av: summaryData.awayShots },
                { label: 'İsabetli Şut', h: `${summaryData.homeOnTarget}`, a: `${summaryData.awayOnTarget}`, hv: summaryData.homeOnTarget, av: summaryData.awayOnTarget },
                { label: 'Korner', h: `${summaryData.homeCorners}`, a: `${summaryData.awayCorners}`, hv: summaryData.homeCorners, av: summaryData.awayCorners },
                { label: 'Sarı Kart', h: `${summaryData.yellowsHome}`, a: `${summaryData.yellowsAway}`, hv: summaryData.yellowsHome, av: summaryData.yellowsAway },
                { label: 'Kırmızı Kart', h: `${summaryData.redsHome}`, a: `${summaryData.redsAway}`, hv: summaryData.redsHome, av: summaryData.redsAway },
              ].map((row) => {
                const total = Math.max(1, row.hv + row.av);
                const hPct = row.hv === 0 && row.av === 0 ? 50 : Math.round((row.hv / total) * 100);
                return (
                  <div key={row.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-mono-num">
                      <span className="font-bold text-white w-12 text-left">{row.h}</span>
                      <span className="font-sans text-[11px] text-slate-300">{row.label}</span>
                      <span className="font-bold text-white w-12 text-right">{row.a}</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full overflow-hidden bg-[#0B111A] flex">
                      <div style={{ width: `${hPct}%`, backgroundColor: replay.homeColor }} />
                      <div style={{ width: `${100 - hPct}%`, backgroundColor: effectiveAwayColor }} />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Summary Actions */}
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {highlights.length > 0 && (
                <button
                  type="button"
                  onClick={handleRestart}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#182232] hover:bg-[#243247] border border-[#243247] text-white text-xs sm:text-sm font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4 text-sky-400" />
                  Önemli Anları İzle
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0B111A] text-xs sm:text-sm font-bold cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                Kapat
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Full Detailed 3D Stadium Broadcast Viewport (replaces flat 2D circles) */}
            <div className="relative w-full aspect-[16/9] min-h-[250px] max-h-[60vh] bg-[#0B111A] overflow-hidden shrink-0">
              <Pitch3DScene
                mode="match"
                homeClub={resolvedHomeClub}
                awayClub={resolvedAwayClub}
                userSide="home"
                weatherMode={weatherMode}
                liveStateRef={live3DRef}
                className="w-full h-full"
              />

              {goalFlash && (
                <div className="absolute inset-x-4 top-4 z-20 px-4 py-2.5 rounded-xl bg-emerald-500/95 text-[#0B111A] font-display font-extrabold text-sm sm:text-base text-center shadow-2xl animate-bounce pointer-events-none">
                  {goalFlash}
                </div>
              )}

              {finished && (
                <div className="absolute inset-0 z-30 bg-black/70 flex flex-col items-center justify-center p-4 text-center gap-3">
                  <div className="text-xs uppercase tracking-widest font-bold text-amber-400">
                    {activeMode === 'live' ? '90 Dakika Tamamlandı' : 'Özet Tekrarı Tamamlandı'}
                  </div>
                  <div className="font-display text-2xl sm:text-4xl font-extrabold text-white font-mono-num">
                    {replay.homeName} {replay.homeGoals} - {replay.awayGoals} {replay.awayName}
                  </div>
                  <div className="flex flex-wrap justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setActiveMode('summary')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#182232] hover:bg-[#243247] border border-amber-400/50 text-amber-200 text-xs sm:text-sm font-semibold cursor-pointer"
                    >
                      İstatistik &amp; Kart Özeti
                    </button>
                    <button
                      type="button"
                      onClick={handleRestart}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#182232] hover:bg-[#243247] border border-[#243247] text-white text-xs sm:text-sm font-semibold cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      Tekrar İzle
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0B111A] text-xs sm:text-sm font-bold cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Kapat
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Slim Control Bar (speed/pause disabled in live mode so clock stays synced!) */}
            <div className="px-4 py-2 bg-[#0E1520] border-y border-[#243247] flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
              <div className="flex items-center gap-2">
                {activeMode === 'live' ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-bold text-[11px]">
                    <Radio className="w-3.5 h-3.5 animate-pulse" />
                    Normal Oyun Hızı (Senkron)
                  </span>
                ) : (
                  <>
                    <button
                      onClick={() => setPlaying((p) => !p)}
                      disabled={finished}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#0B111A] font-bold cursor-pointer"
                    >
                      {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      {playing ? 'Duraklat' : 'Devam'}
                    </button>
                    <button
                      onClick={() => setSpeed((s) => (s === 1 ? 2 : s === 2 ? 4 : 1))}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#182232] hover:bg-[#243247] border border-[#243247] text-slate-200 font-semibold font-mono-num cursor-pointer"
                    >
                      <FastForward className="w-3.5 h-3.5 text-amber-400" />
                      {speed}x
                    </button>
                  </>
                )}
              </div>

              <div className="text-[11px] text-slate-400 font-mono-num">
                {activeMode === 'live'
                  ? `Canlı · Dakika: ${currentMinute}' / 90'`
                  : `Önemli An ${Math.min(highlightIdx + 1, highlights.length)} / ${highlights.length}`}
              </div>
            </div>

            {/* Compact Commentary Feed */}
            <div className="p-3 overflow-y-auto max-h-28 space-y-1 bg-[#0B111A] shrink-0">
              {feed.length === 0 ? (
                <div className="text-xs text-slate-500 text-center py-2">
                  Hakem başlama düdüğünü çaldı, mücadele sürüyor...
                </div>
              ) : (
                feed.map((ev, i) => (
                  <div key={i} className="flex items-start gap-2 text-xs">
                    <span className="font-mono-num text-emerald-400 w-7 shrink-0">{ev.minute}&apos;</span>
                    <span className={ev.type === 'goal' ? 'text-white font-bold' : 'text-slate-300'}>
                      {ev.text}
                    </span>
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
