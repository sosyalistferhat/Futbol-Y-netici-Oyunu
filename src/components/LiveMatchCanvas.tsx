import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  CheckCircle2,
  ChevronDown,
  CloudRain,
  FastForward,
  LogOut,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  Club,
  Fixture,
  LiveMatchResult,
  MatchEvent,
  MatchSummaryStats,
  Player,
  ReactionBubble,
  TacticPresetId,
  WeatherMode,
} from '../types';
import {
  FORMATIONS,
  pick,
  POSITION_BADGE_CLASSES,
  TACTIC_PRESET_MAP,
  TACTIC_PRESETS,
} from '../data/clubs';
import {
  calculateTicketIncome,
  formatTRY,
  getBench,
  getClubRating,
  getStarters,
} from '../utils/engine';
import {
  disposeAudioEngine,
  playCrowdGasp,
  playCrowdSwell,
  playGoalCheer,
  playKick,
  playPostHit,
  playSaveSound,
  playWhistle,
  prewarmAudioEngine,
  setCrowdIntensity,
  startCrowdAmbience,
  startRainAmbience,
  stopAllAmbience,
  stopRainAmbience,
} from '../utils/audio';
import {
  cancelCommentary,
  CommentaryEventType,
  speakCommentary,
  unlockSpeechSynthesis,
} from '../utils/commentator';
import { Pitch3DLiveState, Pitch3DScene } from './Pitch3DScene';
import { resolveMatchKitColors } from '../utils/kits';
import {
  finishLiveMatchDoc,
  recordLiveMatchSub,
  subscribeLiveMatchState,
  updateLiveMatchTactic,
} from '../firebase';

interface LiveMatchCanvasProps {
  fixture: Fixture;
  homeClub: Club;
  awayClub: Club;
  userClubId: string;
  soundMuted: boolean;
  onToggleMute: () => void;
  onMatchComplete: (result: LiveMatchResult) => void;
  onLiveSub?: (clubId: string, outPlayerId: string, inPlayerId: string) => void;
  onUpdatePlayerPosition?: (clubId: string, playerId: string, x: number, y: number) => void;
  onSelectTacticPreset?: (clubId: string, presetId: TacticPresetId) => void;
  onActiveChange?: (active: boolean) => void;
  onExitMatch?: () => void;
  /** Pure tactic-test friendly match: zero revenue, no fitness/card/card/standings effect */
  isFriendly?: boolean;
  /** Online match-hour sideline management bonus (+1.5% rating) */
  onlineBonusActive?: boolean;
  /** Immediately start live 2.5D match broadcast upon opening */
  autoStart?: boolean;
  /** Official online league / cup / Champions League match: real-time synced normal speed & live tactic sync */
  isOnlineOfficial?: boolean;
  /** Shared kickoff epoch ms so both online opponents stay on the exact same match minute */
  syncKickoffAtMs?: number;
  /** Shared Firestore live match document ID for tactic & substitution sync */
  liveMatchKey?: string;
}

interface SimPlayerNode {
  player: Player;
  team: 'home' | 'away';
  slotIndex: number;
  baseX: number;
  baseY: number;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  stamina: number; // 0..100 live fatigue
  yellowCards: number;
  sentOff: boolean;
}

type SetPiecePhase =
  | { kind: 'open' }
  | {
      kind: 'goal_celebration';
      scoringTeam: 'home' | 'away';
      concedingTeam: 'home' | 'away';
      timer: number;
      label: string;
    }
  | {
      kind: 'kickoff_reset';
      team: 'home' | 'away';
      elapsed: number;
      maxWait: number;
      takerIdx: number;
      partnerIdx: number;
      label: string;
    }
  | {
      kind: 'kickoff_ready';
      team: 'home' | 'away';
      timer: number;
      takerIdx: number;
      partnerIdx: number;
      label: string;
    }
  | {
      kind: 'throw_in' | 'corner' | 'goal_kick' | 'free_kick' | 'kickoff';
      team: 'home' | 'away';
      spotX: number;
      spotY: number;
      timer: number;
      label: string;
      takerIdx: number;
    };

const NORMAL_SPEED_MULT = 0.47; // Real-time broadcast tempo (~3.3 real min for 90+stoppage min)
const FAST_SPEED_MULT = 5.6;   // ~16-18s for 90+stoppage min (untouched!)

const REPLAY_RING_CAP = 128; // ~4.2s circular ring buffer at ~33ms intervals (fixed pre-allocated RAM)
const REPLAY_SAMPLE_DT = 0.033;

interface ReplayFrame {
  t: number;
  ballX: number;
  ballY: number;
  ballHeight: number;
  ballTargetX: number;
  ballTargetY: number;
  showPassLine: boolean;
  possession: 'home' | 'away';
  carrierIdx: number;
  shotTrailActive: boolean;
  kickPlayerIdx: number;
  kickAmount: number;
  headerPlayerIdx: number;
  headerAmount: number;
  tacklePlayerIdx: number;
  tackleAmount: number;
  gkDiveSide: 'home' | 'away' | null;
  gkDiveDir: number;
  gkDiveAmount: number;
  netRippleLeft: number;
  netRippleRight: number;
  goalFlashPulse: number;
  xs: Float32Array;
  ys: Float32Array;
}

function createReplayFrame(): ReplayFrame {
  return {
    t: 0,
    ballX: 0.5,
    ballY: 0.5,
    ballHeight: 0,
    ballTargetX: 0.5,
    ballTargetY: 0.5,
    showPassLine: false,
    possession: 'home',
    carrierIdx: 6,
    shotTrailActive: false,
    kickPlayerIdx: -1,
    kickAmount: 0,
    headerPlayerIdx: -1,
    headerAmount: 0,
    tacklePlayerIdx: -1,
    tackleAmount: 0,
    gkDiveSide: null,
    gkDiveDir: 1,
    gkDiveAmount: 0,
    netRippleLeft: 0,
    netRippleRight: 0,
    goalFlashPulse: 0,
    xs: new Float32Array(22),
    ys: new Float32Array(22),
  };
}

interface ReplayOverlayBanner {
  kind: 'goal' | 'yellow' | 'red';
  title: string;
  playerName: string;
  reason?: string;
  clubColor: string;
  scoreOrSub: string;
}

export const LiveMatchCanvas: React.FC<LiveMatchCanvasProps> = ({
  fixture,
  homeClub,
  awayClub,
  userClubId,
  soundMuted,
  onToggleMute,
  onMatchComplete,
  onLiveSub,
  onUpdatePlayerPosition,
  onSelectTacticPreset,
  onActiveChange,
  onExitMatch,
  isFriendly = false,
  onlineBonusActive = false,
  autoStart = false,
  isOnlineOfficial = false,
  syncKickoffAtMs,
  liveMatchKey,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const tacticsMenuRef = useRef<HTMLDivElement | null>(null);
  const wasPausedBeforeSubRef = useRef(false);

  const isUserHome = homeClub.id === userClubId;
  const userClub = isUserHome ? homeClub : awayClub;
  const opponentClub = isUserHome ? awayClub : homeClub;
  const userSide: 'home' | 'away' = isUserHome ? 'home' : 'away';
  const opponentSide: 'home' | 'away' = isUserHome ? 'away' : 'home';
  const weatherMode: WeatherMode = fixture.weather ?? 'day';
  const kitPair = useMemo(() => resolveMatchKitColors(homeClub, awayClub), [homeClub, awayClub]);

  const [started, setStarted] = useState(autoStart);
  const [paused, setPaused] = useState(false);
  const [finished, setFinished] = useState(false);
  const [fastMode, setFastMode] = useState(false);
  const [activeTacticId, setActiveTacticId] = useState<TacticPresetId>(
    userClub.tacticPreset ?? 'dengeli'
  );
  const [minute, setMinute] = useState(0);
  const [stoppageAdded, setStoppageAdded] = useState<number>(0);
  const [homeGoals, setHomeGoals] = useState(0);
  const [awayGoals, setAwayGoals] = useState(0);
  const [homeReds, setHomeReds] = useState(0);
  const [awayReds, setAwayReds] = useState(0);
  const [commentatorEnabled, setCommentatorEnabled] = useState(true);
  const [goalBanner, setGoalBanner] = useState<{
    scorer: string;
    assist?: string;
    clubName: string;
    color: string;
    scoreText: string;
  } | null>(null);
  const [replayBanner, setReplayBanner] = useState<ReplayOverlayBanner | null>(null);
  const [setPieceLabel, setSetPieceLabel] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showTacticsMenu, setShowTacticsMenu] = useState(false);
  const [showSubModal, setShowSubModal] = useState(false);
  const [subOutId, setSubOutId] = useState<string | null>(null);
  const [subInId, setSubInId] = useState<string | null>(null);
  const [subsUsed, setSubsUsed] = useState(0);
  const [homeStats, setHomeStats] = useState({ shots: 0, onTarget: 0, corners: 0, possTicks: 1 });
  const [awayStats, setAwayStats] = useState({ shots: 0, onTarget: 0, corners: 0, possTicks: 1 });

  const [liveHomeStarters, setLiveHomeStarters] = useState<Player[]>(() => getStarters(homeClub));
  const [liveHomeBench, setLiveHomeBench] = useState<Player[]>(() => getBench(homeClub));
  const [liveAwayStarters, setLiveAwayStarters] = useState<Player[]>(() => getStarters(awayClub));
  const [liveAwayBench, setLiveAwayBench] = useState<Player[]>(() => getBench(awayClub));

  const ticketInfo = useMemo(() => calculateTicketIncome(homeClub, awayClub), [homeClub, awayClub]);

  const computeBaseCoord = (
    club: Club,
    team: 'home' | 'away',
    player: Player,
    slotIndex: number,
    overridePreset?: TacticPresetId
  ) => {
    const custom = club.customPositions?.[player.id];
    const preset = TACTIC_PRESET_MAP[overridePreset ?? club.tacticPreset] ?? TACTIC_PRESET_MAP.dengeli;
    const slots = FORMATIONS[preset.formation] ?? FORMATIONS['4-3-3'];
    const slot = slots[slotIndex] ?? slots[slots.length - 1];
    const ownX = custom ? custom.x : slot.x;
    const ownY = custom ? custom.y : slot.y;
    if (team === 'home') return { baseX: ownX, baseY: ownY };
    return { baseX: 1 - ownX, baseY: 1 - ownY };
  };

  const buildNodes = (hStarters: Player[], aStarters: Player[]): SimPlayerNode[] => {
    const homeNodes: SimPlayerNode[] = hStarters.slice(0, 11).map((p, idx) => {
      const { baseX, baseY } = computeBaseCoord(homeClub, 'home', p, idx);
      return {
        player: p,
        team: 'home',
        slotIndex: idx,
        baseX,
        baseY,
        x: baseX,
        y: baseY,
        targetX: baseX,
        targetY: baseY,
        stamina: p.fitness,
        yellowCards: 0,
        sentOff: false,
      };
    });
    const awayNodes: SimPlayerNode[] = aStarters.slice(0, 11).map((p, idx) => {
      const { baseX, baseY } = computeBaseCoord(awayClub, 'away', p, idx);
      return {
        player: p,
        team: 'away',
        slotIndex: idx,
        baseX,
        baseY,
        x: baseX,
        y: baseY,
        targetX: baseX,
        targetY: baseY,
        stamina: p.fitness,
        yellowCards: 0,
        sentOff: false,
      };
    });
    return [...homeNodes, ...awayNodes];
  };

  // Shared imperative 3D state read by Pitch3DScene at 60fps (zero React re-renders per frame!)
  const live3DRef = useRef<Pitch3DLiveState>({
    players: [],
    ballX: 0.5,
    ballY: 0.5,
    ballHeight: 0,
    ballTargetX: 0.5,
    ballTargetY: 0.5,
    showPassLine: false,
    possession: 'home',
    carrierIdx: 6,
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
    crowdExcitement: 0,
    gkDiveSide: null,
    gkDiveDir: 1,
    gkDiveAmount: 0,
    pendingSplashes: [],
    bubbles: [],
    isRunning: false,
  });

  const simRef = useRef<{
    nodes: SimPlayerNode[];
    ballX: number;
    ballY: number;
    ballStartX: number;
    ballStartY: number;
    ballTargetX: number;
    ballTargetY: number;
    ballProgress: number;
    ballSpeed: number;
    ballHeight: number;
    possession: 'home' | 'away';
    carrierIdx: number;
    passTargetIdx: number | null;
    passChain: number;
    minuteFloat: number;
    lastTickMinute: number;
    stoppageMinutes: number;
    stoppageAnnounced: boolean;
    goalFlashTimer: number;
    celebratorIdx: number | null;
    celebrationCorner: { x: number; y: number };
    scoringSide: 'home' | 'away' | null;
    shakeTimer: number;
    netRippleLeft: number;
    netRippleRight: number;
    goalFlashPulse: number;
    lastConcededTeamId: 'home' | 'away' | null;
    phaseTime: number;
    phase: SetPiecePhase;
    goalScorers: LiveMatchResult['goalScorers'];
    events: MatchEvent[];
    homeGoals: number;
    awayGoals: number;
    homeYellows: number;
    awayYellows: number;
    homeReds: number;
    awayReds: number;
    homeShots: number;
    awayShots: number;
    homeOnTarget: number;
    awayOnTarget: number;
    homeCorners: number;
    awayCorners: number;
    homePoss: number;
    awayPoss: number;
    lastPassEventMin: number;
    lastCardEventMin: number;
    lastBubbleTime: number;
    draggingPlayerId: string | null;
    pendingShotCheck: { active: boolean; fromSetPiece: boolean; isHeader?: boolean };
    pendingPostRebound: {
      active: boolean;
      reboundX: number;
      reboundY: number;
      recvIdx: number;
      defSide: 'home' | 'away';
      postX: number;
      postY: number;
      shooterId: string;
      swerve: number;
    } | null;
    pendingNetBounce: {
      active: boolean;
      bounceX: number;
      bounceY: number;
      side: 'home' | 'away';
    } | null;
    latePushActive: boolean;
    ballCurve: number;
    shotTrailActive: boolean;
    kickPlayerIdx: number;
    kickTimer: number;
    headerPlayerIdx: number;
    headerTimer: number;
    tacklePlayerIdx: number;
    tackleTimer: number;
    crowdExcitement: number;
    gkDiveSide: 'home' | 'away' | null;
    gkDiveDir: number;
    gkDiveTimer: number;
    oneTwoReturnIdx: number | null;
    attackPhase: 'buildup' | 'midfield_triangle' | 'wing_overlap' | 'box_combination' | 'shot_prep' | 'counter';
    holdTimer: number;
    pendingGoalReplay: {
      scoringTeam: 'home' | 'away';
      concedingTeam: 'home' | 'away';
      scorer: string;
      assist?: string;
      clubName: string;
      clubColor: string;
      scoreText: string;
    } | null;
    uiDirty: boolean;
    uiForceFlush: boolean;
    lastUiSyncMs: number;
  }>({
    nodes: [],
    ballX: 0.5,
    ballY: 0.5,
    ballStartX: 0.5,
    ballStartY: 0.5,
    ballTargetX: 0.5,
    ballTargetY: 0.5,
    ballProgress: 1,
    ballSpeed: 1.1,
    ballHeight: 0,
    possession: 'home',
    carrierIdx: 6,
    passTargetIdx: null,
    passChain: 0,
    minuteFloat: 0,
    lastTickMinute: 0,
    stoppageMinutes: 3,
    stoppageAnnounced: false,
    goalFlashTimer: 0,
    celebratorIdx: null,
    celebrationCorner: { x: 0.94, y: 0.08 },
    scoringSide: null,
    shakeTimer: 0,
    netRippleLeft: 0,
    netRippleRight: 0,
    goalFlashPulse: 0,
    lastConcededTeamId: null,
    phaseTime: 0,
    phase: { kind: 'open' },
    goalScorers: [],
    events: [],
    homeGoals: 0,
    awayGoals: 0,
    homeYellows: 0,
    awayYellows: 0,
    homeReds: 0,
    awayReds: 0,
    homeShots: 0,
    awayShots: 0,
    homeOnTarget: 0,
    awayOnTarget: 0,
    homeCorners: 0,
    awayCorners: 0,
    homePoss: 1,
    awayPoss: 1,
    lastPassEventMin: -1,
    lastCardEventMin: -1,
    lastBubbleTime: 0,
    draggingPlayerId: null,
    pendingShotCheck: { active: false, fromSetPiece: false },
    pendingPostRebound: null,
    pendingNetBounce: null,
    latePushActive: false,
    ballCurve: 0,
    shotTrailActive: false,
    kickPlayerIdx: -1,
    kickTimer: 0,
    headerPlayerIdx: -1,
    headerTimer: 0,
    tacklePlayerIdx: -1,
    tackleTimer: 0,
    crowdExcitement: 0,
    gkDiveSide: null,
    gkDiveDir: 0,
    gkDiveTimer: 0,
    oneTwoReturnIdx: null,
    attackPhase: 'buildup',
    holdTimer: 0,
    pendingGoalReplay: null,
    uiDirty: false,
    uiForceFlush: false,
    lastUiSyncMs: 0,
  });

  // Pre-allocated 4-second lightweight ring buffer + active one-shot replay state
  const replayRingRef = useRef<ReplayFrame[]>(
    Array.from({ length: REPLAY_RING_CAP }, () => createReplayFrame())
  );
  const replayStateRef = useRef<{
    ringHead: number;
    ringCount: number;
    ringTime: number;
    sampleAccum: number;
    active: boolean;
    kind: 'goal' | 'var_card' | null;
    clip: ReplayFrame[];
    playTime: number;
    duration: number;
    playbackRate: number;
    pendingKickoffTeam: 'home' | 'away' | null;
    pendingCard: {
      offenderIdx: number;
      cSide: 'home' | 'away';
      curMin: number;
      directRed: boolean;
      isSecondYellow: boolean;
      reason: string;
    } | null;
  }>({
    ringHead: 0,
    ringCount: 0,
    ringTime: 0,
    sampleAccum: 0,
    active: false,
    kind: null,
    clip: [],
    playTime: 0,
    duration: 0,
    playbackRate: 0.65,
    pendingKickoffTeam: null,
    pendingCard: null,
  });

  const mutedRef = useRef(soundMuted);
  const commentatorRef = useRef(commentatorEnabled);
  const pausedRef = useRef(paused);
  const startedRef = useRef(started);
  const finishedRef = useRef(finished);
  // Updated immediately on click (no stale React closure!): Normal = 0.47x (~3.3 min), Hızlı = 5.6x (~17s)
  const speedMultiplierRef = useRef(NORMAL_SPEED_MULT);
  const weatherRef = useRef<WeatherMode>(weatherMode);
  const tacticRef = useRef<TacticPresetId>(activeTacticId);
  const opponentTacticRef = useRef<TacticPresetId>(opponentClub.tacticPreset ?? 'dengeli');
  const appliedRemoteSubsRef = useRef<Set<string>>(new Set());
  const onlineFinishSyncedRef = useRef(false);
  const homeClubRef = useRef(homeClub);
  const awayClubRef = useRef(awayClub);
  const skipReplayRef = useRef<(() => void) | null>(null);
  const lastDribbleCallMsRef = useRef(0);
  const lastDangerCallMsRef = useRef(0);

  useEffect(() => { mutedRef.current = soundMuted; }, [soundMuted]);
  useEffect(() => {
    commentatorRef.current = commentatorEnabled;
    if (!commentatorEnabled) cancelCommentary();
  }, [commentatorEnabled]);
  useEffect(() => { pausedRef.current = isOnlineOfficial ? false : paused; }, [paused, isOnlineOfficial]);
  useEffect(() => { startedRef.current = started; }, [started]);
  useEffect(() => { finishedRef.current = finished; }, [finished]);
  useEffect(() => { weatherRef.current = weatherMode; }, [weatherMode]);
  useEffect(() => { tacticRef.current = activeTacticId; }, [activeTacticId]);
  useEffect(() => { homeClubRef.current = homeClub; }, [homeClub]);
  useEffect(() => { awayClubRef.current = awayClub; }, [awayClub]);
  useEffect(() => {
    if (isOnlineOfficial) {
      speedMultiplierRef.current = NORMAL_SPEED_MULT;
      setFastMode(false);
      setPaused(false);
      pausedRef.current = false;
    }
  }, [isOnlineOfficial]);

  const emitVoice = (
    type: CommentaryEventType,
    extra?: { playerName?: string; assistName?: string; team?: string; reason?: string }
  ) => {
    if (!commentatorRef.current || !startedRef.current || pausedRef.current || finishedRef.current) return;
    const s = simRef.current;
    speakCommentary(commentatorRef.current, {
      type,
      playerName: extra?.playerName,
      assistName: extra?.assistName,
      clubName: extra?.team,
      homeName: homeClubRef.current.shortName,
      awayName: awayClubRef.current.shortName,
      homeGoals: s.homeGoals,
      awayGoals: s.awayGoals,
      reason: extra?.reason,
      fastMode: speedMultiplierRef.current > 3,
    });
  };

  // Unlock browser speech synthesis seamlessly on first user gesture
  useEffect(() => {
    const onFirstGesture = () => {
      if (commentatorRef.current) unlockSpeechSynthesis();
    };
    window.addEventListener('pointerdown', onFirstGesture, { once: true, passive: true });
    return () => window.removeEventListener('pointerdown', onFirstGesture);
  }, []);

  // Tell App when match is actively playing so top bar & left main menu hide cleanly, then sync 3D canvas 1 frame later
  useEffect(() => {
    onActiveChange?.(started && !finished);
    const raf = requestAnimationFrame(() => {
      window.dispatchEvent(new Event('resize'));
    });
    return () => cancelAnimationFrame(raf);
  }, [started, finished, onActiveChange]);

  useEffect(() => {
    return () => {
      onActiveChange?.(false);
      cancelCommentary();
    };
  }, [onActiveChange]);

  // Unified audio lifecycle: crowd murmur + balanced rain sound controlled by Ses Açık / Kapalı
  useEffect(() => {
    if (started && !finished && !paused && !soundMuted) {
      startCrowdAmbience(false);
      if (weatherMode === 'rain') startRainAmbience(false);
      else stopRainAmbience();
    } else {
      stopAllAmbience();
    }
    if (!started || finished || paused) {
      cancelCommentary();
    }
    return () => {
      stopAllAmbience();
    };
  }, [started, finished, paused, soundMuted, weatherMode]);

  const finishDisposeTimerRef = useRef<number | null>(null);

  const clearReplayMemory = () => {
    const r = replayStateRef.current;
    r.ringHead = 0;
    r.ringCount = 0;
    r.ringTime = 0;
    r.sampleAccum = 0;
    r.active = false;
    r.kind = null;
    r.clip.length = 0;
    r.playTime = 0;
    r.duration = 0;
    r.pendingKickoffTeam = null;
    r.pendingCard = null;
    const ring = replayRingRef.current;
    for (let i = 0; i < ring.length; i++) {
      ring[i].t = 0;
      ring[i].xs.fill(0);
      ring[i].ys.fill(0);
    }
    live3DRef.current.bubbles.length = 0;
    setReplayBanner(null);
  };

  const syncLive3DState = () => {
    const s = simRef.current;
    const now = performance.now();
    const live3 = live3DRef.current;
    const r = replayStateRef.current;

    // Prune expired bubbles in place without reallocating if none expired
    if (live3.bubbles.length > 0) {
      let writeIdx = 0;
      for (let i = 0; i < live3.bubbles.length; i++) {
        if (live3.bubbles[i].expiresAt > now) {
          live3.bubbles[writeIdx] = live3.bubbles[i];
          writeIdx += 1;
        }
      }
      if (writeIdx !== live3.bubbles.length) live3.bubbles.length = writeIdx;
    }

    // Reuse pre-allocated player entry objects in place (zero per-frame allocations!)
    const targetLen = s.nodes.length;
    if (live3.players.length !== targetLen) {
      live3.players = s.nodes.map((n) => ({
        playerId: n.player.id,
        name: n.player.name,
        shirtNumber: n.player.shirtNumber,
        team: n.team,
        isGK: n.slotIndex === 0,
        x: n.x,
        y: n.y,
        stamina: n.stamina,
        yellowCards: n.yellowCards,
        sentOff: n.sentOff,
      }));
    } else {
      for (let i = 0; i < targetLen; i++) {
        const n = s.nodes[i];
        const entry = live3.players[i];
        entry.playerId = n.player.id;
        entry.name = n.player.name;
        entry.shirtNumber = n.player.shirtNumber;
        entry.team = n.team;
        entry.isGK = n.slotIndex === 0;
        entry.x = n.x;
        entry.y = n.y;
        entry.stamina = n.stamina;
        entry.yellowCards = n.yellowCards;
        entry.sentOff = n.sentOff;
      }
    }

    // When a 1-time Goal or VAR Card Replay is playing, feed interpolated frames from the 4s clip
    if (r.active && r.clip.length > 0) {
      const clip = r.clip;
      const t = Math.max(0, Math.min(r.duration, r.playTime));
      let idx = 0;
      while (idx < clip.length - 2 && clip[idx + 1].t < t) {
        idx += 1;
      }
      const f0 = clip[idx];
      const f1 = clip[Math.min(clip.length - 1, idx + 1)];
      const span = Math.max(0.0001, f1.t - f0.t);
      const alpha = f1 === f0 ? 0 : Math.max(0, Math.min(1, (t - f0.t) / span));

      for (let i = 0; i < live3.players.length && i < 22; i++) {
        live3.players[i].x = f0.xs[i] + (f1.xs[i] - f0.xs[i]) * alpha;
        live3.players[i].y = f0.ys[i] + (f1.ys[i] - f0.ys[i]) * alpha;
      }

      live3.ballX = f0.ballX + (f1.ballX - f0.ballX) * alpha;
      live3.ballY = f0.ballY + (f1.ballY - f0.ballY) * alpha;
      live3.ballHeight = f0.ballHeight + (f1.ballHeight - f0.ballHeight) * alpha;
      live3.ballTargetX = f1.ballTargetX;
      live3.ballTargetY = f1.ballTargetY;
      live3.showPassLine = f1.showPassLine;
      live3.possession = f1.possession;
      live3.carrierIdx = f1.carrierIdx;
      live3.celebrating = false;
      live3.scoringSide = null;
      live3.celebratorIdx = null;
      live3.shakeTimer = 0;
      live3.netRippleLeft = f0.netRippleLeft + (f1.netRippleLeft - f0.netRippleLeft) * alpha;
      live3.netRippleRight = f0.netRippleRight + (f1.netRippleRight - f0.netRippleRight) * alpha;
      live3.goalFlashPulse = f0.goalFlashPulse + (f1.goalFlashPulse - f0.goalFlashPulse) * alpha;
      live3.shotTrailActive = f1.shotTrailActive;
      live3.kickPlayerIdx = f1.kickPlayerIdx;
      live3.kickAmount = f1.kickAmount;
      live3.headerPlayerIdx = f1.headerPlayerIdx;
      live3.headerAmount = f1.headerAmount;
      live3.tacklePlayerIdx = f1.tacklePlayerIdx;
      live3.tackleAmount = f1.tackleAmount;
      live3.crowdExcitement = r.kind === 'goal' ? 0.72 : 0.4;
      live3.gkDiveSide = f1.gkDiveSide;
      live3.gkDiveDir = f1.gkDiveDir;
      live3.gkDiveAmount = f1.gkDiveAmount;
      live3.isRunning = true;
      return;
    }

    const loft = Math.sin(s.ballProgress * Math.PI) * s.ballHeight;
    live3.ballX = s.ballX;
    live3.ballY = s.ballY;
    live3.ballHeight = loft;
    live3.ballTargetX = s.ballTargetX;
    live3.ballTargetY = s.ballTargetY;
    live3.showPassLine = startedRef.current && s.ballProgress < 0.94 && !finishedRef.current;
    live3.possession = s.possession;
    live3.carrierIdx = s.carrierIdx;
    live3.celebrating = s.goalFlashTimer > 0;
    live3.scoringSide = s.scoringSide;
    live3.celebratorIdx = s.celebratorIdx;
    live3.shakeTimer = s.shakeTimer;
    live3.netRippleLeft = s.netRippleLeft;
    live3.netRippleRight = s.netRippleRight;
    live3.goalFlashPulse = s.goalFlashPulse;
    live3.shotTrailActive = s.shotTrailActive && s.ballProgress < 0.98;
    live3.kickPlayerIdx = s.kickTimer > 0 ? s.kickPlayerIdx : -1;
    live3.kickAmount = s.kickTimer > 0 ? Math.min(1, s.kickTimer / 0.34) : 0;
    live3.headerPlayerIdx = s.headerTimer > 0 ? s.headerPlayerIdx : -1;
    live3.headerAmount = s.headerTimer > 0 ? Math.min(1, s.headerTimer / 0.54) : 0;
    live3.tacklePlayerIdx = s.tackleTimer > 0 ? s.tacklePlayerIdx : -1;
    live3.tackleAmount = s.tackleTimer > 0 ? Math.min(1, s.tackleTimer / 0.54) : 0;
    live3.crowdExcitement = s.crowdExcitement;
    live3.gkDiveSide = s.gkDiveTimer > 0 ? s.gkDiveSide : null;
    live3.gkDiveDir = s.gkDiveDir;
    live3.gkDiveAmount = s.gkDiveTimer > 0 ? Math.min(1, s.gkDiveTimer / 0.88) : 0;
    live3.isRunning = startedRef.current && !finishedRef.current;
  };

  // Emit short 1.2s Turkish reaction bubble above the player's 3D head
  const emitBubble = (
    playerId: string | undefined,
    text: string,
    variant: ReactionBubble['variant'],
    duration = 1200,
    force = false
  ) => {
    if (!playerId) return;
    const now = performance.now();
    if (!force && now - simRef.current.lastBubbleTime < 900) return;
    simRef.current.lastBubbleTime = now;
    const list = live3DRef.current.bubbles.filter((b) => b.expiresAt > now && b.playerId !== playerId);
    list.unshift({
      id: `${playerId}_${now}`,
      playerId,
      text,
      variant,
      expiresAt: now + duration,
      duration,
    });
    live3DRef.current.bubbles = list.slice(0, 3);
  };

  // Reset match state on fixture change
  useEffect(() => {
    const hStarters = getStarters(homeClub);
    const aStarters = getStarters(awayClub);
    const initialMinuteFloat =
      isOnlineOfficial && syncKickoffAtMs
        ? Math.max(0, (Date.now() - syncKickoffAtMs) / 1000) * NORMAL_SPEED_MULT
        : 0;
    const initialStoppage = Math.floor(Math.random() * 5) + 1;
    const alreadyFinished = isOnlineOfficial && syncKickoffAtMs && initialMinuteFloat >= 90 + initialStoppage;

    setStarted(autoStart || isOnlineOfficial);
    startedRef.current = autoStart || isOnlineOfficial;
    setPaused(false);
    pausedRef.current = false;
    setFinished(Boolean(alreadyFinished));
    finishedRef.current = Boolean(alreadyFinished);
    setMinute(Math.min(90 + initialStoppage, Math.floor(initialMinuteFloat)));
    setStoppageAdded(0);
    setHomeGoals(0);
    setAwayGoals(0);
    setHomeReds(0);
    setAwayReds(0);
    setGoalBanner(null);
    setSetPieceLabel(null);
    setSubsUsed(0);
    setSubOutId(null);
    setSubInId(null);
    setShowSubModal(false);
    setShowTacticsMenu(false);
    setActiveTacticId(userClub.tacticPreset ?? 'dengeli');
    opponentTacticRef.current = opponentClub.tacticPreset ?? 'dengeli';
    appliedRemoteSubsRef.current.clear();
    onlineFinishSyncedRef.current = false;
    speedMultiplierRef.current = NORMAL_SPEED_MULT;
    setFastMode(false);
    setHomeStats({ shots: 0, onTarget: 0, corners: 0, possTicks: 1 });
    setAwayStats({ shots: 0, onTarget: 0, corners: 0, possTicks: 1 });
    setLiveHomeStarters(hStarters);
    setLiveHomeBench(getBench(homeClub));
    setLiveAwayStarters(aStarters);
    setLiveAwayBench(getBench(awayClub));

    const s = simRef.current;
    s.nodes = buildNodes(hStarters, aStarters);
    s.ballX = 0.5;
    s.ballY = 0.5;
    s.ballStartX = 0.5;
    s.ballStartY = 0.5;
    s.ballTargetX = 0.5;
    s.ballTargetY = 0.5;
    s.ballProgress = 1;
    s.ballHeight = 0;
    s.passChain = 0;
    s.minuteFloat = Math.min(90 + initialStoppage, initialMinuteFloat);
    s.lastTickMinute = Math.floor(s.minuteFloat);
    s.stoppageMinutes = initialStoppage;
    s.stoppageAnnounced = false;
    s.goalFlashTimer = 0;
    s.celebratorIdx = null;
    s.scoringSide = null;
    s.shakeTimer = 0;
    s.netRippleLeft = 0;
    s.netRippleRight = 0;
    s.goalFlashPulse = 0;
    s.lastConcededTeamId = null;
    s.phase = { kind: 'open' };
    s.goalScorers = [];
    s.events = [];
    s.homeGoals = 0;
    s.awayGoals = 0;
    s.homeYellows = 0;
    s.awayYellows = 0;
    s.homeReds = 0;
    s.awayReds = 0;
    s.homeShots = 0;
    s.awayShots = 0;
    s.homeOnTarget = 0;
    s.awayOnTarget = 0;
    s.homeCorners = 0;
    s.awayCorners = 0;
    s.homePoss = 1;
    s.awayPoss = 1;
    s.possession = 'home';
    s.carrierIdx = 6;
    s.passTargetIdx = null;
    s.lastPassEventMin = -1;
    s.lastCardEventMin = -1;
    s.draggingPlayerId = null;
    s.ballCurve = 0;
    s.shotTrailActive = false;
    s.kickPlayerIdx = -1;
    s.kickTimer = 0;
    s.headerPlayerIdx = -1;
    s.headerTimer = 0;
    s.tacklePlayerIdx = -1;
    s.tackleTimer = 0;
    s.crowdExcitement = 0;
    s.gkDiveSide = null;
    s.gkDiveDir = 0;
    s.gkDiveTimer = 0;
    s.oneTwoReturnIdx = null;
    s.attackPhase = 'buildup';
    s.holdTimer = 0;
    s.pendingGoalReplay = null;
    s.pendingShotCheck = { active: false, fromSetPiece: false };
    s.pendingPostRebound = null;
    s.pendingNetBounce = null;
    s.latePushActive = false;
    s.uiDirty = false;
    s.uiForceFlush = false;
    s.lastUiSyncMs = 0;
    live3DRef.current.bubbles = [];
    live3DRef.current.pendingSplashes = [];
    clearReplayMemory();
    syncLive3DState();
  }, [fixture.id]);

  // Listen to fullscreen changes
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Close Tactics dropdown on outside click
  useEffect(() => {
    if (!showTacticsMenu) return;
    const onPointerDown = (e: MouseEvent) => {
      if (tacticsMenuRef.current && !tacticsMenuRef.current.contains(e.target as Node)) {
        setShowTacticsMenu(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [showTacticsMenu]);

  // Subscribe to opponent live tactic & substitution updates in official online matches
  useEffect(() => {
    if (!isOnlineOfficial || !liveMatchKey) return;
    const unsub = subscribeLiveMatchState(liveMatchKey, (remote) => {
      if (!remote) return;
      const s = simRef.current;

      // Sync opponent tactic preset immediately into live simulation & player slots
      const remoteOppTactic = opponentSide === 'home' ? remote.homeTactic : remote.awayTactic;
      if (remoteOppTactic && TACTIC_PRESET_MAP[remoteOppTactic] && remoteOppTactic !== opponentTacticRef.current) {
        opponentTacticRef.current = remoteOppTactic;
        const preset = TACTIC_PRESET_MAP[remoteOppTactic];
        const slots = FORMATIONS[preset.formation] ?? FORMATIONS['4-3-3'];
        const oppClub = opponentSide === 'home' ? homeClubRef.current : awayClubRef.current;
        s.nodes.forEach((n) => {
          if (n.team !== opponentSide || n.sentOff) return;
          const custom = oppClub.customPositions?.[n.player.id];
          const slot = slots[n.slotIndex] ?? slots[slots.length - 1];
          const ownX = custom ? custom.x : slot.x;
          const ownY = custom ? custom.y : slot.y;
          n.baseX = n.team === 'home' ? ownX : 1 - ownX;
          n.baseY = n.team === 'home' ? ownY : 1 - ownY;
        });
        const ev: MatchEvent = {
          minute: Math.max(1, Math.floor(s.minuteFloat)),
          type: 'pass',
          clubId: oppClub.id,
          text: `Canlı taktik değişikliği (${oppClub.shortName}): ${preset.name} düzenine geçildi.`,
        };
        s.events = [ev, ...s.events].slice(0, 12);
        s.uiDirty = true;
        s.uiForceFlush = true;
      }

      // Sync opponent substitutions immediately into live simulation nodes & strength
      const remoteOppSubs = opponentSide === 'home' ? remote.homeSubs : remote.awaySubs;
      if (Array.isArray(remoteOppSubs) && remoteOppSubs.length > 0) {
        const oppClub = opponentSide === 'home' ? homeClubRef.current : awayClubRef.current;
        for (const token of remoteOppSubs) {
          if (appliedRemoteSubsRef.current.has(token)) continue;
          appliedRemoteSubsRef.current.add(token);
          const [outId, inId, minStr] = token.split('|');
          if (!outId || !inId) continue;
          const inP = oppClub.players.find((p) => p.id === inId);
          const node = s.nodes.find((n) => n.team === opponentSide && n.player.id === outId);
          if (!inP || !node || node.sentOff) continue;
          const outName = node.player.name;
          const outNum = node.player.shirtNumber;
          node.player = inP;
          node.stamina = inP.fitness;
          node.yellowCards = 0;
          if (opponentSide === 'home') {
            setLiveHomeStarters((prev) => prev.map((p) => (p.id === outId ? { ...inP, isStarter: true, slotIndex: p.slotIndex } : p)));
            setLiveHomeBench((prev) => prev.filter((p) => p.id !== inId));
          } else {
            setLiveAwayStarters((prev) => prev.map((p) => (p.id === outId ? { ...inP, isStarter: true, slotIndex: p.slotIndex } : p)));
            setLiveAwayBench((prev) => prev.filter((p) => p.id !== inId));
          }
          const subMin = Number(minStr) || Math.max(1, Math.floor(s.minuteFloat));
          const subEvent: MatchEvent = {
            minute: subMin,
            type: 'sub',
            clubId: oppClub.id,
            text: `Değişiklik (${oppClub.shortName}): #${outNum} ${outName} çıktı, #${inP.shirtNumber} ${inP.name} oyuna girdi.`,
          };
          s.events = [subEvent, ...s.events].slice(0, 12);
          s.uiDirty = true;
          s.uiForceFlush = true;
        }
      }

      // If opponent finished already (or user rejoined right after final whistle), align end state safely
      if (remote.status === 'finished' && !finishedRef.current && s.minuteFloat >= 88) {
        s.minuteFloat = 90 + s.stoppageMinutes;
        finishedRef.current = true;
        setFinished(true);
        setMinute(90 + s.stoppageMinutes);
        s.uiDirty = true;
        s.uiForceFlush = true;
      }
    });
    return () => unsub();
  }, [isOnlineOfficial, liveMatchKey, opponentSide]);

  // Switch tactic live and reposition user players immediately
  const handleLiveTacticChange = (presetId: TacticPresetId) => {
    setActiveTacticId(presetId);
    tacticRef.current = presetId;
    const preset = TACTIC_PRESET_MAP[presetId];
    const slots = FORMATIONS[preset.formation] ?? FORMATIONS['4-3-3'];
    simRef.current.nodes.forEach((n) => {
      if (n.team !== userSide || n.sentOff) return;
      const custom = userClub.customPositions?.[n.player.id];
      const slot = slots[n.slotIndex] ?? slots[slots.length - 1];
      const ownX = custom ? custom.x : slot.x;
      const ownY = custom ? custom.y : slot.y;
      n.baseX = n.team === 'home' ? ownX : 1 - ownX;
      n.baseY = n.team === 'home' ? ownY : 1 - ownY;
    });
    onSelectTacticPreset?.(userClubId, presetId);
    if (isOnlineOfficial && liveMatchKey) {
      updateLiveMatchTactic(liveMatchKey, userSide, presetId).catch(() => {});
    }
    const ev: MatchEvent = {
      minute: Math.max(1, minute),
      type: 'pass',
      clubId: userClubId,
      text: `Taktik değişikliği (${userClub.shortName}): ${preset.name} düzenine geçildi.`,
    };
    simRef.current.events = [ev, ...simRef.current.events].slice(0, 12);
    simRef.current.uiDirty = true;
    simRef.current.uiForceFlush = true;
  };

  // Main Realistic Live Match Simulation Loop (drives live3DRef directly; React UI flushes on events or <= 2Hz!)
  useEffect(() => {
    let disposed = false;
    let rafId = 0;
    let lastTime = performance.now();
    let lastSyncedMinute = -1;
    let lastSyncedHomeGoals = -1;
    let lastSyncedAwayGoals = -1;
    let lastSyncedHomeReds = -1;
    let lastSyncedAwayReds = -1;
    let lastSyncedSetPiece: string | null = null;
    let lastSyncedStatsKey = '';
    // Pre-allocated scratch array for outfield player indices (zero per-frame alloc!)
    const teamIndices: number[] = [];

    const homeBonus = !isFriendly && onlineBonusActive && isUserHome ? 1.015 : 1.0;
    const awayBonus = !isFriendly && onlineBonusActive && !isUserHome ? 1.015 : 1.0;
    const getLiveTeamStrength = (side: 'home' | 'away') => {
      const s = simRef.current;
      let sum = 0;
      let count = 0;
      for (const n of s.nodes) {
        if (n.team !== side || n.sentOff) continue;
        const fatigueFactor = 0.9 + 0.1 * Math.max(0, Math.min(1, n.stamina / 100));
        sum += n.player.rating * fatigueFactor;
        count += 1;
      }
      const fallback = side === 'home' ? getClubRating(homeClubRef.current) : getClubRating(awayClubRef.current);
      const avg = count > 0 ? sum / count : fallback;
      const bonus = side === 'home' ? homeBonus : awayBonus;
      const homeEdge = side === 'home' ? 2.2 : 0;
      return avg * bonus + homeEdge;
    };

    const flushUiState = (nowMs: number, force = false) => {
      const s = simRef.current;
      // Strict <= 150ms value-change-only React state flush decoupled from animation ticks
      if (!force && (!s.uiDirty || nowMs - s.lastUiSyncMs < 150)) return;
      s.uiDirty = false;
      s.uiForceFlush = false;
      s.lastUiSyncMs = nowMs;

      const curMin = Math.floor(s.minuteFloat);
      if (curMin !== lastSyncedMinute) {
        lastSyncedMinute = curMin;
        setMinute(curMin);
      }
      if (s.homeGoals !== lastSyncedHomeGoals) {
        lastSyncedHomeGoals = s.homeGoals;
        setHomeGoals(s.homeGoals);
      }
      if (s.awayGoals !== lastSyncedAwayGoals) {
        lastSyncedAwayGoals = s.awayGoals;
        setAwayGoals(s.awayGoals);
      }
      if (s.homeReds !== lastSyncedHomeReds) {
        lastSyncedHomeReds = s.homeReds;
        setHomeReds(s.homeReds);
      }
      if (s.awayReds !== lastSyncedAwayReds) {
        lastSyncedAwayReds = s.awayReds;
        setAwayReds(s.awayReds);
      }
      const spLabel = s.phase.kind !== 'open' ? s.phase.label : null;
      if (spLabel !== lastSyncedSetPiece) {
        lastSyncedSetPiece = spLabel;
        setSetPieceLabel(spLabel);
      }
      const statsKey = `${s.homeShots}_${s.homeOnTarget}_${s.homeCorners}_${s.homePoss}_${s.awayShots}_${s.awayOnTarget}_${s.awayCorners}_${s.awayPoss}`;
      if (statsKey !== lastSyncedStatsKey) {
        lastSyncedStatsKey = statsKey;
        setHomeStats({ shots: s.homeShots, onTarget: s.homeOnTarget, corners: s.homeCorners, possTicks: s.homePoss });
        setAwayStats({ shots: s.awayShots, onTarget: s.awayOnTarget, corners: s.awayCorners, possTicks: s.awayPoss });
      }
    };

    const addEvent = (ev: MatchEvent, immediate = false) => {
      const s = simRef.current;
      s.events = [ev, ...s.events].slice(0, 12);
      s.uiDirty = true;
      if (immediate) s.uiForceFlush = true;
    };

    const spawnSplash = (nx: number, ny: number) => {
      if (weatherRef.current !== 'rain') return;
      live3DRef.current.pendingSplashes.push({ x: nx, y: ny });
      if (live3DRef.current.pendingSplashes.length > 8) {
        live3DRef.current.pendingSplashes.shift();
      }
    };

    const launchBall = (
      fromX: number,
      fromY: number,
      toX: number,
      toY: number,
      targetIdx: number | null,
      spd = 1.15,
      height = 0.08,
      curve = 0,
      showTrail = false,
      kickerIdx = -1
    ) => {
      const s = simRef.current;
      const safeFromX = Math.max(-0.02, Math.min(1.02, fromX));
      const safeFromY = Math.max(0.01, Math.min(0.99, fromY));
      const safeToX = Math.max(-0.02, Math.min(1.02, toX));
      const safeToY = Math.max(0.01, Math.min(0.99, toY));
      // Realistic distance-scaled ball velocity: short crisp passes zip quickly, long switches & shots scale naturally
      const flightDist = Math.max(0.08, Math.hypot(safeToX - safeFromX, safeToY - safeFromY));
      const baseTempo = showTrail ? 0.62 : height > 0.28 ? 0.42 : 0.36;
      const distScaledSpd = Math.max(0.62, Math.min(2.85, (baseTempo * spd) / flightDist));
      const isRain = weatherRef.current === 'rain';
      const wetBoost = isRain && height < 0.28 ? 1.24 : isRain ? 1.06 : 1.0;
      s.ballStartX = safeFromX;
      s.ballStartY = safeFromY;
      s.ballTargetX = safeToX;
      s.ballTargetY = safeToY;
      s.ballProgress = 0;
      s.ballSpeed = distScaledSpd * wetBoost;
      s.ballHeight = height;
      s.ballCurve = curve;
      s.shotTrailActive = showTrail;
      s.passTargetIdx = targetIdx;
      if (kickerIdx >= 0) {
        s.kickPlayerIdx = kickerIdx;
        s.kickTimer = showTrail ? 0.34 : 0.2;
      }
      if (isRain && height < 0.35) spawnSplash(fromX, fromY);
    };

    const findNearestPlayerIdx = (team: 'home' | 'away', x: number, y: number, skipGK = true): number => {
      const s = simRef.current;
      let bestIdx = -1;
      let bestD = Infinity;
      s.nodes.forEach((n, idx) => {
        if (n.team !== team || n.sentOff) return;
        if (skipGK && n.slotIndex === 0) return;
        const d = Math.hypot(n.x - x, n.y - y);
        if (d < bestD) {
          bestD = d;
          bestIdx = idx;
        }
      });
      return bestIdx >= 0 ? bestIdx : team === 'home' ? 0 : 11;
    };

    const findKickoffPair = (team: 'home' | 'away'): { takerIdx: number; partnerIdx: number } => {
      const s = simRef.current;
      let takerIdx = -1;
      let partnerIdx = -1;
      for (let i = 0; i < s.nodes.length; i++) {
        const n = s.nodes[i];
        if (n.team !== team || n.sentOff || n.slotIndex === 0) continue;
        if (n.player.group === 'FWD') takerIdx = i;
      }
      if (takerIdx < 0) takerIdx = findNearestPlayerIdx(team, 0.5, 0.5, true);
      for (let i = 0; i < s.nodes.length; i++) {
        const n = s.nodes[i];
        if (n.team !== team || n.sentOff || n.slotIndex === 0 || i === takerIdx) continue;
        if (n.player.group === 'MID') {
          partnerIdx = i;
          break;
        }
      }
      if (partnerIdx < 0) {
        for (let i = 0; i < s.nodes.length; i++) {
          const n = s.nodes[i];
          if (n.team !== team || n.sentOff || n.slotIndex === 0 || i === takerIdx) continue;
          partnerIdx = i;
          break;
        }
      }
      return { takerIdx, partnerIdx: partnerIdx >= 0 ? partnerIdx : takerIdx };
    };

    const getKickoffTarget = (
      n: SimPlayerNode,
      idx: number,
      teamTaking: 'home' | 'away',
      takerIdx: number,
      partnerIdx: number
    ): { tx: number; ty: number } => {
      const isHome = n.team === 'home';
      if (n.slotIndex === 0) {
        return { tx: isHome ? 0.045 : 0.955, ty: 0.5 };
      }
      if (n.team === teamTaking && idx === takerIdx) {
        return { tx: isHome ? 0.488 : 0.512, ty: 0.5 };
      }
      if (n.team === teamTaking && idx === partnerIdx) {
        return { tx: isHome ? 0.468 : 0.532, ty: 0.545 };
      }
      let tx = isHome
        ? Math.min(0.45, Math.max(0.11, n.baseX * 0.9 + 0.02))
        : Math.max(0.55, Math.min(0.89, 0.98 - (1 - n.baseX) * 0.9));
      const ty = Math.max(0.1, Math.min(0.9, n.baseY));
      // Keep non-takers strictly outside center circle (r ~ 0.11 in normalized space)
      if (Math.hypot(tx - 0.5, ty - 0.5) < 0.115) {
        tx = isHome ? Math.min(tx, 0.375) : Math.max(tx, 0.625);
      }
      return { tx, ty };
    };

    const beginKickoffReset = (team: 'home' | 'away', label: string, commentary?: string) => {
      const s = simRef.current;
      const fast = speedMultiplierRef.current > 3;
      const { takerIdx, partnerIdx } = findKickoffPair(team);
      s.possession = team;
      s.carrierIdx = takerIdx;
      s.passChain = 0;
      s.oneTwoReturnIdx = null;
      s.holdTimer = 0;
      s.pendingShotCheck = { active: false, fromSetPiece: false };
      s.ballX = 0.5;
      s.ballY = 0.5;
      s.ballStartX = 0.5;
      s.ballStartY = 0.5;
      s.ballTargetX = 0.5;
      s.ballTargetY = 0.5;
      s.ballProgress = 1;
      s.ballHeight = 0;
      s.shotTrailActive = false;
      s.phase = {
        kind: 'kickoff_reset',
        team,
        elapsed: 0,
        maxWait: fast ? 1.0 : 2.5,
        takerIdx,
        partnerIdx,
        label,
      };
      s.uiDirty = true;
      s.uiForceFlush = true;
      if (commentary) {
        const club = team === 'home' ? homeClubRef.current : awayClubRef.current;
        addEvent({
          minute: Math.max(1, Math.floor(s.minuteFloat)),
          type: 'whistle',
          clubId: club.id,
          text: commentary,
        }, true);
      }
    };

    const startSetPiece = (
      kind: 'throw_in' | 'corner' | 'goal_kick' | 'free_kick' | 'kickoff',
      team: 'home' | 'away',
      spotX: number,
      spotY: number,
      label: string,
      commentary: string
    ) => {
      const s = simRef.current;
      const club = team === 'home' ? homeClubRef.current : awayClubRef.current;
      const takerIdx =
        kind === 'goal_kick'
          ? team === 'home'
            ? 0
            : 11
          : findNearestPlayerIdx(team, spotX, spotY, true);

      s.possession = team;
      s.carrierIdx = takerIdx;
      s.ballX = spotX;
      s.ballY = spotY;
      s.ballStartX = spotX;
      s.ballStartY = spotY;
      s.ballTargetX = spotX;
      s.ballTargetY = spotY;
      s.ballProgress = 1;
      s.ballHeight = 0;
      s.passChain = 0;
      s.phase = {
        kind,
        team,
        spotX,
        spotY,
        timer: kind === 'free_kick' || kind === 'corner' ? 1.6 : kind === 'throw_in' ? 1.25 : 1.15,
        label,
        takerIdx,
      };
      s.uiDirty = true;
      s.uiForceFlush = true;
      addEvent({
        minute: Math.max(1, Math.floor(s.minuteFloat)),
        type: kind === 'kickoff' ? 'whistle' : kind,
        clubId: club.id,
        text: commentary,
      }, true);

      if (kind === 'corner' || kind === 'free_kick') {
        playCrowdSwell(mutedRef.current);
        emitVoice(kind, { team: club.shortName });
      }
      if (kind === 'throw_in' || kind === 'goal_kick' || kind === 'free_kick') playWhistle(mutedRef.current, false);
    };

    const resolveShot = (
      attackingSide: 'home' | 'away',
      shooterIdx: number,
      fromSetPiece = false,
      isHeader = false
    ) => {
      const s = simRef.current;
      const curMin = Math.max(1, Math.floor(s.minuteFloat));
      const atkClub = attackingSide === 'home' ? homeClubRef.current : awayClubRef.current;
      const defClub = attackingSide === 'home' ? awayClubRef.current : homeClubRef.current;
      const defSide: 'home' | 'away' = attackingSide === 'home' ? 'away' : 'home';

      const userPreset = TACTIC_PRESET_MAP[tacticRef.current] ?? TACTIC_PRESET_MAP.dengeli;
      const oppPreset =
        TACTIC_PRESET_MAP[
          isOnlineOfficial
            ? opponentTacticRef.current
            : (userSide === 'home' ? awayClubRef.current.tacticPreset : homeClubRef.current.tacticPreset)
        ] ?? TACTIC_PRESET_MAP.dengeli;
      const homePreset = userSide === 'home' ? userPreset : oppPreset;
      const awayPreset = userSide === 'away' ? userPreset : oppPreset;

      // Live strength recalculated from active on-pitch nodes (so substitutions & stamina affect odds immediately!)
      const hPower =
        getLiveTeamStrength('home') +
        (homePreset.attackPush - homePreset.defendLine) * 8.5 +
        (homePreset.pressDistance - 0.5) * 4.5 -
        s.homeReds * 7;
      const aPower =
        getLiveTeamStrength('away') +
        (awayPreset.attackPush - awayPreset.defendLine) * 8.5 +
        (awayPreset.pressDistance - 0.5) * 4.5 -
        s.awayReds * 7;

      const shooterNode = s.nodes[shooterIdx];
      if (!shooterNode || shooterNode.sentOff) return;
      const assistPool = s.nodes.filter(
        (n, idx) => n.team === attackingSide && !n.sentOff && idx !== shooterIdx && n.slotIndex !== 0
      );
      const assister = assistPool.length && Math.random() < 0.72 ? pick(assistPool).player : undefined;

      if (attackingSide === 'home') s.homeShots += 1;
      else s.awayShots += 1;

      if (isHeader) {
        s.headerPlayerIdx = shooterIdx;
        s.headerTimer = 0.54;
        emitBubble(shooterNode.player.id, 'Kafa vuruşu!', 'pass', 1000);
      }
      playCrowdSwell(mutedRef.current);
      s.crowdExcitement = Math.max(s.crowdExcitement, 0.68);

      const atkPreset = attackingSide === 'home' ? homePreset : awayPreset;
      const defPreset = attackingSide === 'home' ? awayPreset : homePreset;
      const baseGoalProb = fromSetPiece ? 0.21 : 0.21;
      const ratingDiffBonus = (attackingSide === 'home' ? hPower - aPower : aPower - hPower) * 0.012;
      const shootBonus = (atkPreset.shootTendency - 1) * 0.045;
      // High press exposes space behind against counters while deep block lowers open-play shot quality
      const tacticalEdge = (atkPreset.attackPush - defPreset.defendLine) * 0.045 + (atkPreset.pressDistance - defPreset.pressDistance) * 0.028;
      const rainBonus = weatherRef.current === 'rain' ? 0.025 : 0;
      const goalProb = Math.max(0.09, Math.min(0.42, baseGoalProb + ratingDiffBonus + shootBonus + tacticalEdge + rainBonus));
      const postProb = 0.095;

      const goalX = attackingSide === 'home' ? 0.995 : 0.005;
      const goalBackNetX = attackingSide === 'home' ? 1.012 : -0.012;
      const distFromGoal = Math.abs(goalX - shooterNode.x);
      const isLongShot = !fromSetPiece && !isHeader && distFromGoal > 0.24;
      const isFinesse = !fromSetPiece && !isHeader && distFromGoal >= 0.14 && distFromGoal <= 0.30 && Math.random() < 0.48;
      if (isLongShot) {
        emitVoice('long_shot', { playerName: shooterNode.player.name, team: atkClub.shortName });
      }
      const targetCornerY = 0.43 + (Math.random() < 0.5 ? 0 : 0.14);
      const swerveMag = isFinesse ? 0.088 : 0.045 + Math.random() * 0.04;
      const swerve = (targetCornerY > 0.5 ? 1 : -1) * swerveMag;
      const diveDir = targetCornerY > 0.5 ? (defSide === 'home' ? -1 : 1) : (defSide === 'home' ? 1 : -1);
      const shotSpd = isLongShot ? (isFinesse ? 1.56 : 1.88) : isFinesse ? 1.44 : 1.48;
      const roll = Math.random();

      if (roll < goalProb) {
        if (attackingSide === 'home') {
          s.homeGoals += 1;
          s.homeOnTarget += 1;
          s.netRippleRight = 1.0;
        } else {
          s.awayGoals += 1;
          s.awayOnTarget += 1;
          s.netRippleLeft = 1.0;
        }
        s.crowdExcitement = 1.0;
        s.goalScorers.push({
          clubId: atkClub.id,
          playerName: shooterNode.player.name,
          assistName: assister?.name,
        });
        s.gkDiveSide = defSide;
        s.gkDiveDir = diveDir;
        s.gkDiveTimer = 0.88;
        launchBall(
          s.ballX,
          s.ballY,
          goalBackNetX,
          targetCornerY,
          null,
          shotSpd,
          isHeader ? 0.28 : isFinesse ? 0.26 : 0.22,
          swerve,
          true,
          isHeader ? -1 : shooterIdx
        );
        s.pendingNetBounce = {
          active: true,
          bounceX: attackingSide === 'home' ? 0.996 : 0.004,
          bounceY: Math.max(0.44, Math.min(0.56, targetCornerY + (Math.random() - 0.5) * 0.03)),
          side: attackingSide,
        };
        s.goalFlashTimer = speedMultiplierRef.current > 3 ? 0.6 : 1.4;
        s.goalFlashPulse = 1.0;
        s.lastConcededTeamId = defSide;
        s.scoringSide = attackingSide;
        s.celebratorIdx = shooterIdx;
        s.celebrationCorner = {
          x: attackingSide === 'home' ? 0.91 : 0.09,
          y: Math.random() < 0.5 ? 0.1 : 0.9,
        };
        emitBubble(shooterNode.player.id, 'GOOOL!', 'goal', 1600, true);
        setGoalBanner({
          scorer: shooterNode.player.name,
          assist: assister?.name,
          clubName: atkClub.shortName,
          color: atkClub.primaryColor,
          scoreText: `${homeClubRef.current.shortName} ${s.homeGoals} - ${s.awayGoals} ${awayClubRef.current.shortName}`,
        });
        addEvent({
          minute: curMin,
          type: 'goal',
          clubId: atkClub.id,
          playerName: shooterNode.player.name,
          assistName: assister?.name,
          text: isHeader
            ? `GOOOL! ${shooterNode.player.name} muhteşem yükselip kafayla ağları sarstı!`
            : fromSetPiece
              ? `GOOOL! Duran toptan ${shooterNode.player.name} muhteşem bir gol attı!`
              : assister
                ? `GOOOL! ${assister.name} harika pas verdi, ${shooterNode.player.name} falsolu vuruşla ağları sarstı!`
                : `GOOOL! ${shooterNode.player.name} nefis bir vuruşla fileleri havalandırdı!`,
        }, true);
        playGoalCheer(mutedRef.current);
        emitVoice('goal', {
          playerName: shooterNode.player.name,
          assistName: assister?.name,
          team: atkClub.shortName,
        });

        // Strict goal phase: celebrate brief ball-into-net moment first, then 1x Goal Replay -> Kickoff!
        const fast = speedMultiplierRef.current > 3;
        s.pendingGoalReplay = {
          scoringTeam: attackingSide,
          concedingTeam: defSide,
          scorer: shooterNode.player.name,
          assist: assister?.name,
          clubName: atkClub.shortName,
          clubColor: atkClub.primaryColor,
          scoreText: `${homeClubRef.current.shortName} ${s.homeGoals} - ${s.awayGoals} ${awayClubRef.current.shortName}`,
        };
        s.phase = {
          kind: 'goal_celebration',
          scoringTeam: attackingSide,
          concedingTeam: defSide,
          timer: fast ? 0.55 : 1.15,
          label: 'GOOOL!',
        };
        s.uiDirty = true;
        s.uiForceFlush = true;
      } else if (roll < goalProb + postProb) {
        if (attackingSide === 'home') s.homeOnTarget += 1;
        else s.awayOnTarget += 1;
        const postY = Math.random() < 0.5 ? 0.432 : 0.568;
        const reboundX = attackingSide === 'home' ? 0.74 : 0.26;
        const reboundY = 0.24 + Math.random() * 0.52;
        const recvIdx = findNearestPlayerIdx(defSide, reboundX, reboundY, true);
        s.gkDiveSide = defSide;
        s.gkDiveDir = diveDir;
        s.gkDiveTimer = 0.85;
        // Stage 1: Fire ball directly onto the exact goalpost/crossbar first!
        launchBall(
          s.ballX,
          s.ballY,
          goalX,
          postY,
          null,
          shotSpd * 1.1,
          0.28,
          swerve * 0.6,
          true,
          isHeader ? -1 : shooterIdx
        );
        s.pendingPostRebound = {
          active: true,
          reboundX,
          reboundY,
          recvIdx,
          defSide,
          postX: goalX,
          postY,
          shooterId: shooterNode.player.id,
          swerve: swerve * 0.4,
        };
        emitVoice('post', { playerName: shooterNode.player.name, team: atkClub.shortName });
        addEvent({
          minute: curMin,
          type: 'post',
          clubId: atkClub.id,
          playerName: shooterNode.player.name,
          text: `DİREKTEN DÖNDÜ! ${shooterNode.player.name} sert vurdu, top metal direkten oyun alanına döndü!`,
        }, true);
      } else if (roll < goalProb + postProb + 0.34) {
        if (attackingSide === 'home') s.homeOnTarget += 1;
        else s.awayOnTarget += 1;
        const defGK = s.nodes.find((n) => n.team === defSide && n.slotIndex === 0);
        // Dramatic full-stretch goalkeeper plonjon dive!
        s.gkDiveSide = defSide;
        s.gkDiveDir = diveDir;
        s.gkDiveTimer = 0.88;
        if (!isHeader) {
          s.kickPlayerIdx = shooterIdx;
          s.kickTimer = 0.34;
        }
        playSaveSound(mutedRef.current);
        emitVoice('save', { playerName: defGK?.player.name, team: defClub.shortName });
        emitBubble(defGK?.player.id, 'Müthiş kurtarış!', 'save', 1400, true);
        const parryToCorner = weatherRef.current === 'rain' ? Math.random() < 0.72 : Math.random() < 0.55;

        if (parryToCorner) {
          const cornerX = attackingSide === 'home' ? 0.99 : 0.01;
          const cornerY = targetCornerY < 0.5 ? 0.02 : 0.98;
          if (attackingSide === 'home') s.homeCorners += 1;
          else s.awayCorners += 1;
          startSetPiece(
            'corner',
            attackingSide,
            cornerX,
            cornerY,
            'KORNER',
            `Korner! ${shooterNode.player.name} köşeye vurdu, ${defGK?.player.name ?? 'kaleci'} uçarak parmaklarının ucuyla kornere çeldi!`
          );
          launchBall(
            defSide === 'home' ? 0.04 : 0.96,
            targetCornerY,
            cornerX,
            cornerY,
            null,
            1.45,
            0.22,
            0,
            true
          );
        } else {
          // Realistic directional rebound angled away from the keeper's diving corner & incoming shot vector
          const deflectDirY = targetCornerY < 0.5 ? -1 : 1;
          const reboundDist = weatherRef.current === 'rain' ? 0.25 : 0.21;
          const clearX = Math.max(0.14, Math.min(0.86, defSide === 'home' ? 0.05 + reboundDist : 0.95 - reboundDist));
          const clearY = Math.max(0.12, Math.min(0.88, targetCornerY + deflectDirY * (0.2 + Math.random() * 0.14)));
          const recvIdx = findNearestPlayerIdx(defSide, clearX, clearY, true);
          addEvent({
            minute: curMin,
            type: 'save',
            clubId: defClub.id,
            playerName: defGK?.player.name,
            text: `Müthiş kurtarış! ${defGK?.player.name ?? 'Kaleci'} uzanarak şutu ${deflectDirY < 0 ? 'sol' : 'sağ'} kanada çeldi!`,
          });
          s.possession = defSide;
          s.carrierIdx = recvIdx;
          s.passChain = 0;
          s.attackPhase = 'counter';
          launchBall(
            defSide === 'home' ? 0.045 : 0.955,
            targetCornerY,
            clearX,
            clearY,
            recvIdx,
            weatherRef.current === 'rain' ? 1.48 : 1.32,
            0.22 + Math.random() * 0.1,
            deflectDirY * 0.04,
            true
          );
        }
        s.uiDirty = true;
      } else {
        playKick(mutedRef.current);
        s.kickPlayerIdx = shooterIdx;
        s.kickTimer = 0.32;
        const gkSpotX = defSide === 'home' ? 0.055 : 0.945;
        const gkSpotY = Math.random() < 0.5 ? 0.44 : 0.56;
        startSetPiece(
          'goal_kick',
          defSide,
          gkSpotX,
          gkSpotY,
          'AUT ATIŞI',
          `Aut! ${atkClub.shortName}'lı ${shooterNode.player.name}'nın şutu direğin yanından auta çıktı.`
        );
      }
    };

    const recordReplaySample = (dtRaw: number) => {
      const s = simRef.current;
      const r = replayStateRef.current;
      r.ringTime += dtRaw;
      r.sampleAccum += dtRaw;
      if (r.sampleAccum < REPLAY_SAMPLE_DT) return;
      r.sampleAccum = 0;

      const slot = replayRingRef.current[r.ringHead];
      slot.t = r.ringTime;
      slot.ballX = s.ballX;
      slot.ballY = s.ballY;
      slot.ballHeight = Math.sin(s.ballProgress * Math.PI) * s.ballHeight;
      slot.ballTargetX = s.ballTargetX;
      slot.ballTargetY = s.ballTargetY;
      slot.showPassLine = s.ballProgress < 0.94;
      slot.possession = s.possession;
      slot.carrierIdx = s.carrierIdx;
      slot.shotTrailActive = s.shotTrailActive && s.ballProgress < 0.98;
      slot.kickPlayerIdx = s.kickTimer > 0 ? s.kickPlayerIdx : -1;
      slot.kickAmount = s.kickTimer > 0 ? Math.min(1, s.kickTimer / 0.34) : 0;
      slot.headerPlayerIdx = s.headerTimer > 0 ? s.headerPlayerIdx : -1;
      slot.headerAmount = s.headerTimer > 0 ? Math.min(1, s.headerTimer / 0.54) : 0;
      slot.tacklePlayerIdx = s.tackleTimer > 0 ? s.tacklePlayerIdx : -1;
      slot.tackleAmount = s.tackleTimer > 0 ? Math.min(1, s.tackleTimer / 0.54) : 0;
      slot.gkDiveSide = s.gkDiveTimer > 0 ? s.gkDiveSide : null;
      slot.gkDiveDir = s.gkDiveDir;
      slot.gkDiveAmount = s.gkDiveTimer > 0 ? Math.min(1, s.gkDiveTimer / 0.88) : 0;
      slot.netRippleLeft = s.netRippleLeft;
      slot.netRippleRight = s.netRippleRight;
      slot.goalFlashPulse = s.goalFlashPulse;
      for (let i = 0; i < s.nodes.length && i < 22; i++) {
        slot.xs[i] = s.nodes[i].x;
        slot.ys[i] = s.nodes[i].y;
      }

      r.ringHead = (r.ringHead + 1) % REPLAY_RING_CAP;
      if (r.ringCount < REPLAY_RING_CAP) r.ringCount += 1;
    };

    const buildReplayClip = (windowSec: number): ReplayFrame[] => {
      const r = replayStateRef.current;
      const ring = replayRingRef.current;
      const total = r.ringCount;
      const out: ReplayFrame[] = [];

      if (total > 0) {
        const startIdx = (r.ringHead - total + REPLAY_RING_CAP) % REPLAY_RING_CAP;
        const latestT = ring[(r.ringHead - 1 + REPLAY_RING_CAP) % REPLAY_RING_CAP].t;
        const minT = latestT - windowSec;
        let t0 = -1;
        for (let k = 0; k < total; k++) {
          const src = ring[(startIdx + k) % REPLAY_RING_CAP];
          if (src.t < minT) continue;
          if (t0 < 0) t0 = src.t;
          const copy = createReplayFrame();
          copy.t = src.t - t0;
          copy.ballX = src.ballX;
          copy.ballY = src.ballY;
          copy.ballHeight = src.ballHeight;
          copy.ballTargetX = src.ballTargetX;
          copy.ballTargetY = src.ballTargetY;
          copy.showPassLine = src.showPassLine;
          copy.possession = src.possession;
          copy.carrierIdx = src.carrierIdx;
          copy.shotTrailActive = src.shotTrailActive;
          copy.kickPlayerIdx = src.kickPlayerIdx;
          copy.kickAmount = src.kickAmount;
          copy.headerPlayerIdx = src.headerPlayerIdx;
          copy.headerAmount = src.headerAmount;
          copy.tacklePlayerIdx = src.tacklePlayerIdx;
          copy.tackleAmount = src.tackleAmount;
          copy.gkDiveSide = src.gkDiveSide;
          copy.gkDiveDir = src.gkDiveDir;
          copy.gkDiveAmount = src.gkDiveAmount;
          copy.netRippleLeft = src.netRippleLeft;
          copy.netRippleRight = src.netRippleRight;
          copy.goalFlashPulse = src.goalFlashPulse;
          copy.xs.set(src.xs);
          copy.ys.set(src.ys);
          out.push(copy);
        }
      }

      // Immediately reset ring buffer after snapshot so duplicate buffer memory is freed
      r.ringHead = 0;
      r.ringCount = 0;
      r.sampleAccum = 0;

      if (out.length < 4) {
        const s = simRef.current;
        out.length = 0;
        for (let k = 0; k < 16; k++) {
          const f = createReplayFrame();
          f.t = k * 0.16;
          f.ballX = s.ballX;
          f.ballY = s.ballY;
          f.ballHeight = Math.sin(s.ballProgress * Math.PI) * s.ballHeight;
          f.ballTargetX = s.ballTargetX;
          f.ballTargetY = s.ballTargetY;
          f.possession = s.possession;
          f.carrierIdx = s.carrierIdx;
          for (let i = 0; i < s.nodes.length && i < 22; i++) {
            f.xs[i] = s.nodes[i].x;
            f.ys[i] = s.nodes[i].y;
          }
          out.push(f);
        }
      }
      return out;
    };

    const finishActiveReplay = () => {
      const s = simRef.current;
      const r = replayStateRef.current;
      if (!r.active) return;

      const kind = r.kind;
      const kickoffTeam = r.pendingKickoffTeam ?? 'away';
      const cardInfo = r.pendingCard;

      // Immediately release replay clip & ring memory
      clearReplayMemory();

      if (kind === 'goal') {
        const concedingClub = kickoffTeam === 'home' ? homeClubRef.current : awayClubRef.current;
        setGoalBanner(null);
        s.celebratorIdx = null;
        s.goalFlashTimer = 0;
        setCrowdIntensity('calm', mutedRef.current);
        beginKickoffReset(
          kickoffTeam,
          'SANTRA HAZIRLIĞI',
          `Santra hazırlığı: ${concedingClub.shortName} oyuncuları kendi yarı sahasına yerleşiyor.`
        );
      } else if (kind === 'var_card' && cardInfo) {
        const offender = s.nodes[cardInfo.offenderIdx];
        const cClub = cardInfo.cSide === 'home' ? homeClubRef.current : awayClubRef.current;
        const activeOnSide = s.nodes.filter((n) => n.team === cardInfo.cSide && !n.sentOff).length;
        if (offender && !offender.sentOff) {
          if (cardInfo.directRed || cardInfo.isSecondYellow) {
            emitBubble(offender.player.id, 'Kırmızı kart!', 'card', 1500, true);
            offender.sentOff = true;
            if (cardInfo.cSide === 'home') s.homeReds += 1;
            else s.awayReds += 1;
            playWhistle(mutedRef.current, false);
            playCrowdGasp(mutedRef.current);
            emitVoice('red', { playerName: offender.player.name, team: cClub.shortName, reason: cardInfo.reason });
            addEvent({
              minute: cardInfo.curMin,
              type: 'red',
              clubId: cClub.id,
              playerName: offender.player.name,
              text: cardInfo.directRed
                ? `KIRMIZI KART! ${offender.player.name} (${cClub.shortName}) — ${cardInfo.reason} sebebiyle doğrudan oyundan atıldı! Takımı ${Math.max(1, activeOnSide - 1)} kişi kaldı!`
                : `İKİNCİ SARIDAN KIRMIZI KART! ${offender.player.name} (${cClub.shortName}) — ${cardInfo.reason} sonrası sahadan ihraç edildi! Takımı ${Math.max(1, activeOnSide - 1)} kişi kaldı!`,
            }, true);
          } else {
            offender.yellowCards += 1;
            if (cardInfo.cSide === 'home') s.homeYellows += 1;
            else s.awayYellows += 1;
            emitBubble(offender.player.id, 'Sarı kart!', 'card', 1300, true);
            playWhistle(mutedRef.current, false);
            emitVoice('yellow', { playerName: offender.player.name, team: cClub.shortName, reason: cardInfo.reason });
            addEvent({
              minute: cardInfo.curMin,
              type: 'yellow',
              clubId: cClub.id,
              playerName: offender.player.name,
              text: `Sarı kart! ${offender.player.name} (${cClub.shortName}) — ${cardInfo.reason} nedeniyle uyarıldı.`,
            }, true);
          }
          s.uiDirty = true;
          s.uiForceFlush = true;
        }
      }
    };
    skipReplayRef.current = finishActiveReplay;

    const loop = (now: number) => {
      if (disposed) return;
      rafId = requestAnimationFrame(loop);

      if (document.hidden) {
        lastTime = now;
        return;
      }
      const elapsedMs = now - lastTime;

      // Smooth 60 FPS frame-independent deltaTime strictly clamped to <= 0.033s
      const dtRaw = Math.min(0.033, Math.max(0.001, elapsedMs / 1000));
      lastTime = now;

      const s = simRef.current;
      const r = replayStateRef.current;
      s.phaseTime += dtRaw;

      if (s.shakeTimer > 0) s.shakeTimer = Math.max(0, s.shakeTimer - dtRaw);
      if (s.kickTimer > 0) s.kickTimer = Math.max(0, s.kickTimer - dtRaw);
      if (s.headerTimer > 0) s.headerTimer = Math.max(0, s.headerTimer - dtRaw);
      if (s.tackleTimer > 0) {
        s.tackleTimer = Math.max(0, s.tackleTimer - dtRaw);
        if (s.tackleTimer === 0) s.tacklePlayerIdx = -1;
      }
      if (s.crowdExcitement > 0) {
        s.crowdExcitement = Math.max(0, s.crowdExcitement - dtRaw * (s.goalFlashTimer > 0 ? 0.28 : 0.52));
      }
      if (s.gkDiveTimer > 0) {
        s.gkDiveTimer = Math.max(0, s.gkDiveTimer - dtRaw);
        if (s.gkDiveTimer === 0) s.gkDiveSide = null;
      }
      if (s.goalFlashPulse > 0) s.goalFlashPulse = Math.max(0, s.goalFlashPulse - dtRaw * 1.35);
      if (s.goalFlashTimer > 0 && !r.active) {
        s.goalFlashTimer = Math.max(0, s.goalFlashTimer - dtRaw);
        if (s.goalFlashTimer === 0 && s.phase.kind !== 'goal_celebration') {
          setGoalBanner(null);
          s.celebratorIdx = null;
          setCrowdIntensity('calm', mutedRef.current);
        }
      }
      if (s.netRippleLeft > 0) s.netRippleLeft = Math.max(0, s.netRippleLeft - dtRaw * 0.85);
      if (s.netRippleRight > 0) s.netRippleRight = Math.max(0, s.netRippleRight - dtRaw * 0.85);

      if (startedRef.current && !pausedRef.current && !finishedRef.current) {
        // Play active 1-time Goal / VAR Card Replay while freezing match clock & simulation
        if (r.active) {
          r.playTime += dtRaw * r.playbackRate;
          if (r.playTime >= r.duration) {
            finishActiveReplay();
          }
          flushUiState(now, s.uiForceFlush);
          syncLive3DState();
          return;
        }

        // Online official matches strictly lock speed to shared NORMAL_SPEED_MULT so opponents stay synced
        const effectiveSpeed = isOnlineOfficial ? NORMAL_SPEED_MULT : speedMultiplierRef.current;
        const simDt = dtRaw * effectiveSpeed;
        const isLateTension = s.minuteFloat >= 70 && Math.abs(s.homeGoals - s.awayGoals) <= 1;
        if (s.latePushActive !== isLateTension) {
          s.latePushActive = isLateTension;
        }
        const tensionSpeedBoost = isLateTension ? 1.16 : 1.0;

        // Pause match clock strictly during goal celebration, kickoff reset, and kickoff ready!
        const clockFrozen =
          s.phase.kind === 'goal_celebration' ||
          s.phase.kind === 'kickoff_reset' ||
          s.phase.kind === 'kickoff_ready' ||
          s.phase.kind === 'kickoff';
        if (!clockFrozen) {
          s.minuteFloat = Math.min(90 + s.stoppageMinutes, s.minuteFloat + simDt * 1.0);
          // Re-anchor smoothly to shared kickoff wall clock if tab drifted (e.g. backgrounded)
          if (isOnlineOfficial && syncKickoffAtMs) {
            const expectedMin = Math.min(
              90 + s.stoppageMinutes,
              Math.max(0, (Date.now() - syncKickoffAtMs) / 1000) * NORMAL_SPEED_MULT
            );
            if (expectedMin - s.minuteFloat > 1.8) {
              s.minuteFloat = expectedMin;
            }
          }
        }
        const curMin = Math.floor(s.minuteFloat);

        const userPreset = TACTIC_PRESET_MAP[tacticRef.current] ?? TACTIC_PRESET_MAP.dengeli;
        const oppPreset =
          TACTIC_PRESET_MAP[
            isOnlineOfficial
              ? opponentTacticRef.current
              : (userSide === 'home' ? awayClubRef.current.tacticPreset : homeClubRef.current.tacticPreset)
          ] ?? TACTIC_PRESET_MAP.dengeli;
        const homePreset = userSide === 'home' ? userPreset : oppPreset;
        const awayPreset = userSide === 'away' ? userPreset : oppPreset;

        // Ball flight interpolation with curved swerve (falso) + splash ripple upon landing in rain
        if (s.ballProgress < 1) {
          const prevProg = s.ballProgress;
          s.ballProgress = Math.min(1, s.ballProgress + simDt * s.ballSpeed);
          const t = s.ballProgress;
          const ease = 1 - Math.pow(1 - t, 2);
          const dx = s.ballTargetX - s.ballStartX;
          const dy = s.ballTargetY - s.ballStartY;
          const len = Math.max(0.001, Math.hypot(dx, dy));
          const bend = Math.sin(t * Math.PI) * s.ballCurve;
          s.ballX = s.ballStartX + dx * ease + (-dy / len) * bend;
          s.ballY = s.ballStartY + dy * ease + (dx / len) * bend;
          if (weatherRef.current === 'rain' && prevProg < 0.96 && s.ballProgress >= 0.96) {
            spawnSplash(s.ballX, s.ballY);
          }

          // Stage 2 of goal: ball hits back mesh, ripples net strongly & bounces forward inside goal!
          if (s.pendingNetBounce?.active && s.ballProgress >= 0.92) {
            const nb = s.pendingNetBounce;
            s.pendingNetBounce = null;
            if (nb.side === 'home') s.netRippleRight = 1.0;
            else s.netRippleLeft = 1.0;
            launchBall(s.ballX, s.ballY, nb.bounceX, nb.bounceY, null, 0.52, 0.14, 0, false);
          }

          // Stage 2 of goalpost/crossbar carom: clang cleanly off post & rebound into penalty box!
          if (s.pendingPostRebound?.active && s.ballProgress >= 0.96) {
            const pr = s.pendingPostRebound;
            s.pendingPostRebound = null;
            s.shakeTimer = 0.42;
            playPostHit(mutedRef.current);
            emitBubble(pr.shooterId, 'Direkten döndü!', 'post', 1400, true);
            launchBall(pr.postX, pr.postY, pr.reboundX, pr.reboundY, pr.recvIdx, 1.32, 0.36, pr.swerve, true);
            s.possession = pr.defSide;
            s.carrierIdx = pr.recvIdx;
            s.passChain = 0;
            s.attackPhase = 'counter';
          }

          if (s.ballProgress >= 1) {
            s.shotTrailActive = false;
            // Realistic 0.3-0.6s ball-control / dribble scan window before next decision
            if (s.phase.kind === 'open' && !s.pendingShotCheck.active && !s.pendingPostRebound && !s.pendingNetBounce) {
              const quick = s.attackPhase === 'counter' || s.oneTwoReturnIdx !== null || s.attackPhase === 'shot_prep';
              s.holdTimer = quick ? 0.16 + Math.random() * 0.14 : 0.30 + Math.random() * 0.28;
            }
          }
        }

        // Check corner / free-kick / aerial cross arrival
        if (s.pendingShotCheck.active && s.ballProgress >= 0.97) {
          const fromSp = s.pendingShotCheck.fromSetPiece;
          const isHdr = Boolean(s.pendingShotCheck.isHeader);
          s.pendingShotCheck = { active: false, fromSetPiece: false };
          resolveShot(s.possession, s.carrierIdx, fromSp, isHdr);
        }

        // Identify nearest pressing defender & second-nearest cover (kademe) defender with zero allocations
        let pressIdx = -1;
        let coverIdx = -1;
        let pressDist = 999;
        let coverDist = 999;
        if (s.phase.kind === 'open') {
          for (let i = 0; i < s.nodes.length; i++) {
            const dn = s.nodes[i];
            if (dn.team === s.possession || dn.sentOff || dn.slotIndex === 0) continue;
            const d = Math.hypot(dn.x - s.ballX, dn.y - s.ballY);
            if (d < pressDist) {
              coverDist = pressDist;
              coverIdx = pressIdx;
              pressDist = d;
              pressIdx = i;
            } else if (d < coverDist) {
              coverDist = d;
              coverIdx = i;
            }
          }
        }

        // Update 22 players
        s.nodes.forEach((n, idx) => {
          if (n.sentOff || n.player.id === s.draggingPlayerId) return;

          if (s.phase.kind === 'open') {
            const pPreset = n.team === 'home' ? homePreset : awayPreset;
            const drain = (0.14 + pPreset.pressDistance * 0.1 + (isLateTension ? 0.06 : 0)) * simDt;
            n.stamina = Math.max(22, n.stamina - drain);
          }

          const isGK = n.slotIndex === 0;
          const preset = n.team === 'home' ? homePreset : awayPreset;
          const fatigueSpeedFactor = 0.6 + 0.4 * (n.stamina / 100);

          if (s.phase.kind === 'goal_celebration' && s.scoringSide && n.team === s.scoringSide && !isGK) {
            if (idx === s.celebratorIdx) {
              n.targetX = s.celebrationCorner.x;
              n.targetY = s.celebrationCorner.y;
            } else if (n.player.group === 'FWD' || n.player.group === 'MID') {
              n.targetX = s.celebrationCorner.x + (n.team === 'home' ? -0.05 : 0.05) + ((idx % 3) - 1) * 0.04;
              n.targetY = s.celebrationCorner.y + (s.celebrationCorner.y < 0.5 ? 0.06 : -0.06);
            } else {
              n.targetX = n.baseX;
              n.targetY = n.baseY;
            }
          } else if (s.phase.kind === 'goal_celebration' && s.scoringSide && n.team !== s.scoringSide && !isGK) {
            const ko = getKickoffTarget(n, idx, s.phase.concedingTeam, -1, -1);
            n.targetX = ko.tx;
            n.targetY = ko.ty;
          } else if (s.phase.kind === 'kickoff_reset' || s.phase.kind === 'kickoff_ready') {
            const ko = getKickoffTarget(n, idx, s.phase.team, s.phase.takerIdx, s.phase.partnerIdx);
            n.targetX = ko.tx;
            n.targetY = ko.ty;
          } else if (s.phase.kind === 'corner' && !isGK) {
            const attackRight = s.phase.team === 'home';
            const boxCenterX = attackRight ? 0.87 : 0.13;
            if (idx === s.phase.takerIdx) {
              n.targetX = s.phase.spotX;
              n.targetY = s.phase.spotY;
            } else if (n.player.group === 'FWD' || n.player.group === 'MID') {
              const offset = ((idx % 5) - 2) * 0.085;
              n.targetX = boxCenterX + (n.team === s.phase.team ? -0.02 : 0.02);
              n.targetY = Math.max(0.24, Math.min(0.76, 0.5 + offset));
            } else {
              n.targetX = n.team === s.phase.team ? 0.5 : (attackRight ? 0.91 : 0.09);
              n.targetY = 0.35 + ((idx % 4) * 0.1);
            }
          } else if (s.phase.kind === 'free_kick' && !isGK) {
            const attackRight = s.phase.team === 'home';
            if (idx === s.phase.takerIdx) {
              n.targetX = s.phase.spotX;
              n.targetY = s.phase.spotY;
            } else if (n.team !== s.phase.team && idx % 3 === 1) {
              const wallOffset = ((idx % 3) - 1) * 0.032 + (idx > 14 ? 0.025 : -0.025);
              n.targetX = s.phase.spotX + (attackRight ? 0.08 : -0.08);
              n.targetY = Math.max(0.22, Math.min(0.78, s.phase.spotY + wallOffset));
            } else {
              n.targetX = attackRight ? 0.86 : 0.14;
              n.targetY = Math.max(0.2, Math.min(0.8, 0.32 + ((idx % 5) * 0.09)));
            }
          } else if (s.phase.kind === 'throw_in' && idx === s.phase.takerIdx) {
            n.targetX = s.phase.spotX;
            n.targetY = s.phase.spotY;
          } else if (s.phase.kind === 'kickoff') {
            n.targetX = n.baseX;
            n.targetY = n.baseY;
          } else if (isGK) {
            // Goalkeeper narrows shooting angle along bisector between ball and own goal center
            const goalX = n.team === 'home' ? 0.028 : 0.972;
            const distFromGoal = Math.abs(s.ballX - goalX);
            const advance = Math.max(0, Math.min(0.044, 0.048 - distFromGoal * 0.045));
            n.targetX = n.team === 'home' ? goalX + advance : goalX - advance;
            n.targetY = Math.max(0.39, Math.min(0.61, 0.5 + (s.ballY - 0.5) * 0.34));
          } else {
            const dir = n.team === 'home' ? 1 : -1;
            const isPoss = n.team === s.possession;
            const tacticShift = (isPoss ? preset.attackPush + (isLateTension ? 0.05 : 0) : preset.defendLine) * dir;
            const ballFollow = (s.ballX - 0.5) * (isPoss ? 0.24 : 0.22 + preset.pressDistance * 0.12);
            const ballSide = (s.ballY - 0.5) * 0.16;

            const driftX = Math.sin(s.phaseTime * 0.9 + idx * 1.6) * 0.014;
            const driftY = Math.cos(s.phaseTime * 0.75 + idx * 2.0) * 0.018;

            const ballProgAtk = s.possession === 'home' ? s.ballX : 1 - s.ballX;
            const isWideRole = Math.abs(n.baseY - 0.5) > 0.23;
            const isBallWideAtk = s.ballY < 0.27 || s.ballY > 0.73;

            if (!isPoss && idx === pressIdx && pressDist < preset.pressDistance * 0.42 * (isLateTension ? 1.2 : 1)) {
              // Primary pressing defender closes down the ball tightly along goal angle
              n.targetX = Math.max(0.06, Math.min(0.94, s.ballX - dir * 0.02));
              n.targetY = Math.max(0.06, Math.min(0.94, s.ballY + (s.ballY < 0.5 ? 0.01 : -0.01)));
            } else if (!isPoss && idx === coverIdx && coverDist < 0.55) {
              // Second defender drops behind presser along goal-bisector as defensive cover (kademe)
              const ownGoalX = n.team === 'home' ? 0.03 : 0.97;
              const coverX = s.ballX * 0.72 + ownGoalX * 0.28 - dir * 0.03;
              const coverY = s.ballY * 0.58 + 0.5 * 0.42;
              n.targetX = Math.max(0.06, Math.min(0.94, coverX));
              n.targetY = Math.max(0.12, Math.min(0.88, coverY));
            } else if (isPoss && n.player.group === 'FWD' && ballProgAtk > 0.52 && isBallWideAtk) {
              // Striker attacks near post or far post when ball is wide!
              const boxX = n.team === 'home' ? 0.865 : 0.135;
              const postY = idx % 2 === 0
                ? (s.ballY < 0.5 ? 0.41 : 0.59) // near post (ön direk)
                : (s.ballY < 0.5 ? 0.59 : 0.41); // far post (arka direk)
              n.targetX = boxX + driftX * 0.6;
              n.targetY = postY + driftY * 0.5;
            } else if (isPoss && isWideRole && n.player.group !== 'DEF' && ballProgAtk > 0.38) {
              // Winger overlaps aggressively toward the byline to cross/cutback
              const pushX = n.baseX + ballFollow + tacticShift + dir * 0.11;
              n.targetX = Math.max(0.09, Math.min(0.92, pushX));
              n.targetY = n.baseY < 0.5 ? Math.max(0.07, n.baseY - 0.04) : Math.min(0.93, n.baseY + 0.04);
            } else {
              n.targetX = Math.max(0.07, Math.min(0.93, n.baseX + ballFollow + tacticShift + driftX));
              n.targetY = Math.max(0.07, Math.min(0.93, n.baseY + ballSide + driftY));
            }

            if (idx === s.carrierIdx && s.ballProgress >= 0.95 && s.phase.kind === 'open') {
              n.targetX = s.ballX;
              n.targetY = s.ballY;
            }
          }

          const isResetting = s.phase.kind === 'kickoff_reset' || s.phase.kind === 'kickoff_ready';
          const moveStepDt = isResetting
            ? dtRaw * (speedMultiplierRef.current > 3 ? 6.2 : 3.2)
            : simDt * (s.phase.kind === 'open' ? 2.75 : 3.4) * fatigueSpeedFactor * tensionSpeedBoost;
          const lerpRate = Math.min(1, moveStepDt);
          n.x += (n.targetX - n.x) * lerpRate;
          n.y += (n.targetY - n.y) * lerpRate;
        });

        // Handle phased Goal Celebration -> 1x Goal Replay -> KICKOFF_RESET -> KICKOFF_READY & Set Pieces
        if (s.phase.kind === 'goal_celebration') {
          s.phase.timer -= dtRaw;
          if (s.phase.timer <= 0) {
            const conceding = s.phase.concedingTeam;
            const pg = s.pendingGoalReplay;
            s.pendingGoalReplay = null;
            if (pg) {
              const fast = speedMultiplierRef.current > 3;
              const clip = buildReplayClip(3.8);
              const duration = Math.max(1.8, clip[clip.length - 1]?.t ?? 3.0);
              r.clip = clip;
              r.active = true;
              r.kind = 'goal';
              r.playTime = 0;
              r.duration = duration;
              r.playbackRate = fast ? 1.45 : 0.65;
              r.pendingKickoffTeam = conceding;
              r.pendingCard = null;
              setGoalBanner(null);
              setReplayBanner({
                kind: 'goal',
                title: '⚽ GOL TEKRARI (REPLAY)',
                playerName: `${pg.scorer}${pg.assist ? ` · Asist: ${pg.assist}` : ''}`,
                clubColor: pg.clubColor,
                scoreOrSub: pg.scoreText,
              });
            } else {
              const concedingClub = conceding === 'home' ? homeClubRef.current : awayClubRef.current;
              setGoalBanner(null);
              s.celebratorIdx = null;
              setCrowdIntensity('calm', mutedRef.current);
              beginKickoffReset(
                conceding,
                'SANTRA HAZIRLIĞI',
                `Santra hazırlığı: ${concedingClub.shortName} oyuncuları kendi yarı sahasına yerleşiyor.`
              );
            }
          }
        } else if (s.phase.kind === 'kickoff_reset') {
          s.phase.elapsed += dtRaw;
          s.ballX = 0.5;
          s.ballY = 0.5;
          s.ballHeight = 0;

          // Verify ALL 22 active players have returned to their own half & outside center circle
          let allSettled = true;
          for (let i = 0; i < s.nodes.length; i++) {
            const n = s.nodes[i];
            if (n.sentOff) continue;
            const d = Math.hypot(n.x - n.targetX, n.y - n.targetY);
            const isTakerPair = i === s.phase.takerIdx || i === s.phase.partnerIdx;
            if (d > (isTakerPair ? 0.03 : 0.045)) {
              allSettled = false;
              break;
            }
          }

          if (allSettled || s.phase.elapsed >= s.phase.maxWait) {
            const fast = speedMultiplierRef.current > 3;
            s.phase = {
              kind: 'kickoff_ready',
              team: s.phase.team,
              timer: fast ? 0.22 : 0.45,
              takerIdx: s.phase.takerIdx,
              partnerIdx: s.phase.partnerIdx,
              label: 'SANTRA',
            };
            s.uiDirty = true;
            s.uiForceFlush = true;
          }
        } else if (s.phase.kind === 'kickoff_ready') {
          s.phase.timer -= dtRaw;
          s.ballX = 0.5;
          s.ballY = 0.5;
          s.ballHeight = 0;
          if (s.phase.timer <= 0) {
            const p = s.phase;
            const koTeam = s.lastConcededTeamId ?? p.team;
            s.lastConcededTeamId = null;
            const pair = koTeam === p.team
              ? { takerIdx: p.takerIdx, partnerIdx: p.partnerIdx }
              : findKickoffPair(koTeam);
            const recv = s.nodes[pair.partnerIdx];
            s.phase = { kind: 'open' };
            s.possession = koTeam;
            s.carrierIdx = pair.partnerIdx;
            s.passChain = 0;
            s.attackPhase = 'buildup';
            s.holdTimer = 0.22;
            s.uiDirty = true;
            s.uiForceFlush = true;
            playWhistle(mutedRef.current, false);
            if (recv) {
              launchBall(0.5, 0.5, recv.x, recv.y, pair.partnerIdx, 1.35, 0.04, 0, false, pair.takerIdx);
              playKick(mutedRef.current);
            }
            const club = koTeam === 'home' ? homeClubRef.current : awayClubRef.current;
            addEvent({
              minute: Math.max(1, Math.floor(s.minuteFloat)),
              type: 'whistle',
              clubId: club.id,
              text: `Düdük çaldı! ${club.shortName} santra vuruşuyla oyunu yeniden başlattı.`,
            }, true);
          }
        } else if (s.phase.kind !== 'open') {
          s.phase.timer -= simDt;
          if (s.phase.timer <= 0) {
            const p = s.phase;
            s.phase = { kind: 'open' };
            s.uiDirty = true;
            s.uiForceFlush = true;

            if (p.kind === 'throw_in') {
              const checkX = Math.max(0.1, Math.min(0.9, p.spotX + (p.team === 'home' ? 0.06 : -0.06)));
              const checkY = p.spotY < 0.5 ? 0.22 : 0.78;
              const targetIdx = findNearestPlayerIdx(p.team, checkX, checkY, true);
              const tNode = s.nodes[targetIdx];
              if (tNode) {
                launchBall(p.spotX, p.spotY, tNode.x, tNode.y, targetIdx, 1.15, 0.22, 0, false, p.takerIdx);
                s.carrierIdx = targetIdx;
                playKick(mutedRef.current);
              }
            } else if (p.kind === 'corner') {
              const attackRight = p.team === 'home';
              const targetX = attackRight ? 0.875 : 0.125;
              const targetY = 0.41 + Math.random() * 0.18;
              const headerIdx = findNearestPlayerIdx(p.team, targetX, targetY, true);
              const cornerCurve = (p.spotY < 0.5 ? 1 : -1) * 0.075;
              launchBall(p.spotX, p.spotY, targetX, targetY, headerIdx, 1.18, 0.62, cornerCurve, true, p.takerIdx);
              s.carrierIdx = headerIdx;
              s.pendingShotCheck = { active: true, fromSetPiece: true, isHeader: true };
              playKick(mutedRef.current);
            } else if (p.kind === 'free_kick') {
              const attackRight = p.team === 'home';
              const targetX = attackRight ? 0.96 : 0.04;
              const targetY = 0.44 + Math.random() * 0.12;
              launchBall(p.spotX, p.spotY, targetX, targetY, null, 1.45, 0.38, (Math.random() - 0.5) * 0.06, true, p.takerIdx);
              s.carrierIdx = p.takerIdx;
              s.pendingShotCheck = { active: true, fromSetPiece: true };
              playKick(mutedRef.current);
            } else if (p.kind === 'goal_kick') {
              // Goalkeeper chooses short build-up pass to nearby defender or long degaj upfield
              const dir = p.team === 'home' ? 1 : -1;
              const shortRestart = Math.random() < 0.45;
              const targetX = shortRestart
                ? (p.team === 'home' ? 0.19 : 0.81)
                : (p.team === 'home' ? 0.44 : 0.56);
              const targetY = shortRestart
                ? (Math.random() < 0.5 ? 0.24 : 0.76)
                : (0.24 + Math.random() * 0.52);
              const recvIdx = findNearestPlayerIdx(p.team, targetX, targetY, true);
              const gkIdx = s.nodes.findIndex((n) => n.team === p.team && n.slotIndex === 0);
              launchBall(
                p.spotX,
                p.spotY,
                targetX + dir * 0.02,
                targetY,
                recvIdx,
                shortRestart ? 1.35 : 0.98,
                shortRestart ? 0.06 : 0.62,
                0,
                !shortRestart,
                gkIdx >= 0 ? gkIdx : undefined
              );
              s.carrierIdx = recvIdx;
              playKick(mutedRef.current);
            } else if (p.kind === 'kickoff') {
              beginKickoffReset(p.team, 'SANTRA', undefined);
            }
          }
        } else if (s.ballProgress >= 1 && s.goalFlashTimer <= 0.1) {
          const atkClub = s.possession === 'home' ? homeClubRef.current : awayClubRef.current;
          const preset = s.possession === 'home' ? homePreset : awayPreset;

          teamIndices.length = 0;
          for (let i = 0; i < s.nodes.length; i++) {
            const node = s.nodes[i];
            if (node.team === s.possession && !node.sentOff && node.slotIndex !== 0) {
              teamIndices.push(i);
            }
          }
          if (teamIndices.length === 0) return;
          const carrier = s.nodes[s.carrierIdx] && !s.nodes[s.carrierIdx].sentOff
            ? s.nodes[s.carrierIdx]
            : s.nodes[teamIndices[Math.floor(Math.random() * teamIndices.length)]];
          const dir = s.possession === 'home' ? 1 : -1;
          const progress = s.possession === 'home' ? carrier.x : 1 - carrier.x;
          const isWide = carrier.y < 0.24 || carrier.y > 0.76;

          // Update phased attack state smoothly based on pitch zone & possession flow
          if (progress < 0.34) {
            s.attackPhase = 'buildup';
          } else if (s.passChain === 0) {
            s.attackPhase = 'counter';
          } else if (isWide && progress >= 0.48) {
            s.attackPhase = 'wing_overlap';
          } else if (progress >= 0.68 && !isWide) {
            s.attackPhase = 'shot_prep';
            const nowDangerMs = performance.now();
            if (progress >= 0.74 && nowDangerMs - lastDangerCallMsRef.current > 7500) {
              lastDangerCallMsRef.current = nowDangerMs;
              emitVoice('danger', { playerName: carrier.player.name, team: atkClub.shortName });
            }
          } else if (progress >= 0.54 && !isWide) {
            s.attackPhase = 'box_combination';
          } else {
            s.attackPhase = 'midfield_triangle';
          }

          // Carrier holds & dribbles intelligently, including 1v1 cut-inside & timed defensive sliding tackles
          if (s.holdTimer > 0) {
            const holdScale = speedMultiplierRef.current > 3 ? 1.85 : 1.0;
            s.holdTimer = Math.max(0, s.holdTimer - dtRaw * holdScale);
            const underPressure = pressDist < 0.088;

            // Timed defensive sliding tackle (kayarak müdahale) scaled by defending team's live pressing intensity
            const defPressPreset = s.possession === 'home' ? awayPreset : homePreset;
            const liveTackleChance = 0.032 + defPressPreset.pressDistance * 0.044;
            if (
              pressIdx >= 0 &&
              pressDist < 0.044 &&
              s.tackleTimer <= 0 &&
              progress > 0.16 &&
              progress < 0.88 &&
              Math.random() < liveTackleChance
            ) {
              const defSide: 'home' | 'away' = s.possession === 'home' ? 'away' : 'home';
              const presser = s.nodes[pressIdx];
              s.tacklePlayerIdx = pressIdx;
              s.tackleTimer = 0.54;
              if (presser) {
                presser.x = Math.max(0.05, Math.min(0.95, s.ballX));
                presser.y = Math.max(0.06, Math.min(0.94, s.ballY));
              }
              if (Math.random() < 0.82) {
                // Clean timed slide interception -> counter-attack!
                s.possession = defSide;
                s.carrierIdx = pressIdx;
                s.passChain = 0;
                s.attackPhase = 'counter';
                s.oneTwoReturnIdx = null;
                s.holdTimer = 0.18;
                playKick(mutedRef.current);
                emitBubble(presser?.player.id, 'Kayarak kesti!', 'tackle', 1300, true);
                s.uiDirty = true;
              } else {
                // Mistimed lunge -> free-kick!
                startSetPiece(
                  'free_kick',
                  s.possession,
                  Math.max(0.18, Math.min(0.82, s.ballX)),
                  Math.max(0.16, Math.min(0.84, s.ballY)),
                  'SERBEST VURUŞ',
                  `Faul! ${presser?.player.name ?? 'Savunmacı'} kayarak müdahalede geç kaldı, ${atkClub.shortName} serbest vuruş kullanacak.`
                );
              }
              return;
            }

            // 1v1 skillful dribble & wing cut-inside beat around approaching defender
            const nowMs = performance.now();
            if (
              underPressure &&
              coverDist > 0.105 &&
              progress > 0.34 &&
              progress < 0.86 &&
              nowMs - lastDribbleCallMsRef.current > 4200 &&
              Math.random() < (carrier.player.group === 'FWD' || isWide ? 0.105 : 0.05)
            ) {
              lastDribbleCallMsRef.current = nowMs;
              const cutInwardY = carrier.y < 0.5 ? 1 : -1;
              const evadeDirY = isWide
                ? cutInwardY
                : s.nodes[pressIdx] && carrier.y >= s.nodes[pressIdx].y
                  ? 1
                  : -1;
              carrier.x = Math.max(0.07, Math.min(0.93, carrier.x + dir * 0.058));
              carrier.y = Math.max(0.09, Math.min(0.91, carrier.y + evadeDirY * (isWide ? 0.062 : 0.045)));
              carrier.targetX = carrier.x;
              carrier.targetY = carrier.y;
              s.holdTimer = Math.min(0.3, s.holdTimer + 0.15);
              emitBubble(carrier.player.id, isWide ? 'İçeri kat etti!' : 'Bilek hareketi!', 'dribble', 1200, true);
              emitVoice('dribble', { playerName: carrier.player.name, team: atkClub.shortName });
            }

            const dribbleStep = (underPressure ? 0.04 : 0.052) * dtRaw * (speedMultiplierRef.current > 3 ? 1.65 : 1.0);
            const laneShiftY = isWide && progress > 0.52
              ? (carrier.y < 0.5 ? 1 : -1) * dribbleStep * 0.72
              : s.nodes[pressIdx] && underPressure
                ? (carrier.y >= s.nodes[pressIdx].y ? 1 : -1) * dribbleStep * 0.65
                : (0.5 - carrier.y) * (progress > 0.62 ? 0.015 : 0.004);
            carrier.x = Math.max(0.06, Math.min(0.94, carrier.x + dir * dribbleStep));
            carrier.y = Math.max(0.08, Math.min(0.92, carrier.y + laneShiftY));
            carrier.targetX = carrier.x;
            carrier.targetY = carrier.y;
            s.ballX = Math.max(0.04, Math.min(0.96, carrier.x + dir * 0.012));
            s.ballY = carrier.y;
            s.ballHeight = 0.015;
            if (underPressure && s.holdTimer > 0.14) s.holdTimer = 0.14;
          } else {
            if (s.possession === 'home') s.homePoss += 1;
            else s.awayPoss += 1;

            const longRangeWindow =
              progress >= 0.62 && progress <= 0.78 && Math.abs(carrier.y - 0.5) < 0.25 && Math.random() < 0.26 * preset.shootTendency;

            const readyToShoot =
              s.attackPhase === 'shot_prep'
                ? Math.random() < (isLateTension ? 0.72 : 0.58) * preset.shootTendency
                : longRangeWindow ||
                  (progress > 0.67 && s.passChain >= Math.max(1, preset.passTendency - 1)) ||
                  (progress > 0.56 && Math.random() < (isLateTension ? 0.28 : 0.21) * preset.shootTendency);

            if (readyToShoot) {
              resolveShot(s.possession, s.carrierIdx, false);
            } else if (s.attackPhase === 'wing_overlap' && progress > 0.54 && Math.random() < 0.42) {
              // Winger byline play: ground cutback (yerden kesme) or curved aerial cross (kavisli orta)
              const isCutback = progress > 0.72 && Math.random() < 0.46;
              const crossX = isCutback
                ? (s.possession === 'home' ? 0.83 : 0.17)
                : (s.possession === 'home' ? 0.875 : 0.125);
              const crossY = 0.4 + Math.random() * 0.2;
              const headerIdx = findNearestPlayerIdx(s.possession, crossX, crossY, true);
              const curve = isCutback ? 0 : (carrier.y < 0.5 ? 1 : -1) * 0.09;
              launchBall(
                s.ballX,
                s.ballY,
                crossX,
                crossY,
                headerIdx,
                isCutback ? 1.25 : 1.12,
                isCutback ? 0.05 : 0.48,
                curve,
                true,
                s.carrierIdx
              );
              s.carrierIdx = headerIdx;
              s.pendingShotCheck = { active: true, fromSetPiece: false, isHeader: !isCutback };
              s.oneTwoReturnIdx = null;
              playKick(mutedRef.current);
              emitBubble(carrier.player.id, isCutback ? 'Yerden kesti!' : 'Nefis orta!', 'pass', 1200);
              addEvent({
                minute: curMin,
                type: 'pass',
                clubId: atkClub.id,
                text: isCutback
                  ? `${atkClub.shortName} çizgiye indi! ${carrier.player.name} penaltı noktasına yerden kesti.`
                  : `${atkClub.shortName} kanattan bindirdi! ${carrier.player.name} ceza sahasına falsolu orta kesti.`,
              });
            } else if (progress > 0.62 && Math.random() < 0.085) {
              const fkX = s.possession === 'home' ? 0.77 : 0.23;
              const fkY = 0.28 + Math.random() * 0.44;
              startSetPiece(
                'free_kick',
                s.possession,
                fkX,
                fkY,
                'SERBEST VURUŞ',
                `Tehlikeli serbest vuruş! Ceza sahası önünde faul yapıldı, ${atkClub.shortName} baraj karşısında atış kullanacak.`
              );
            } else if (s.passChain >= 2 && Math.random() < 0.11) {
              const topOut = Math.random() < 0.5;
              const outX = Math.max(0.14, Math.min(0.86, s.ballX + dir * (Math.random() * 0.08)));
              const outY = topOut ? 0.015 : 0.985;
              const nextTeam: 'home' | 'away' =
                Math.random() < 0.55 ? s.possession : s.possession === 'home' ? 'away' : 'home';
              const nextClub = nextTeam === 'home' ? homeClubRef.current : awayClubRef.current;
              startSetPiece(
                'throw_in',
                nextTeam,
                outX,
                outY,
                'TAÇ ATIŞI',
                `Taç atışı! Top ${topOut ? 'üst' : 'alt'} yan çizgiyi geçti, atışı ${nextClub.shortName} kullanacak.`
              );
            } else if (progress > 0.62 && Math.random() < 0.09) {
              const cornerX = s.possession === 'home' ? 0.99 : 0.01;
              const cornerY = Math.random() < 0.5 ? 0.01 : 0.99;
              if (s.possession === 'home') s.homeCorners += 1;
              else s.awayCorners += 1;
              startSetPiece(
                'corner',
                s.possession,
                cornerX,
                cornerY,
                'KORNER',
                `Korner! Savunma son anda araya girdi, ${atkClub.shortName} köşe vuruşu kullanacak.`
              );
            } else {
              // Tactical Passing AI: 1-2 wall passes, long diagonal wing switches, and ground/aerial through-balls
              let targetIdx = teamIndices[Math.floor(Math.random() * teamIndices.length)];
              let passType: 'normal' | 'through' | 'one_two' | 'wing' = 'normal';
              let isAerialThrough = false;

              if (
                s.oneTwoReturnIdx !== null &&
                s.nodes[s.oneTwoReturnIdx] &&
                !s.nodes[s.oneTwoReturnIdx].sentOff &&
                s.nodes[s.oneTwoReturnIdx].team === s.possession
              ) {
                targetIdx = s.oneTwoReturnIdx;
                s.oneTwoReturnIdx = null;
                passType = 'one_two';
              } else {
                let wallPartner = -1;
                let diagWingCandidate = -1;
                let throughCandidate = -1;
                let fallbackForward = -1;

                for (let k = 0; k < teamIndices.length; k++) {
                  const cand = teamIndices[k];
                  if (cand === s.carrierIdx) continue;
                  const cn = s.nodes[cand];
                  const d = Math.hypot(cn.x - carrier.x, cn.y - carrier.y);
                  const ahead = dir === 1 ? cn.x - carrier.x : carrier.x - cn.x;

                  if (wallPartner < 0 && d >= 0.09 && d <= 0.24 && ahead > -0.02 && (cn.player.group === 'MID' || cn.player.group === 'FWD')) {
                    wallPartner = cand;
                  }
                  if (diagWingCandidate < 0 && ahead > 0.05 && Math.abs(cn.y - carrier.y) > 0.34 && Math.abs(cn.y - 0.5) > 0.22) {
                    diagWingCandidate = cand;
                  }
                  if (throughCandidate < 0 && cn.player.group === 'FWD' && ahead > 0.075) {
                    throughCandidate = cand;
                  }
                  if (fallbackForward < 0 && ahead >= 0.02) {
                    fallbackForward = cand;
                  }
                }

                const rollChoice = Math.random();
                if (throughCandidate >= 0 && progress > 0.34 && progress < 0.78 && rollChoice < 0.34) {
                  targetIdx = throughCandidate;
                  passType = 'through';
                  isAerialThrough = Math.random() < 0.42;
                } else if (diagWingCandidate >= 0 && rollChoice < 0.62) {
                  targetIdx = diagWingCandidate;
                  passType = 'wing';
                } else if (wallPartner >= 0 && progress > 0.3 && rollChoice < 0.84) {
                  targetIdx = wallPartner;
                  passType = 'one_two';
                  s.oneTwoReturnIdx = s.carrierIdx;
                  // Original carrier makes an aggressive forward dart into space for the wall-pass return!
                  carrier.x = Math.max(0.08, Math.min(0.92, carrier.x + dir * 0.075));
                  carrier.targetX = carrier.x;
                } else if (fallbackForward >= 0) {
                  targetIdx = fallbackForward;
                }
              }

              const targetNode = s.nodes[targetIdx];
              const dist = Math.hypot(targetNode.x - carrier.x, targetNode.y - carrier.y);
              const leadX =
                passType === 'through'
                  ? 0.105
                  : passType === 'wing'
                    ? 0.065
                    : passType === 'one_two'
                      ? 0.065
                      : 0.036;
              const targetX = Math.max(0.08, Math.min(0.92, targetNode.x + dir * (progress > 0.65 ? leadX * 0.6 : leadX)));
              const targetY = Math.max(0.08, Math.min(0.92, targetNode.y + (Math.random() - 0.5) * 0.025));
              const passSpd =
                passType === 'through'
                  ? isAerialThrough ? 1.12 : 1.38
                  : passType === 'one_two'
                    ? 1.36
                    : passType === 'wing'
                      ? 1.16
                      : 1.08;
              const curve =
                passType === 'wing'
                  ? (targetY > carrier.y ? 1 : -1) * 0.075
                  : passType === 'through'
                    ? (Math.random() - 0.5) * 0.045
                    : 0;
              const passHeight =
                passType === 'wing'
                  ? 0.44
                  : passType === 'through'
                    ? (isAerialThrough ? 0.42 : 0.03)
                    : dist > 0.34
                      ? 0.32
                      : 0.04;

              launchBall(
                s.ballX,
                s.ballY,
                targetX,
                targetY,
                targetIdx,
                passSpd,
                passHeight,
                curve,
                passType === 'through' || passType === 'wing',
                s.carrierIdx
              );
              const prevCarrier = carrier;
              s.carrierIdx = targetIdx;
              s.passChain += 1;
              playKick(mutedRef.current);

              if (passType === 'through') {
                emitBubble(
                  prevCarrier.player.id,
                  isAerialThrough ? 'Havadan ara pas!' : s.attackPhase === 'counter' ? 'Hızlı çıkış!' : 'Ara pası!',
                  'pass',
                  1150
                );
                emitVoice('through_pass', { playerName: targetNode.player.name, team: atkClub.shortName });
              } else if (passType === 'wing') {
                emitBubble(prevCarrier.player.id, 'Diyagonal pas!', 'pass', 1150);
                emitVoice('wing_pass', { playerName: targetNode.player.name, team: atkClub.shortName });
              } else if (passType === 'one_two') {
                emitBubble(prevCarrier.player.id, 'Verkaç!', 'dribble', 1050);
              } else if (s.passChain >= 2 && Math.random() < 0.24) {
                emitBubble(prevCarrier.player.id, 'Harika pas!', 'pass', 1150);
              }

              if (s.passChain >= preset.passTendency && curMin !== s.lastPassEventMin && Math.random() < 0.44) {
                s.lastPassEventMin = curMin;
                setCrowdIntensity('build', mutedRef.current);
                const phaseText =
                  s.attackPhase === 'buildup'
                    ? `${atkClub.shortName} geriden sakin oyun kuruyor (${targetNode.player.name}).`
                    : s.attackPhase === 'counter'
                      ? `${atkClub.shortName} hızlı karşı atağa çıktı (${targetNode.player.name})!`
                      : s.attackPhase === 'box_combination'
                        ? `${atkClub.shortName} ceza sahası önünde duvar paslarıyla boşluk arıyor!`
                        : passType === 'through'
                          ? `${atkClub.shortName} savunma arkasına nefis bir ara pası denedi (${targetNode.player.name})!`
                          : `${atkClub.shortName} orta sahada üçgen paslaşmalarla ilerliyor (${targetNode.player.name}).`;
                addEvent({
                  minute: curMin,
                  type: 'pass',
                  clubId: atkClub.id,
                  text: phaseText,
                });
              }

              if (s.passChain >= 3 && Math.random() < 0.14) {
                const oppSide: 'home' | 'away' = s.possession === 'home' ? 'away' : 'home';
                const interceptorIdx = findNearestPlayerIdx(oppSide, targetX, targetY, true);
                s.possession = oppSide;
                s.carrierIdx = interceptorIdx;
                s.passChain = 0;
                s.attackPhase = 'counter';
                s.oneTwoReturnIdx = null;
                setCrowdIntensity('calm', mutedRef.current);
                emitBubble(s.nodes[interceptorIdx]?.player.id, 'İyi müdahale!', 'tackle', 1200);
              }
            }
          }
        }

        // Minute clock updates (throttled through flushUiState at <= 2Hz!)
        if (curMin > s.lastTickMinute) {
          s.lastTickMinute = curMin;
          s.uiDirty = true;

          if (curMin === 45) {
            addEvent({
              minute: 45,
              type: 'whistle',
              clubId: homeClubRef.current.id,
              text: 'İlk yarı sona erdi. Takımlar devre arasına gidiyor.',
            }, true);
            playWhistle(mutedRef.current, false);
            emitVoice('halftime');
          } else if (curMin === 46) {
            beginKickoffReset('away', '2. YARI SANTRA', 'İkinci yarı için takımlar sahada yerini alıyor.');
            emitVoice('kickoff');
          } else if (curMin === 90 && !s.stoppageAnnounced) {
            s.stoppageAnnounced = true;
            setStoppageAdded(s.stoppageMinutes);
            addEvent({
              minute: 90,
              type: 'whistle',
              clubId: homeClubRef.current.id,
              text: `Dördüncü hakem tabelayı kaldırdı: +${s.stoppageMinutes} dakika uzatma oynanacak!`,
            }, true);
          } else if (
            curMin > 12 &&
            curMin < 88 &&
            curMin !== s.lastCardEventMin &&
            s.phase.kind === 'open' &&
            !s.pendingGoalReplay &&
            !r.active &&
            Math.random() < 0.055
          ) {
            s.lastCardEventMin = curMin;
            const defFirst: 'home' | 'away' = s.possession === 'home' ? 'away' : 'home';
            const cSide: 'home' | 'away' = Math.random() < 0.72 ? defFirst : (Math.random() < 0.5 ? 'home' : 'away');
            const cClub = cSide === 'home' ? homeClubRef.current : awayClubRef.current;
            const eligible = s.nodes.filter((n) => n.team === cSide && !n.sentOff && n.slotIndex !== 0);
            const activeOnSide = s.nodes.filter((n) => n.team === cSide && !n.sentOff).length;

            if (eligible.length > 0 && activeOnSide > 8) {
              // Prefer nearby defender to the play so VAR tackle looks authentic
              let offender = pick(eligible);
              if (Math.random() < 0.75) {
                let bestD = Infinity;
                for (let k = 0; k < eligible.length; k++) {
                  const cand = eligible[k];
                  const d = Math.hypot(cand.x - s.ballX, cand.y - s.ballY);
                  if (d < bestD) {
                    bestD = d;
                    offender = cand;
                  }
                }
              }
              const offenderIdx = s.nodes.indexOf(offender);
              const directRed = Math.random() < 0.16;
              const isSecondYellow = !directRed && offender.yellowCards >= 1;
              const isRed = directRed || isSecondYellow;
              const reason = directRed
                ? pick(['Son Adam Faulü', 'Tehlikeli Kayış', 'Şiddetli Müdahale'])
                : isSecondYellow
                  ? pick(['İkinci Sarıdan İhraç', 'Sert Müdahale', 'Taktik Faul'])
                  : pick(['Sert Müdahale', 'Tehlikeli Kayış', 'Taktik Faul', 'Geç Kalınmış Müdahale']);

              // Snapshot last 3s & ensure visible lunge/tackle onto nearest opponent at the climax
              const clip = buildReplayClip(3.0);
              const duration = Math.max(2.0, clip[clip.length - 1]?.t ?? 2.6);
              const oppSide: 'home' | 'away' = cSide === 'home' ? 'away' : 'home';
              const victimIdx =
                s.nodes[s.carrierIdx] && s.nodes[s.carrierIdx].team === oppSide && !s.nodes[s.carrierIdx].sentOff
                  ? s.carrierIdx
                  : findNearestPlayerIdx(oppSide, s.ballX, s.ballY, true);
              const climaxStart = Math.max(0, duration - 0.85);
              for (let fi = 0; fi < clip.length; fi++) {
                const fr = clip[fi];
                if (fr.t >= climaxStart && offenderIdx >= 0 && victimIdx >= 0) {
                  const p = Math.min(1, (fr.t - climaxStart) / Math.max(0.1, duration - climaxStart));
                  const vx = fr.xs[victimIdx];
                  const vy = fr.ys[victimIdx];
                  fr.xs[offenderIdx] = fr.xs[offenderIdx] + (vx - fr.xs[offenderIdx]) * (p * 0.85);
                  fr.ys[offenderIdx] = fr.ys[offenderIdx] + (vy - fr.ys[offenderIdx]) * (p * 0.85);
                  if (p > 0.58) {
                    fr.kickPlayerIdx = offenderIdx;
                    fr.kickAmount = Math.min(1, (p - 0.58) / 0.35);
                  }
                }
              }

              const fast = speedMultiplierRef.current > 3;
              r.clip = clip;
              r.active = true;
              r.kind = 'var_card';
              r.playTime = 0;
              r.duration = duration;
              r.playbackRate = fast ? 1.5 : 0.72;
              r.pendingKickoffTeam = null;
              r.pendingCard = {
                offenderIdx,
                cSide,
                curMin,
                directRed,
                isSecondYellow,
                reason,
              };

              playWhistle(mutedRef.current, false);
              setReplayBanner({
                kind: isRed ? 'red' : 'yellow',
                title: isRed ? '🟥 VAR POZİSYON TEKRARI' : '🟨 VAR POZİSYON TEKRARI',
                playerName: `#${offender.player.shirtNumber} ${offender.player.name} (${cClub.shortName})`,
                reason,
                clubColor: isRed ? '#EF4444' : '#FACC15',
                scoreOrSub: isRed ? (directRed ? 'Doğrudan Kırmızı Kart İncelemesi' : '2. Sarıdan İhraç İncelemesi') : 'Sarı Kart İncelemesi',
              });
            }
          }
        }

        // Record lightweight 4s circular replay buffer during open play & goal finish
        if (
          !r.active &&
          (s.phase.kind === 'open' ||
            s.phase.kind === 'goal_celebration' ||
            s.phase.kind === 'free_kick' ||
            s.phase.kind === 'corner')
        ) {
          recordReplaySample(dtRaw);
        }

        // Full-time
        if (s.minuteFloat >= 90 + s.stoppageMinutes && !finishedRef.current) {
          emitVoice('fulltime');
          clearReplayMemory();
          finishedRef.current = true;
          setFinished(true);
          stopAllAmbience();
          playWhistle(mutedRef.current, true);
          if (isOnlineOfficial && liveMatchKey && !onlineFinishSyncedRef.current) {
            onlineFinishSyncedRef.current = true;
            finishLiveMatchDoc(liveMatchKey, s.homeGoals, s.awayGoals).catch(() => {});
          }
          if (finishDisposeTimerRef.current !== null) {
            window.clearTimeout(finishDisposeTimerRef.current);
          }
          finishDisposeTimerRef.current = window.setTimeout(() => {
            finishDisposeTimerRef.current = null;
            cancelCommentary();
            disposeAudioEngine();
          }, 1600);
          addEvent({
            minute: 90 + s.stoppageMinutes,
            type: 'whistle',
            clubId: homeClubRef.current.id,
            text: `Maç sona erdi! ${homeClubRef.current.shortName} ${s.homeGoals} - ${s.awayGoals} ${awayClubRef.current.shortName}.`,
          }, true);
          flushUiState(now, true);
        } else {
          flushUiState(now, s.uiForceFlush);
        }
      }

      // Push latest simulation coords straight into Pitch3DScene ref (zero React re-renders!)
      syncLive3DState();
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (finishDisposeTimerRef.current !== null) {
        window.clearTimeout(finishDisposeTimerRef.current);
        finishDisposeTimerRef.current = null;
      }
      cancelCommentary();
      clearReplayMemory();
      disposeAudioEngine();
    };
  }, [fixture.id, homeClub.id, awayClub.id]);

  const handleStartMatch = () => {
    setStarted(true);
    startedRef.current = true;
    setPaused(false);
    pausedRef.current = false;
    if (commentatorRef.current) unlockSpeechSynthesis();
    if (!soundMuted) {
      prewarmAudioEngine(false);
      startCrowdAmbience(false);
      if (weatherMode === 'rain') startRainAmbience(false);
    }
    playWhistle(soundMuted, false);
    const weatherLabel =
      weatherMode === 'rain' ? 'yağmurlu havada ' : weatherMode === 'night' ? 'projektör ışıkları altında ' : 'güneşli havada ';
    const openEvent: MatchEvent = {
      minute: 1,
      type: 'whistle',
      clubId: homeClub.id,
      text: `Hakem düdüğü çaldı! ${homeClub.shortName} - ${awayClub.shortName} maçı ${homeClub.stadiumName}'da ${weatherLabel}başladı.`,
    };
    simRef.current.events = [openEvent];
    emitVoice('kickoff');
  };

  useEffect(() => {
    if (!autoStart) return;
    if (simRef.current.events.length === 0) {
      const openEvent: MatchEvent = {
        minute: 1,
        type: 'whistle',
        clubId: homeClub.id,
        text: `Canlı Yayın Başladı! ${homeClub.shortName} - ${awayClub.shortName} mücadelesi oynanıyor.`,
      };
      simRef.current.events = [openEvent];
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart, fixture.id]);

  const handleToggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) el.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.().catch(() => {});
  };

  const handleCompleteReturn = () => {
    stopAllAmbience();
    const s = simRef.current;
    const playerRatings: Record<string, number> = {};
    for (const n of s.nodes) {
      const clubId = n.team === 'home' ? homeClub.id : awayClub.id;
      const gf = n.team === 'home' ? s.homeGoals : s.awayGoals;
      const ga = n.team === 'home' ? s.awayGoals : s.homeGoals;
      const resultBonus = gf > ga ? 0.45 : gf === ga ? 0.05 : -0.35;
      let goals = 0;
      let assists = 0;
      for (const sc of s.goalScorers) {
        if (sc.clubId === clubId && sc.playerName === n.player.name) goals += 1;
        if (sc.clubId === clubId && sc.assistName === n.player.name) assists += 1;
      }
      const isDefOrGk = n.player.group === 'GK' || n.player.group === 'DEF';
      const cleanSheetBonus = isDefOrGk && ga === 0 ? 0.5 : 0;
      const concededPenalty = isDefOrGk ? Math.min(1.0, ga * 0.25) : 0;
      const cardPenalty = (n.sentOff ? 1.4 : 0) + (n.yellowCards > 0 ? 0.25 * n.yellowCards : 0);
      const perfSeed = (Math.random() - 0.35) * 0.9 + (n.player.rating - 70) * 0.015;
      const raw = 6.55 + resultBonus + goals * 0.9 + assists * 0.55 + cleanSheetBonus - concededPenalty - cardPenalty + perfSeed;
      playerRatings[n.player.id] = Number(Math.max(5.0, Math.min(10.0, raw)).toFixed(1));
    }
    const playerMatchStats: Record<string, { fitness: number; yellowCards: number; sentOff: boolean }> = {};
    for (const n of s.nodes) {
      playerMatchStats[n.player.id] = {
        fitness: Math.round(n.stamina),
        yellowCards: n.yellowCards,
        sentOff: n.sentOff,
      };
    }
    const possSum = Math.max(1, s.homePoss + s.awayPoss);
    const homePossession = Math.round((s.homePoss / possSum) * 100);
    const summaryStats: MatchSummaryStats = {
      homeShots: s.homeShots,
      awayShots: s.awayShots,
      homeOnTarget: s.homeOnTarget,
      awayOnTarget: s.awayOnTarget,
      homeCorners: s.homeCorners,
      awayCorners: s.awayCorners,
      homePossession,
      awayPossession: 100 - homePossession,
      homeYellows: s.homeYellows,
      awayYellows: s.awayYellows,
      homeReds: s.homeReds,
      awayReds: s.awayReds,
    };
    onMatchComplete({
      fixtureId: fixture.id,
      homeClubId: homeClub.id,
      awayClubId: awayClub.id,
      homeGoals: s.homeGoals,
      awayGoals: s.awayGoals,
      attendance: isFriendly ? 0 : ticketInfo.attendance,
      ticketIncome: isFriendly ? 0 : ticketInfo.income,
      events: s.events,
      goalScorers: s.goalScorers,
      stats: summaryStats,
      playerRatings: isFriendly ? undefined : playerRatings,
      playerMatchStats: isFriendly ? undefined : playerMatchStats,
    });
  };

  const handleOpenSubPanel = () => {
    if (subsUsed >= 5) return;
    wasPausedBeforeSubRef.current = paused;
    if (!isOnlineOfficial) {
      setPaused(true);
    }
    setShowTacticsMenu(false);
    setSubOutId(null);
    setSubInId(null);
    setShowSubModal(true);
  };

  const handleCloseSubPanel = () => {
    setShowSubModal(false);
    setSubOutId(null);
    setSubInId(null);
    if (!isOnlineOfficial && !wasPausedBeforeSubRef.current && !finished) {
      setPaused(false);
    }
  };

  const handleConfirmSub = () => {
    if (!subOutId || !subInId || subsUsed >= 5) return;
    if (isUserHome) {
      const outP = liveHomeStarters.find((p) => p.id === subOutId);
      const inP = liveHomeBench.find((p) => p.id === subInId);
      if (!outP || !inP) return;
      const node = simRef.current.nodes.find((n) => n.team === 'home' && n.player.id === outP.id);
      if (node?.sentOff) return;
      setLiveHomeStarters(liveHomeStarters.map((p) => (p.id === outP.id ? { ...inP, isStarter: true, slotIndex: outP.slotIndex } : p)));
      setLiveHomeBench(liveHomeBench.map((p) => (p.id === inP.id ? { ...outP, isStarter: false, slotIndex: null } : p)));
      if (node) {
        node.player = inP;
        node.stamina = inP.fitness;
        node.yellowCards = 0;
      }
      const ev: MatchEvent = {
        minute: Math.max(1, minute),
        type: 'sub',
        clubId: homeClub.id,
        text: `Değişiklik (${homeClub.shortName}): #${outP.shirtNumber} ${outP.name} çıktı, #${inP.shirtNumber} ${inP.name} oyuna girdi.`,
      };
      simRef.current.events = [ev, ...simRef.current.events].slice(0, 12);
      emitBubble(inP.id, 'Oyuna girdi!', 'pass', 1400, true);
    } else {
      const outP = liveAwayStarters.find((p) => p.id === subOutId);
      const inP = liveAwayBench.find((p) => p.id === subInId);
      if (!outP || !inP) return;
      const node = simRef.current.nodes.find((n) => n.team === 'away' && n.player.id === outP.id);
      if (node?.sentOff) return;
      setLiveAwayStarters(liveAwayStarters.map((p) => (p.id === outP.id ? { ...inP, isStarter: true, slotIndex: outP.slotIndex } : p)));
      setLiveAwayBench(liveAwayBench.map((p) => (p.id === inP.id ? { ...outP, isStarter: false, slotIndex: null } : p)));
      if (node) {
        node.player = inP;
        node.stamina = inP.fitness;
        node.yellowCards = 0;
      }
      const ev: MatchEvent = {
        minute: Math.max(1, minute),
        type: 'sub',
        clubId: awayClub.id,
        text: `Değişiklik (${awayClub.shortName}): #${outP.shirtNumber} ${outP.name} çıktı, #${inP.shirtNumber} ${inP.name} oyuna girdi.`,
      };
      simRef.current.events = [ev, ...simRef.current.events].slice(0, 12);
      emitBubble(inP.id, 'Oyuna girdi!', 'pass', 1400, true);
    }
    syncLive3DState();
    onLiveSub?.(userClubId, subOutId, subInId);
    if (isOnlineOfficial && liveMatchKey) {
      recordLiveMatchSub(liveMatchKey, userSide, `${subOutId}|${subInId}|${Math.max(1, minute)}`).catch(() => {});
    }
    setSubsUsed((c) => Math.min(5, c + 1));
    setSubOutId(null);
    setSubInId(null);
    setShowSubModal(false);
    if (!isOnlineOfficial && !wasPausedBeforeSubRef.current && !finished) {
      setPaused(false);
    }
  };

  const getLivePlayerRating = (player: Player, node?: SimPlayerNode): number => {
    const s = simRef.current;
    const gf = userSide === 'home' ? s.homeGoals : s.awayGoals;
    const ga = userSide === 'home' ? s.awayGoals : s.homeGoals;
    let goals = 0;
    let assists = 0;
    for (const sc of s.goalScorers) {
      if (sc.clubId === userClub.id && sc.playerName === player.name) goals += 1;
      if (sc.clubId === userClub.id && sc.assistName === player.name) assists += 1;
    }
    const resultAdj = gf > ga ? 0.35 : gf === ga ? 0.0 : -0.25;
    const cardAdj = (node?.sentOff ? -1.4 : 0) + ((node?.yellowCards ?? 0) > 0 ? -0.25 * (node?.yellowCards ?? 0) : 0);
    const stamAdj = (((node?.stamina ?? player.fitness) - 70) / 100) * 0.45;
    const baseAdj = (player.rating - 70) * 0.025;
    const val = 6.6 + resultAdj + goals * 0.85 + assists * 0.55 + cardAdj + stamAdj + baseAdj;
    return Number(Math.max(4.5, Math.min(9.9, val)).toFixed(1));
  };

  const userLiveStarters = isUserHome ? liveHomeStarters : liveAwayStarters;
  const userLiveBench = isUserHome ? liveHomeBench : liveAwayBench;
  const totalPoss = Math.max(1, homeStats.possTicks + awayStats.possTicks);
  const homePossPct = Math.round((homeStats.possTicks / totalPoss) * 100);
  const awayPossPct = 100 - homePossPct;

  const formattedClock = finished
    ? 'MS'
    : minute > 90
      ? `90+${minute - 90}'`
      : stoppageAdded > 0 && minute === 90
        ? `90' (+${stoppageAdded})`
        : `${minute}'`;

  const weatherShortLabel =
    weatherMode === 'rain'
      ? 'Yağmurlu'
      : weatherMode === 'night'
        ? 'Projektörlü'
        : 'Güneşli';

  const subsRemaining = Math.max(0, 5 - subsUsed);
  const selectedOutPlayer = userLiveStarters.find((p) => p.id === subOutId) ?? null;
  const selectedInPlayer = userLiveBench.find((p) => p.id === subInId) ?? null;
  const activeTacticPreset = TACTIC_PRESET_MAP[activeTacticId] ?? TACTIC_PRESET_MAP.dengeli;

  const handleToggleCommentator = () => {
    setCommentatorEnabled((prev) => {
      const next = !prev;
      if (next) unlockSpeechSynthesis();
      else cancelCommentary();
      return next;
    });
  };

  return (
    <div
      ref={containerRef}
      className={`flex flex-col gap-2 min-h-0 flex-1 ${
        isFullscreen ? 'bg-[#0B111A] p-2.5 h-screen w-screen overflow-hidden' : 'h-full'
      }`}
    >
      {/* Expanded Full-Width 3D Pitch + Single-Row Control Bar */}
      <div className="flex-1 min-w-0 flex flex-col gap-2 min-h-0">
        {/* Main 3D Broadcast Stadium Viewport */}
        <div className="relative flex-1 min-w-0 min-h-0 w-full h-full rounded-xl overflow-hidden border border-[#243247] bg-[#0B111A]">
          <Pitch3DScene
            mode="match"
            homeClub={homeClub}
            awayClub={awayClub}
            userSide={userSide}
            weatherMode={weatherMode}
            liveStateRef={live3DRef}
            cornerScoreboard={
              started && !replayBanner
                ? {
                    clockText: formattedClock,
                    homeCode: homeClub.shortCode,
                    awayCode: awayClub.shortCode,
                    homeGoals,
                    awayGoals,
                    homeReds,
                    awayReds,
                    homeColor: kitPair.home.primary,
                    awayColor: kitPair.away.primary,
                    weatherLabel: weatherShortLabel,
                  }
                : undefined
            }
            topRightAction={
              <div className="flex items-center gap-1.5">
                {replayBanner && !showSubModal && (
                  <button
                    type="button"
                    onClick={() => skipReplayRef.current?.()}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0B111A]/95 hover:bg-amber-500 hover:text-[#0B111A] border border-amber-400/70 text-amber-300 text-xs font-bold shadow-lg transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                    Tekrarı Geç
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleToggleCommentator}
                  title={commentatorEnabled ? 'Spiker Sesi Açık' : 'Spiker Sesi Kapalı'}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-bold shadow-lg transition-colors cursor-pointer whitespace-nowrap ${
                    commentatorEnabled
                      ? 'bg-[#0B111A]/90 border-emerald-400/60 text-emerald-300 hover:bg-emerald-500/20'
                      : 'bg-[#0B111A]/90 border-slate-500/50 text-slate-300 hover:bg-slate-700/60'
                  }`}
                >
                  {commentatorEnabled ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                  <span className="hidden sm:inline">
                    {commentatorEnabled ? 'Spiker Sesi Açık' : 'Spiker Sesi Kapalı'}
                  </span>
                </button>
              </div>
            }
            className="w-full h-full flex-1 min-w-0 min-h-0"
          />

        {/* Compact Translucent Bottom In-Pitch Broadcast Stats Strip */}
        {started && (
          <div
            className="absolute inset-x-0 bottom-0 px-3 sm:px-4 py-1.5 border-t border-white/10 flex items-center justify-between gap-3 text-[11px] text-slate-200 pointer-events-none"
            style={{ background: 'rgba(11, 17, 26, 0.86)' }}
          >
            <div className="font-mono-num whitespace-nowrap">
              <span className="text-slate-400 hidden sm:inline">Şut: </span>
              <strong className="text-white">{homeStats.shots}</strong>
              <span className="text-slate-300"> ({homeStats.onTarget})</span>
              <span className="text-slate-500 mx-1.5">·</span>
              <span className="text-amber-300 font-semibold">{homeStats.corners} K</span>
            </div>

            <div className="flex-1 max-w-[240px] flex items-center gap-2 font-mono-num">
              <span className="text-[10px] font-bold text-white w-8 text-right">%{homePossPct}</span>
              <div className="flex-1 h-1.5 bg-white/15 rounded-full overflow-hidden flex">
                <div
                  style={{ width: `${homePossPct}%`, backgroundColor: kitPair.home.primary }}
                  className="h-full transition-all duration-300"
                />
                <div
                  style={{ width: `${awayPossPct}%`, backgroundColor: kitPair.away.primary }}
                  className="h-full transition-all duration-300"
                />
              </div>
              <span className="text-[10px] font-bold text-white w-8">%{awayPossPct}</span>
            </div>

            <div className="font-mono-num text-right whitespace-nowrap">
              <span className="text-amber-300 font-semibold">{awayStats.corners} K</span>
              <span className="text-slate-500 mx-1.5">·</span>
              <strong className="text-white">{awayStats.shots}</strong>
              <span className="text-slate-300"> ({awayStats.onTarget})</span>
              <span className="text-slate-400 hidden sm:inline"> :Şut</span>
            </div>
          </div>
        )}

        {/* Set-piece badge */}
        {setPieceLabel && !goalBanner && !replayBanner && !showSubModal && (
          <div
            className="absolute top-3 left-3 px-3 py-1 rounded-lg border border-amber-400/80 text-amber-300 font-display font-bold text-xs tracking-widest pointer-events-none"
            style={{ background: 'rgba(11, 17, 26, 0.92)' }}
          >
            {setPieceLabel}
          </div>
        )}

        {/* Broadcast GOL! Banner with Scorer + Assist */}
        {goalBanner && !replayBanner && !showSubModal && (
          <div className="absolute inset-x-0 top-4 flex justify-center pointer-events-none px-4">
            <div
              className="border border-amber-400 rounded-xl px-5 py-2.5 shadow-2xl text-center min-w-[240px]"
              style={{ background: 'rgba(11, 17, 26, 0.94)' }}
            >
              <div className="font-display font-extrabold text-xl sm:text-2xl tracking-wider text-amber-400">
                GOL! · {goalBanner.clubName}
              </div>
              <div className="text-xs sm:text-sm font-semibold text-white mt-0.5">
                Gol: {goalBanner.scorer}
                {goalBanner.assist ? (
                  <span className="text-slate-300 font-normal"> · Asist: {goalBanner.assist}</span>
                ) : null}
              </div>
              <div className="font-mono-num text-xs text-emerald-400 mt-0.5">{goalBanner.scoreText}</div>
            </div>
          </div>
        )}

        {/* 1-Time Goal / VAR Card Replay Overlay */}
        {replayBanner && !showSubModal && (
          <div className="absolute top-3 left-3 z-20 pointer-events-none max-w-[68%] sm:max-w-md">
            <div
              className={`rounded-xl px-3.5 py-2 shadow-2xl border ${
                replayBanner.kind === 'goal'
                  ? 'border-amber-400/80'
                  : replayBanner.kind === 'red'
                    ? 'border-rose-500/85'
                    : 'border-yellow-400/85'
              }`}
              style={{ background: 'rgba(11, 17, 26, 0.92)' }}
            >
              <div className="flex items-center gap-2">
                <RotateCcw
                  className={`w-3.5 h-3.5 shrink-0 animate-spin ${
                    replayBanner.kind === 'goal'
                      ? 'text-amber-400'
                      : replayBanner.kind === 'red'
                        ? 'text-rose-400'
                        : 'text-yellow-300'
                  }`}
                  style={{ animationDuration: '2.8s' }}
                />
                <span
                  className={`font-display font-extrabold text-xs sm:text-sm tracking-wide ${
                    replayBanner.kind === 'goal'
                      ? 'text-amber-300'
                      : replayBanner.kind === 'red'
                        ? 'text-rose-300'
                        : 'text-yellow-300'
                  }`}
                >
                  {replayBanner.title}
                </span>
              </div>
              <div className="text-xs font-bold text-white mt-0.5 truncate">
                {replayBanner.playerName}
              </div>
              {replayBanner.reason ? (
                <div className="text-[11px] font-semibold text-amber-200 mt-0.5">
                  Sebep: <span className="text-white">{replayBanner.reason}</span>
                </div>
              ) : (
                <div className="text-[11px] font-mono-num text-emerald-300 mt-0.5">
                  {replayBanner.scoreOrSub}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Pre-match overlay */}
        {!started && (
          <div
            className="absolute inset-0 z-30 flex flex-col items-center justify-center p-5 text-center"
            style={{ background: 'rgba(11, 17, 26, 0.62)' }}
          >
            <div className="text-xs font-semibold uppercase tracking-widest text-emerald-400 mb-1.5">
              {isFriendly
                ? 'Hazırlık Maçı'
                : `Hafta ${fixture.week} · Anadolu Ligi Canlı Yayın`}
            </div>
            <h3 className="font-display text-2xl sm:text-3xl font-bold text-white mb-1.5">
              {homeClub.shortName} vs {awayClub.shortName}
            </h3>
            {!isFriendly && onlineBonusActive && (
              <div className="mb-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-[11px] font-bold">
                Canlı Kenar Yönetimi Bonusu Aktif (+%1.5)
              </div>
            )}
            <p className="text-xs sm:text-sm text-slate-200 mb-5 font-mono-num">
              {isFriendly
                ? 'Gelir: ₺0 · Kondisyon, moral, kart ve sakatlık etkisi yoktur'
                : `Beklenen Seyirci: ${ticketInfo.attendance.toLocaleString('tr-TR')} · Bilet Geliri: ${formatTRY(ticketInfo.income)}`}
            </p>
            <button
              onClick={handleStartMatch}
              className="flex items-center gap-2 px-6 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0B111A] font-semibold transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              {isFriendly ? 'Hazırlık Maçını Başlat' : 'Maçı Başlat'}
            </button>
          </div>
        )}

        {/* Full-time overlay */}
        {finished && (
          <div
            className="absolute inset-0 z-30 flex flex-col items-center justify-center p-5 text-center"
            style={{ background: 'rgba(11, 17, 26, 0.8)' }}
          >
            <div className="text-xs font-semibold uppercase tracking-widest text-amber-400 mb-1">
              {isFriendly ? 'Hazırlık Maçı Sonucu' : 'Maç Sonucu'}
            </div>
            <div className="font-display text-3xl sm:text-4xl font-extrabold text-white mb-1.5 font-mono-num">
              {homeClub.shortName} {homeGoals} - {awayGoals} {awayClub.shortName}
            </div>
            <p className="text-xs sm:text-sm text-emerald-300 mb-5 font-mono-num">
              {isFriendly
                ? 'Hazırlık maçı tamamlandı'
                : `${isUserHome ? `Bilet Geliri: +${formatTRY(ticketInfo.income)} · ` : ''}Seyirci: ${ticketInfo.attendance.toLocaleString('tr-TR')}`}
            </p>
            <button
              onClick={handleCompleteReturn}
              className="flex items-center gap-2 px-6 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0B111A] font-semibold transition-colors cursor-pointer"
            >
              <CheckCircle2 className="w-5 h-5" />
              {isFriendly ? 'Hazırlık Maçını Kapat' : 'Maçı Tamamla ve Lige Dön'}
            </button>

            {/* Post-Match Sponsor Slot */}
            <div className="mt-4 w-full max-w-lg bg-[#0B1412]/95 border border-emerald-500/30 rounded-xl px-3 py-2 flex items-center justify-between gap-2">
              <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-[9px] font-bold uppercase tracking-wider text-amber-300 shrink-0">
                SPONSOR
              </span>
              <span className="text-[11px] font-medium text-slate-300 truncate text-center flex-1">
                Resmi Lig Partneri
              </span>
            </div>
          </div>
        )}

        {/* Compact Over-Pitch Substitution Panel (5 substitutions max, confirm button) */}
        {showSubModal && (
          <div className="fixed inset-0 z-50 sm:absolute sm:inset-0 sm:z-30 bg-[#0B111A]/90 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-3">
            <div className="bg-[#121A26] border border-[#243247] rounded-xl w-full h-full max-h-[540px] sm:max-h-full flex flex-col overflow-hidden shadow-2xl">
              {/* Header */}
              <div className="px-3.5 py-2 border-b border-[#243247] flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <ArrowLeftRight className="w-4 h-4 text-emerald-400 shrink-0" />
                  <h3 className="font-display text-sm sm:text-base font-bold text-white truncate">
                    Oyuncu Değişikliği
                  </h3>
                  <span className="text-[11px] font-mono-num text-amber-300 bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 rounded shrink-0">
                    Kalan: {subsRemaining}/5
                  </span>
                </div>
                <button
                  onClick={handleCloseSubPanel}
                  aria-label="Kapat"
                  className="p-1 rounded-lg hover:bg-[#182232] text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Dual-column lists */}
              <div className="flex-1 min-h-0 grid sm:grid-cols-2 gap-2.5 p-2.5 sm:p-3 overflow-hidden">
                {/* Left: On-pitch İlk 11 */}
                <div className="flex flex-col min-h-0">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-300 mb-1.5 px-1 shrink-0">
                    <span>İlk 11 (Çıkacak Oyuncu)</span>
                    <span className="text-slate-500 font-normal">Kondisyon · Puan</span>
                  </div>
                  <div className="flex-1 min-h-0 overflow-y-auto space-y-1 pr-1">
                    {userLiveStarters.map((p) => {
                      const liveNode = simRef.current.nodes.find((n) => n.player.id === p.id);
                      const liveStam = Math.round(liveNode?.stamina ?? p.fitness);
                      const liveRating = getLivePlayerRating(p, liveNode);
                      const sentOff = Boolean(liveNode?.sentOff);
                      const selected = subOutId === p.id;
                      const barColor =
                        liveStam > 60 ? 'bg-emerald-400' : liveStam > 35 ? 'bg-amber-400' : 'bg-rose-500';
                      return (
                        <button
                          key={p.id}
                          type="button"
                          disabled={sentOff}
                          onClick={() => setSubOutId(p.id)}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left text-xs border transition-colors cursor-pointer disabled:opacity-35 ${
                            selected
                              ? 'bg-rose-500/20 border-rose-500 text-white'
                              : 'bg-[#182232] border-[#243247] text-slate-200 hover:bg-[#243247]'
                          }`}
                        >
                          <span className="flex items-center gap-1.5 min-w-0">
                            <span className={`px-1.5 py-0.5 rounded font-bold text-[10px] shrink-0 ${POSITION_BADGE_CLASSES[p.group]}`}>
                              {p.position}
                            </span>
                            <span className="font-mono-num text-[10px] text-slate-400 w-5 shrink-0">
                              #{p.shirtNumber}
                            </span>
                            <span className="font-medium truncate">
                              {p.name}
                              {sentOff ? ' (KK)' : ''}
                            </span>
                          </span>
                          <span className="flex items-center gap-2 shrink-0">
                            <span className="flex items-center gap-1">
                              <span className="w-10 h-1.5 rounded-full bg-white/10 overflow-hidden inline-block">
                                <span
                                  className={`block h-full ${barColor}`}
                                  style={{ width: `${Math.max(0, Math.min(100, liveStam))}%` }}
                                />
                              </span>
                              <span className="font-mono-num text-[10px] text-slate-300 w-7 text-right">
                                %{liveStam}
                              </span>
                            </span>
                            <span
                              className={`font-mono-num text-[11px] font-bold w-6 text-right ${
                                liveRating >= 7.3
                                  ? 'text-emerald-300'
                                  : liveRating >= 6.4
                                    ? 'text-amber-300'
                                    : 'text-rose-400'
                              }`}
                            >
                              {liveRating.toFixed(1)}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Right: Bench */}
                <div className="flex flex-col min-h-0">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-300 mb-1.5 px-1 shrink-0">
                    <span>Yedek Kulübesi (Girecek Oyuncu)</span>
                    <span className="text-slate-500 font-normal">Güç</span>
                  </div>
                  <div className="flex-1 min-h-0 overflow-y-auto space-y-1 pr-1">
                    {userLiveBench.map((p) => {
                      const selected = subInId === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setSubInId(p.id)}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left text-xs border transition-colors cursor-pointer ${
                            selected
                              ? 'bg-emerald-500/20 border-emerald-500 text-white'
                              : 'bg-[#182232] border-[#243247] text-slate-200 hover:bg-[#243247]'
                          }`}
                        >
                          <span className="flex items-center gap-1.5 min-w-0">
                            <span className={`px-1.5 py-0.5 rounded font-bold text-[10px] shrink-0 ${POSITION_BADGE_CLASSES[p.group]}`}>
                              {p.position}
                            </span>
                            <span className="font-mono-num text-[10px] text-slate-400 w-5 shrink-0">
                              #{p.shirtNumber}
                            </span>
                            <span className="font-medium truncate">{p.name}</span>
                          </span>
                          <span className="font-mono-num text-xs font-bold text-emerald-300 shrink-0">
                            {p.rating}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Footer confirm bar */}
              <div className="px-3.5 py-2 border-t border-[#243247] bg-[#0E1520] flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="text-[11px] text-slate-300 truncate min-w-0">
                  {selectedOutPlayer && selectedInPlayer ? (
                    <span>
                      <strong className="text-rose-300">#{selectedOutPlayer.shirtNumber} {selectedOutPlayer.name}</strong>
                      {' '}→{' '}
                      <strong className="text-emerald-300">#{selectedInPlayer.shirtNumber} {selectedInPlayer.name}</strong>
                    </span>
                  ) : selectedOutPlayer ? (
                    <span>Şimdi yedek kulübesinden girecek oyuncuyu seçin.</span>
                  ) : (
                    <span>Çıkacak ve girecek oyuncuları seçip onaylayın.</span>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleCloseSubPanel}
                    className="px-3 py-1.5 rounded-lg bg-[#182232] hover:bg-[#243247] border border-[#243247] text-xs text-slate-200 cursor-pointer"
                  >
                    Vazgeç
                  </button>
                  <button
                    type="button"
                    disabled={!subOutId || !subInId || subsRemaining <= 0}
                    onClick={handleConfirmSub}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed text-[#0B111A] text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Değişikliği Onayla
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Slim Single-Row Control Bar */}
      <div className="relative bg-[#121A26] border border-[#243247] rounded-xl px-2.5 py-1.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 shrink-0">
        {/* Left group: Speed Toggle (Career/Friendly only) or Locked Sync Badge (Online Official) + Tactics Dropdown */}
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5">
          {isOnlineOfficial ? (
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-semibold whitespace-nowrap">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
              <span>Canlı · Senkron Hız</span>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  const nextFast = !fastMode;
                  speedMultiplierRef.current = nextFast ? FAST_SPEED_MULT : NORMAL_SPEED_MULT;
                  setFastMode(nextFast);
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  fastMode
                    ? 'bg-amber-500 hover:bg-amber-400 text-[#0B111A]'
                    : 'bg-emerald-500 hover:bg-emerald-400 text-[#0B111A]'
                }`}
              >
                {fastMode ? (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Normal Oyun
                  </>
                ) : (
                  <>
                    <FastForward className="w-3.5 h-3.5" />
                    Hızlı Oyun
                  </>
                )}
              </button>

              {started && !finished && (
                <button
                  type="button"
                  onClick={() => setPaused((p) => !p)}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#182232] hover:bg-[#243247] border border-[#243247] text-xs text-white cursor-pointer whitespace-nowrap"
                >
                  {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                  {paused ? 'Devam' : 'Duraklat'}
                </button>
              )}
            </>
          )}

          {/* Collapsible Tactics Dropdown Menu */}
          <div ref={tacticsMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setShowTacticsMenu((v) => !v)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                showTacticsMenu
                  ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                  : 'bg-[#182232] hover:bg-[#243247] border-[#243247] text-slate-100'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-400" />
              <span>Taktikler</span>
              <span className="hidden md:inline text-[10px] text-slate-400 font-normal">
                ({activeTacticPreset.formation})
              </span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showTacticsMenu ? 'rotate-180' : ''}`} />
            </button>

            {showTacticsMenu && (
              <div className="absolute bottom-full left-0 mb-2 z-40 w-60 bg-[#121A26] border border-[#243247] rounded-xl shadow-2xl p-1.5 flex flex-col gap-1">
                {TACTIC_PRESETS.map((preset) => {
                  const isActive = activeTacticId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        handleLiveTacticChange(preset.id);
                        setShowTacticsMenu(false);
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-left text-xs font-semibold transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-emerald-500 text-[#0B111A]'
                          : 'text-slate-200 hover:bg-[#182232]'
                      }`}
                    >
                      <span>{preset.name}</span>
                      {isActive && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right group: Substitute + Sound + Fullscreen */}
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5">
          {started && !finished && (
            <button
              type="button"
              onClick={handleOpenSubPanel}
              disabled={subsRemaining <= 0}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#182232] hover:bg-[#243247] disabled:opacity-45 disabled:cursor-not-allowed border border-[#243247] text-xs text-white font-medium cursor-pointer whitespace-nowrap"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-emerald-400" />
              Oyuncu Değiştir ({subsRemaining}/5)
            </button>
          )}

          <button
            type="button"
            onClick={onToggleMute}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              soundMuted
                ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
            }`}
          >
            {soundMuted ? (
              <>
                <VolumeX className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Ses Kapalı</span>
              </>
            ) : (
              <>
                <Volume2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Ses Açık</span>
              </>
            )}
          </button>

          {started && !finished && onExitMatch && (
            <button
              type="button"
              onClick={() => {
                if (finishDisposeTimerRef.current !== null) {
                  window.clearTimeout(finishDisposeTimerRef.current);
                  finishDisposeTimerRef.current = null;
                }
                cancelCommentary();
                clearReplayMemory();
                disposeAudioEngine();
                onExitMatch();
              }}
              title="Ana Menüye Dön"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#182232] hover:bg-rose-500/20 hover:border-rose-500/40 hover:text-rose-200 border border-[#243247] text-xs font-semibold text-slate-300 transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Çık</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleToggleFullscreen}
            aria-label={isFullscreen ? 'Tam Ekrandan Çık' : 'Tam Ekran'}
            className="p-1.5 rounded-lg bg-[#182232] hover:bg-[#243247] border border-[#243247] text-slate-200 cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>
      </div>
    </div>
  );
};
