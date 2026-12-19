import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Club, ReactionBubble, WeatherMode } from '../types';
import {
  BALL_RADIUS,
  createBallTexture,
  normToWorldX,
  normToWorldZ,
  worldToNorm,
} from '../three/textures';
import { buildStadium } from '../three/stadiumBuilder';
import {
  createPlayerRig,
  getSharedShadowMaterial,
  PlayerRig,
  updatePlayerRigKit,
  updatePlayerRigPose,
} from '../three/playerRig';
import { resolveMatchKitColors } from '../utils/kits';
import {
  loadStadiumBannerConfig,
  STADIUM_BANNERS_UPDATED_EVENT,
} from '../utils/stadiumBanners';

export interface Pitch3DPlayerEntry {
  playerId: string;
  name: string;
  shirtNumber: number;
  team: 'home' | 'away';
  isGK: boolean;
  /** normalized pitch coords (0..1, home attacks left -> right) */
  x: number;
  y: number;
  /** 0..100 live fatigue/stamina */
  stamina: number;
  yellowCards: number;
  sentOff: boolean;
  isSelected?: boolean;
  isCustom?: boolean;
}

export interface Pitch3DLiveState {
  players: Pitch3DPlayerEntry[];
  ballX: number;
  ballY: number;
  /** loft height in normalized units (0..0.8 -> converted to world meters) */
  ballHeight: number;
  ballTargetX: number;
  ballTargetY: number;
  showPassLine: boolean;
  possession: 'home' | 'away';
  carrierIdx: number;
  celebrating: boolean;
  scoringSide: 'home' | 'away' | null;
  celebratorIdx: number | null;
  shakeTimer: number;
  netRippleLeft: number;
  netRippleRight: number;
  /** 0..1 corner floodlight flash pulse on goal */
  goalFlashPulse?: number;
  /** 0..1 active shot/cross trail intensity */
  shotTrailActive: boolean;
  /** Active kicking player index & normalized progress (0..1) */
  kickPlayerIdx: number;
  kickAmount: number;
  /** Active header leap player index & normalized progress (0..1) */
  headerPlayerIdx?: number;
  headerAmount?: number;
  /** Active sliding tackle defender index & normalized progress (0..1) */
  tacklePlayerIdx?: number;
  tackleAmount?: number;
  /** 0..1 live stadium crowd wave / scarf excitement */
  crowdExcitement?: number;
  /** Active goalkeeper lateral dive animation */
  gkDiveSide: 'home' | 'away' | null;
  gkDiveDir: number;
  gkDiveAmount: number;
  pendingSplashes: Array<{ x: number; y: number }>;
  bubbles: ReactionBubble[];
  isRunning: boolean;
}

interface Pitch3DSceneProps {
  mode: 'tactics' | 'match';
  homeClub: Club;
  awayClub: Club;
  /** Which side belongs to the user and can be freely dragged via Raycaster */
  userSide: 'home' | 'away';
  weatherMode: WeatherMode;
  /** For tactical board mode: list of players to show */
  tacticsPlayers?: Pitch3DPlayerEntry[];
  /** For live match mode: imperative ref updated smoothly with ZERO React re-renders */
  liveStateRef?: React.MutableRefObject<Pitch3DLiveState>;
  /** Optional live preview drag callback (no persistence spam during move) */
  onDragPlayerLive?: (playerId: string, ownX: number, ownY: number) => void;
  /** Drag commit callback on pointerup in own-goal-at-0 normalized coords */
  onUpdatePlayerPosition?: (playerId: string, ownX: number, ownY: number) => void;
  /** Optional short-click callback in tactics mode for swapping players */
  onPlayerTap?: (playerId: string) => void;
  /** Corner broadcast scoreboard overlay (shown in match mode when active) */
  cornerScoreboard?: {
    clockText: string;
    homeCode: string;
    awayCode: string;
    homeGoals: number;
    awayGoals: number;
    homeReds?: number;
    awayReds?: number;
    homeColor: string;
    awayColor: string;
    weatherLabel?: string;
  };
  /** Optional top-right action buttons rendered cleanly beside the scoreboard */
  topRightAction?: React.ReactNode;
  className?: string;
}

type QualityTier = 0 | 1 | 2;

function detectInitialQualityTier(): QualityTier {
  if (typeof window === 'undefined') return 1;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const cores = nav.hardwareConcurrency ?? 4;
  const memory = nav.deviceMemory ?? 4;
  const minDim = Math.min(window.innerWidth || 1280, window.innerHeight || 720);
  const coarse =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const isPhone = minDim < 600 || (coarse && minDim < 700);
  const isTablet = coarse && !isPhone;

  if (isPhone || cores <= 2 || memory <= 2) return 0;
  if (isTablet || cores <= 4 || memory <= 4) return 1;
  return 2;
}

function getTierPixelRatio(tier: QualityTier): number {
  if (tier === 0) return 0.85;
  if (tier === 1) return 1;
  return Math.min(window.devicePixelRatio || 1, 1.35);
}

// Pre-allocated math helpers at module scope — ZERO per-frame allocations!
const _tmpVec = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();
const _rollAxis = new THREE.Vector3();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _rayHit = new THREE.Vector3();
const _ndc = new THREE.Vector2();
const _camPos = new THREE.Vector3(0, 44, 57);
const _camLook = new THREE.Vector3(0, 0.5, -1.5);
const _camTarget = {
  camX: 0,
  camY: 44,
  camZ: 57,
  lookX: 0,
  lookY: 0.5,
  lookZ: -1.5,
  trackX: 0,
  trackZ: 0,
  autoZoom: 0,
};

// Smooth 60 FPS native requestAnimationFrame loop (no artificial 30 FPS cap)

// Single shared WebGLRenderer & cached IBL across tab switches so browsers never hit context limits
let sharedRenderer: THREE.WebGLRenderer | null = null;
let sharedEnvTarget: THREE.WebGLRenderTarget | null = null;
let sharedMaxAniso = 1;

function getSharedWebGL(): {
  renderer: THREE.WebGLRenderer;
  envTarget: THREE.WebGLRenderTarget;
  maxAniso: number;
} {
  if (!sharedRenderer) {
    const renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'default',
      alpha: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(1);
    renderer.shadowMap.enabled = false;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    sharedRenderer = renderer;
    sharedMaxAniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  }
  if (!sharedEnvTarget) {
    const pmrem = new THREE.PMREMGenerator(sharedRenderer);
    const roomEnv = new RoomEnvironment();
    sharedEnvTarget = pmrem.fromScene(roomEnv, 0.04);
    roomEnv.dispose();
    pmrem.dispose();
  }
  return { renderer: sharedRenderer, envTarget: sharedEnvTarget, maxAniso: sharedMaxAniso };
}

function resetSharedWebGLOnContextLoss(): void {
  try {
    sharedEnvTarget?.dispose();
    sharedRenderer?.dispose();
  } catch {
    // ignore context-lost dispose errors
  }
  sharedEnvTarget = null;
  sharedRenderer = null;
}

// Reused background Color & Fog objects (zero allocations on weather changes)
const _bgColor = new THREE.Color('#7CC2F4');
const _fog = new THREE.Fog('#8AC9F7', 145, 330);

const BUBBLE_COLORS: Record<ReactionBubble['variant'], { bg: string; border: string; fg: string }> = {
  pass: { bg: '#0F172A', border: '#38BDF8', fg: '#E0F2FE' },
  tackle: { bg: '#0F172A', border: '#10B981', fg: '#D1FAE5' },
  save: { bg: '#0B111A', border: '#F59E0B', fg: '#FEF3C7' },
  dribble: { bg: '#0F172A', border: '#A78BFA', fg: '#EDE9FE' },
  post: { bg: '#451A03', border: '#FBBF24', fg: '#FEF08A' },
  goal: { bg: '#064E3B', border: '#FACC15', fg: '#FEF9C3' },
  card: { bg: '#4C0519', border: '#FB7185', fg: '#FFE4E6' },
};

// Sun / floodlight ground shadow disc offset per weather atmosphere
function getShadowOffsets(w: WeatherMode): { x: number; z: number; opacity: number } {
  if (w === 'day') return { x: -0.44, z: -0.28, opacity: 0.72 }; // angled sunny shadow
  if (w === 'night') return { x: 0.0, z: 0.14, opacity: 0.58 }; // tight overhead floodlight pool
  return { x: 0.16, z: -0.1, opacity: 0.42 }; // soft overcast rain shadow
}

function formatPlayerSurname(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 1) return parts[0] || '';
  const last = parts[parts.length - 1];
  if (/^(Jr\.?|Sr\.?|II|III|IV)$/i.test(last) && parts.length >= 2) {
    return `${parts[parts.length - 2]} ${last}`;
  }
  return last;
}

function drawMiniRadar(
  canvas: HTMLCanvasElement,
  players: Pitch3DPlayerEntry[],
  ballX: number,
  ballY: number,
  carrierIdx: number,
  counterpartIdx: number,
  homeColor: string,
  awayColor: string
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  // Translucent dark pitch backdrop (no opaque card box)
  ctx.fillStyle = 'rgba(6, 13, 24, 0.38)';
  ctx.fillRect(0, 0, W, H);

  const padX = 14;
  const padY = 12;
  const pw = W - padX * 2;
  const ph = H - padY * 2;

  // Semi-transparent white pitch lines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(padX, padY, pw, ph);

  // Halfway line + center circle + center spot
  ctx.beginPath();
  ctx.moveTo(padX + pw * 0.5, padY);
  ctx.lineTo(padX + pw * 0.5, padY + ph);
  ctx.stroke();

  const centerR = (9.15 / 68) * ph;
  ctx.beginPath();
  ctx.arc(padX + pw * 0.5, padY + ph * 0.5, centerR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
  ctx.beginPath();
  ctx.arc(padX + pw * 0.5, padY + ph * 0.5, 2.2, 0, Math.PI * 2);
  ctx.fill();

  // Penalty boxes & 6-yard boxes
  const penW = (16.5 / 105) * pw;
  const penH = (40.32 / 68) * ph;
  const penY = padY + (ph - penH) * 0.5;
  ctx.strokeRect(padX, penY, penW, penH);
  ctx.strokeRect(padX + pw - penW, penY, penW, penH);

  const sixW = (5.5 / 105) * pw;
  const sixH = (18.32 / 68) * ph;
  const sixY = padY + (ph - sixH) * 0.5;
  ctx.strokeRect(padX, sixY, sixW, sixH);
  ctx.strokeRect(padX + pw - sixW, sixY, sixW, sixH);

  // Subtle left/right goal notches
  const goalH = ph * 0.16;
  const goalY = padY + (ph - goalH) * 0.5;
  ctx.strokeRect(padX - 5, goalY, 5, goalH);
  ctx.strokeRect(padX + pw, goalY, 5, goalH);

  // All 22 active players as crisp team-colored dots
  for (let i = 0; i < players.length && i < 22; i++) {
    const p = players[i];
    if (!p || p.sentOff) continue;
    const px = padX + Math.max(0, Math.min(1, p.x)) * pw;
    const py = padY + Math.max(0, Math.min(1, p.y)) * ph;

    if (i === carrierIdx || i === counterpartIdx) {
      ctx.beginPath();
      ctx.arc(px, py, 8.2, 0, Math.PI * 2);
      ctx.strokeStyle = i === carrierIdx ? 'rgba(250, 204, 21, 0.92)' : 'rgba(34, 197, 94, 0.92)';
      ctx.lineWidth = 2.0;
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(px, py, 5.2, 0, Math.PI * 2);
    ctx.fillStyle = p.isGK
      ? p.team === 'home'
        ? '#F59E0B'
        : '#06B6D4'
      : p.team === 'home'
        ? homeColor
        : awayColor;
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = 'rgba(6, 12, 22, 0.9)';
    ctx.stroke();
  }

  // Live ball as bright white dot with crisp dark outline
  const bx = padX + Math.max(0, Math.min(1, ballX)) * pw;
  const by = padY + Math.max(0, Math.min(1, ballY)) * ph;
  ctx.beginPath();
  ctx.arc(bx, by, 5.6, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 2.0;
  ctx.strokeStyle = '#0B111A';
  ctx.stroke();
}

export const Pitch3DScene: React.FC<Pitch3DSceneProps> = ({
  mode,
  homeClub,
  awayClub,
  userSide,
  weatherMode,
  tacticsPlayers,
  liveStateRef,
  onDragPlayerLive,
  onUpdatePlayerPosition,
  onPlayerTap,
  cornerScoreboard,
  topRightAction,
  className = 'w-full aspect-[16/9] max-h-[540px]',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const labelsContainerRef = useRef<HTMLDivElement | null>(null);
  const bubblesContainerRef = useRef<HTMLDivElement | null>(null);
  const flashOverlayRef = useRef<HTMLDivElement | null>(null);
  const radarCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Keep latest props in refs so the WebGL scene NEVER tears down on UI updates
  const weatherModeRef = useRef(weatherMode);
  const modeRef = useRef(mode);
  const userSideRef = useRef(userSide);
  const homeClubRef = useRef(homeClub);
  const awayClubRef = useRef(awayClub);
  const tacticsPlayersRef = useRef(tacticsPlayers ?? []);
  const onDragLiveRef = useRef(onDragPlayerLive);
  const onUpdatePosRef = useRef(onUpdatePlayerPosition);
  const onTapRef = useRef(onPlayerTap);

  useEffect(() => { weatherModeRef.current = weatherMode; }, [weatherMode]);
  useEffect(() => {
    modeRef.current = mode;
    if (sharedRenderer) {
      sharedRenderer.domElement.style.cursor = mode === 'tactics' ? 'grab' : 'default';
    }
  }, [mode]);
  useEffect(() => { userSideRef.current = userSide; }, [userSide]);
  useEffect(() => { homeClubRef.current = homeClub; }, [homeClub]);
  useEffect(() => { awayClubRef.current = awayClub; }, [awayClub]);
  useEffect(() => { tacticsPlayersRef.current = tacticsPlayers ?? []; }, [tacticsPlayers]);
  useEffect(() => { onDragLiveRef.current = onDragPlayerLive; }, [onDragPlayerLive]);
  useEffect(() => { onUpdatePosRef.current = onUpdatePlayerPosition; }, [onUpdatePlayerPosition]);
  useEffect(() => { onTapRef.current = onPlayerTap; }, [onPlayerTap]);

  useEffect(() => {
    const mount = mountRef.current;
    const container = containerRef.current;
    if (!mount || !container) return;

    // 1. Reuse single shared WebGLRenderer with silent hardware-adaptive pixel ratio
    const { renderer, envTarget, maxAniso } = getSharedWebGL();
    let qualityTier: QualityTier = detectInitialQualityTier();
    renderer.setPixelRatio(getTierPixelRatio(qualityTier));

    const initW = Math.max(200, Math.round(container.clientWidth || container.getBoundingClientRect().width || 640));
    const initH = Math.max(160, Math.round(container.clientHeight || container.getBoundingClientRect().height || 360));
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.setSize(initW, initH, false);
    if (renderer.domElement.parentNode !== mount) {
      mount.innerHTML = '';
      mount.appendChild(renderer.domElement);
    }

    // 2. Scene, Fixed High-Angle Broadcast Camera & cached Environment IBL
    const scene = new THREE.Scene();
    scene.background = _bgColor;
    scene.fog = _fog;
    scene.environment = envTarget.texture;
    const isInitialMatch = modeRef.current === 'match';
    const camera = new THREE.PerspectiveCamera(isInitialMatch ? 36 : 42, initW / initH, 1, 420);
    _camPos.set(0, isInitialMatch ? 36.5 : 46, isInitialMatch ? 38.5 : 60);
    _camLook.set(0, isInitialMatch ? 0.85 : 0.5, isInitialMatch ? 0 : -1.5);
    _camTarget.autoZoom = 0;
    camera.position.copy(_camPos);
    camera.lookAt(_camLook);

    // 3. Dynamic Lighting Rig (no shadow maps — pure fast shading!)
    const hemiLight = new THREE.HemisphereLight('#BAE6FD', '#1E5B34', 1.1);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight('#FFF7D6', 2.2);
    sunLight.position.set(62, 74, 44);
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight('#93C5FD', 0.4);
    rimLight.position.set(-55, 36, -45);
    scene.add(rimLight);

    // Lightweight corner floodlights (active in night/rain matches)
    const floodLights: THREE.PointLight[] = [];
    const floodCoords: Array<[number, number, number]> = [
      [-60, 32, -44],
      [60, 32, -44],
      [-60, 32, 44],
      [60, 32, 44],
    ];
    floodCoords.forEach(([fx, fy, fz]) => {
      const fl = new THREE.PointLight('#FFFBE6', 0, 165, 1.1);
      fl.position.set(fx, fy, fz);
      scene.add(fl);
      floodLights.push(fl);
    });

    const sharedShadowMat = getSharedShadowMaterial();
    let shadowOff = getShadowOffsets(weatherModeRef.current);

    const applyLightingMode = (w: WeatherMode) => {
      shadowOff = getShadowOffsets(w);
      sharedShadowMat.opacity = shadowOff.opacity;

      if (w === 'day') {
        _bgColor.set('#7CC2F4');
        _fog.color.set('#8AC9F7');
        _fog.near = 145;
        _fog.far = 330;
        hemiLight.color.set('#CFE9FF');
        hemiLight.groundColor.set('#2A6A3E');
        hemiLight.intensity = 1.12;
        sunLight.color.set('#FFF4D0');
        sunLight.intensity = 2.35;
        sunLight.position.set(66, 62, 46);
        rimLight.intensity = 0.35;
        floodLights.forEach((f) => { f.intensity = 0; });
        renderer.toneMappingExposure = 1.04;
      } else if (w === 'night') {
        _bgColor.set('#091224');
        _fog.color.set('#0B152A');
        _fog.near = 135;
        _fog.far = 300;
        hemiLight.color.set('#3B5998');
        hemiLight.groundColor.set('#0E2F1E');
        hemiLight.intensity = 0.6;
        sunLight.color.set('#DBEAFE');
        sunLight.intensity = 1.0;
        sunLight.position.set(0, 68, 22);
        rimLight.intensity = 0.45;
        floodLights.forEach((f) => { f.intensity = 240; });
        renderer.toneMappingExposure = 1.15;
      } else {
        _bgColor.set('#475569');
        _fog.color.set('#4E6075');
        _fog.near = 95;
        _fog.far = 250;
        hemiLight.color.set('#94A3B8');
        hemiLight.groundColor.set('#143B27');
        hemiLight.intensity = 0.88;
        sunLight.color.set('#DCE8F5');
        sunLight.intensity = 1.3;
        sunLight.position.set(-40, 58, 35);
        rimLight.intensity = 0.55;
        floodLights.forEach((f) => { f.intensity = 95; });
        renderer.toneMappingExposure = 1.0;
      }
      stadium.setWeatherAppearance(w);
    };

    // 4. Build Stadium with automatic home/away kit contrast resolution
    const initKits = resolveMatchKitColors(homeClubRef.current, awayClubRef.current);
    const stadium = buildStadium(
      initKits.home.primary,
      initKits.home.secondary,
      initKits.away.primary,
      initKits.away.secondary,
      homeClubRef.current.shortName,
      maxAniso,
      weatherModeRef.current
    );
    scene.add(stadium.group);
    applyLightingMode(weatherModeRef.current);

    const handleBannersUpdated = () => {
      stadium.refreshBannerConfig(loadStadiumBannerConfig());
    };
    window.addEventListener(STADIUM_BANNERS_UPDATED_EVENT, handleBannersUpdated);

    let lastWeatherApplied = weatherModeRef.current;
    let lastClubColorKey = `${homeClubRef.current.id}_${awayClubRef.current.id}_${initKits.away.isAwayKit ? 'alt' : 'pri'}`;

    // 5. Soccer Ball + Soft Oval Ground Shadow Disc (no shadowMap!)
    const ballTex = createBallTexture(maxAniso);
    const ballGeo = new THREE.SphereGeometry(BALL_RADIUS, 14, 10);
    const ballMat = new THREE.MeshStandardMaterial({
      map: ballTex,
      roughness: 0.35,
      metalness: 0.04,
    });
    const ballMesh = new THREE.Mesh(ballGeo, ballMat);
    ballMesh.position.set(0, BALL_RADIUS, 0);
    scene.add(ballMesh);

    const ballShadowGeo = new THREE.PlaneGeometry(BALL_RADIUS * 3.1, BALL_RADIUS * 2.5);
    ballShadowGeo.rotateX(-Math.PI / 2);
    const ballShadowMesh = new THREE.Mesh(ballShadowGeo, sharedShadowMat);
    ballShadowMesh.position.set(0, 0.03, 0);
    scene.add(ballShadowMesh);

    // Pre-allocated 8-sphere speed trail pool for powerful shots & crosses (zero per-frame alloc!)
    const TRAIL_COUNT = 8;
    const trailGeo = new THREE.SphereGeometry(BALL_RADIUS * 0.72, 8, 6);
    const trailMeshes: THREE.Mesh[] = [];
    const trailMats: THREE.MeshBasicMaterial[] = [];
    const trailPosX = new Float32Array(TRAIL_COUNT);
    const trailPosY = new Float32Array(TRAIL_COUNT);
    const trailPosZ = new Float32Array(TRAIL_COUNT);
    const trailAlpha = new Float32Array(TRAIL_COUNT);
    for (let i = 0; i < TRAIL_COUNT; i++) {
      const tm = new THREE.MeshBasicMaterial({
        color: '#FEF08A',
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const m = new THREE.Mesh(trailGeo, tm);
      m.visible = false;
      scene.add(m);
      trailMeshes.push(m);
      trailMats.push(tm);
    }
    let trailHead = 0;

    // Dashed active pass trajectory line on ground
    const passLineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0.08, 0),
      new THREE.Vector3(1, 0.08, 0),
    ]);
    const passLineMat = new THREE.LineDashedMaterial({
      color: '#FDE047',
      dashSize: 1.4,
      gapSize: 1.0,
      transparent: true,
      opacity: 0.72,
    });
    const passLine = new THREE.Line(passLineGeo, passLineMat);
    passLine.visible = false;
    scene.add(passLine);

    // Ground drag-target reticle ring when dragging a player
    const dragCrossGeo = new THREE.RingGeometry(1.9, 2.4, 24);
    dragCrossGeo.rotateX(-Math.PI / 2);
    const dragCrossMat = new THREE.MeshBasicMaterial({
      color: '#10B981',
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const dragCrossRing = new THREE.Mesh(dragCrossGeo, dragCrossMat);
    dragCrossRing.position.y = 0.06;
    dragCrossRing.visible = false;
    scene.add(dragCrossRing);

    // 6. Pool of 22 Athletic 3D Player Rigs
    const rigs: PlayerRig[] = [];
    const rigLastPos: Array<{ x: number; z: number; initialized: boolean }> = [];
    for (let i = 0; i < 22; i++) {
      const isHome = i < 11;
      const resolvedKit = isHome ? initKits.home : initKits.away;
      const rig = createPlayerRig(
        i,
        `slot_${i}`,
        (i % 11) + 1,
        resolvedKit.primary,
        resolvedKit.secondary,
        i % 11 === 0,
        isHome
      );
      rig.root.visible = false;
      scene.add(rig.root);
      rigs.push(rig);
      rigLastPos.push({ x: 0, z: 0, initialized: false });
    }

    // Direct DOM label nodes pool with dirty-checking (no React re-render or style thrashing per frame!)
    const labelNodes: Array<{
      wrap: HTMLDivElement;
      tag: HTMLDivElement;
      cursor: HTMLDivElement;
      barTrack: HTMLDivElement;
      barFill: HTMLDivElement;
      lastText: string;
      lastBorder: string;
      lastWidth: string;
      lastBg: string;
      lastCursor: string;
      lastMatchStyle: string;
    }> = [];
    const labelsRoot = labelsContainerRef.current;
    if (labelsRoot) {
      labelsRoot.innerHTML = '';
      for (let i = 0; i < 22; i++) {
        const wrap = document.createElement('div');
        wrap.style.position = 'absolute';
        wrap.style.left = '0';
        wrap.style.top = '0';
        wrap.style.pointerEvents = 'none';
        wrap.style.willChange = 'transform';
        wrap.style.transform = 'translate3d(-9999px, -9999px, 0)';
        wrap.style.display = 'flex';
        wrap.style.flexDirection = 'column';
        wrap.style.alignItems = 'center';
        wrap.style.gap = '2px';

        const tag = document.createElement('div');
        tag.style.fontSize = '11px';
        tag.style.fontWeight = '600';
        tag.style.lineHeight = '1.05';
        tag.style.padding = '0 2px';
        tag.style.color = '#FFFFFF';
        tag.style.whiteSpace = 'nowrap';
        tag.style.fontFamily = '"Plus Jakarta Sans", "Segoe UI", sans-serif';

        const cursor = document.createElement('div');
        cursor.style.width = '0';
        cursor.style.height = '0';
        cursor.style.borderLeft = '4.5px solid transparent';
        cursor.style.borderRight = '4.5px solid transparent';
        cursor.style.borderTop = '6px solid #FACC15';
        cursor.style.display = 'none';
        cursor.style.filter = 'drop-shadow(0 1px 2px rgba(0,0,0,0.85))';

        const barTrack = document.createElement('div');
        barTrack.style.width = '22px';
        barTrack.style.height = '2.5px';
        barTrack.style.background = 'rgba(11, 17, 26, 0.78)';
        barTrack.style.borderRadius = '2px';
        barTrack.style.overflow = 'hidden';

        const barFill = document.createElement('div');
        barFill.style.height = '100%';
        barFill.style.width = '100%';
        barFill.style.background = '#10B981';

        barTrack.appendChild(barFill);
        wrap.appendChild(tag);
        wrap.appendChild(cursor);
        wrap.appendChild(barTrack);
        labelsRoot.appendChild(wrap);
        labelNodes.push({
          wrap,
          tag,
          cursor,
          barTrack,
          barFill,
          lastText: '',
          lastBorder: '',
          lastWidth: '',
          lastBg: '',
          lastCursor: 'none',
          lastMatchStyle: '',
        });
      }
    }

    // Reaction bubble DOM pool (max 3 simultaneous bubbles)
    const bubbleNodes: Array<{
      wrap: HTMLDivElement;
      text: HTMLDivElement;
      lastKey: string;
    }> = [];
    const bubblesRoot = bubblesContainerRef.current;
    if (bubblesRoot) {
      bubblesRoot.innerHTML = '';
      for (let i = 0; i < 3; i++) {
        const wrap = document.createElement('div');
        wrap.style.position = 'absolute';
        wrap.style.left = '0';
        wrap.style.top = '0';
        wrap.style.pointerEvents = 'none';
        wrap.style.willChange = 'transform';
        wrap.style.transform = 'translate3d(-9999px, -9999px, 0)';
        wrap.style.zIndex = '20';

        const text = document.createElement('div');
        text.style.fontSize = '11px';
        text.style.fontWeight = '800';
        text.style.padding = '3px 8px';
        text.style.borderRadius = '10px';
        text.style.border = '2px solid #38BDF8';
        text.style.whiteSpace = 'nowrap';
        text.style.boxShadow = '0 4px 10px rgba(0,0,0,0.4)';

        wrap.appendChild(text);
        bubblesRoot.appendChild(wrap);
        bubbleNodes.push({ wrap, text, lastKey: '' });
      }
    }

    // 7. Raycaster Drag-and-Drop (Mouse + Touch Pointer Events!)
    const raycaster = new THREE.Raycaster();
    const draggableHitboxes: THREE.Mesh[] = [];
    const hitboxToIdx = new Map<THREE.Object3D, number>();
    let activeDrag: {
      rigIdx: number;
      playerId: string;
      startX: number;
      startY: number;
      moved: boolean;
      worldX: number;
      worldZ: number;
    } | null = null;
    let currentPlayersSnapshot: Pitch3DPlayerEntry[] = [];

    const setNdc = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _ndc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      _ndc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (modeRef.current !== 'tactics') return;
      setNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(_ndc, camera);

      const allowedSide = userSideRef.current;
      draggableHitboxes.length = 0;
      hitboxToIdx.clear();

      for (let idx = 0; idx < currentPlayersSnapshot.length && idx < rigs.length; idx++) {
        const p = currentPlayersSnapshot[idx];
        if (p.sentOff || !rigs[idx].root.visible || p.team !== allowedSide) continue;
        draggableHitboxes.push(rigs[idx].hitbox);
        hitboxToIdx.set(rigs[idx].hitbox, idx);
      }

      let chosenIdx = -1;
      const hits = raycaster.intersectObjects(draggableHitboxes, false);
      if (hits.length > 0) {
        chosenIdx = hitboxToIdx.get(hits[0].object) ?? -1;
      } else if (raycaster.ray.intersectPlane(_groundPlane, _rayHit)) {
        let bestDist = 4.6;
        for (let idx = 0; idx < currentPlayersSnapshot.length && idx < rigs.length; idx++) {
          const p = currentPlayersSnapshot[idx];
          if (p.sentOff || !rigs[idx].root.visible || p.team !== allowedSide) continue;
          const d = Math.hypot(rigs[idx].root.position.x - _rayHit.x, rigs[idx].root.position.z - _rayHit.z);
          if (d < bestDist) {
            bestDist = d;
            chosenIdx = idx;
          }
        }
      }

      if (chosenIdx >= 0) {
        const entry = currentPlayersSnapshot[chosenIdx];
        if (!entry) return;
        try {
          renderer.domElement.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        activeDrag = {
          rigIdx: chosenIdx,
          playerId: entry.playerId,
          startX: e.clientX,
          startY: e.clientY,
          moved: false,
          worldX: rigs[chosenIdx].root.position.x,
          worldZ: rigs[chosenIdx].root.position.z,
        };
        renderer.domElement.style.cursor = 'grabbing';
        dragCrossRing.position.set(activeDrag.worldX, 0.06, activeDrag.worldZ);
        dragCrossRing.visible = true;
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (modeRef.current !== 'tactics' || !activeDrag) return;
      if (Math.hypot(e.clientX - activeDrag.startX, e.clientY - activeDrag.startY) >= 6) {
        activeDrag.moved = true;
      }
      if (!activeDrag.moved) return;

      setNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(_ndc, camera);
      if (raycaster.ray.intersectPlane(_groundPlane, _rayHit)) {
        const wx = THREE.MathUtils.clamp(_rayHit.x, -49.5, 49.5);
        const wz = THREE.MathUtils.clamp(_rayHit.z, -31.5, 31.5);
        activeDrag.worldX = wx;
        activeDrag.worldZ = wz;
        rigs[activeDrag.rigIdx].root.position.set(wx, 0, wz);
        dragCrossRing.position.set(wx, 0.06, wz);

        if (onDragLiveRef.current) {
          const norm = worldToNorm(wx, wz);
          const ownX = userSideRef.current === 'home' ? norm.nx : 1 - norm.nx;
          const ownY = userSideRef.current === 'home' ? norm.ny : 1 - norm.ny;
          onDragLiveRef.current(activeDrag.playerId, Number(ownX.toFixed(3)), Number(ownY.toFixed(3)));
        }
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (!activeDrag) return;
      try {
        renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      const drag = activeDrag;
      activeDrag = null;
      dragCrossRing.visible = false;
      renderer.domElement.style.cursor = modeRef.current === 'tactics' ? 'grab' : 'default';

      if (modeRef.current !== 'tactics') return;
      if (drag.moved) {
        const norm = worldToNorm(drag.worldX, drag.worldZ);
        const ownX = userSideRef.current === 'home' ? norm.nx : 1 - norm.nx;
        const ownY = userSideRef.current === 'home' ? norm.ny : 1 - norm.ny;
        onUpdatePosRef.current?.(
          drag.playerId,
          Number(THREE.MathUtils.clamp(ownX, 0.04, 0.94).toFixed(3)),
          Number(THREE.MathUtils.clamp(ownY, 0.06, 0.94).toFixed(3))
        );
      } else {
        onTapRef.current?.(drag.playerId);
      }
    };

    const enableTacticsPointer = modeRef.current === 'tactics';
    renderer.domElement.style.cursor = enableTacticsPointer ? 'grab' : 'default';
    if (enableTacticsPointer) {
      renderer.domElement.addEventListener('pointerdown', handlePointerDown);
      renderer.domElement.addEventListener('pointermove', handlePointerMove);
      renderer.domElement.addEventListener('pointerup', handlePointerUp);
      renderer.domElement.addEventListener('pointercancel', handlePointerUp);
    }

    // 8. ResizeObserver + window resize keeps WebGL crisp across active-match layout transitions & fullscreen
    let cachedViewW = initW;
    let cachedViewH = initH;
    const handleResize = () => {
      const w = Math.max(200, Math.round(container.clientWidth || container.getBoundingClientRect().width));
      const h = Math.max(160, Math.round(container.clientHeight || container.getBoundingClientRect().height));
      cachedViewW = w;
      cachedViewH = h;
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      const pr = renderer.getPixelRatio();
      const targetBufW = Math.round(w * pr);
      const targetBufH = Math.round(h * pr);
      if (
        Math.abs(camera.aspect - w / h) > 0.001 ||
        renderer.domElement.width !== targetBufW ||
        renderer.domElement.height !== targetBufH
      ) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      }
    };
    let resizeRafId = 0;
    const scheduleResize = () => {
      if (resizeRafId) cancelAnimationFrame(resizeRafId);
      resizeRafId = requestAnimationFrame(handleResize);
    };
    const resizeObs = new ResizeObserver(scheduleResize);
    resizeObs.observe(container);
    window.addEventListener('resize', scheduleResize);
    const initResizeRaf = requestAnimationFrame(handleResize);

    // 9. Smooth 60 FPS Animation Loop — pauses automatically when browser tab is hidden!
    let disposed = false;
    let contextLost = false;
    let tabHidden = document.hidden;
    let rafId = 0;
    let lastDrawTime = performance.now();
    let elapsed = 0;
    let ballInitialized = false;
    let lastBallWorldX = 0;
    let lastBallWorldY = BALL_RADIUS;
    let lastBallWorldZ = 0;

    const handleVisibility = () => {
      tabHidden = document.hidden;
      if (!tabHidden) {
        lastDrawTime = performance.now();
      }
    };
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      resetSharedWebGLOnContextLoss();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost, false);

    const tick = (now: number) => {
      if (disposed || contextLost) return;
      rafId = requestAnimationFrame(tick);

      if (tabHidden) return;
      const elapsedSinceDraw = now - lastDrawTime;

      // Safe deltaTime clamped strictly to <= 0.033s for smooth 60 FPS frame-independent interpolation
      const dt = Math.min(0.033, Math.max(0.001, elapsedSinceDraw / 1000));
      lastDrawTime = now;
      elapsed += dt;

      // Silent live frame-time monitoring: if rendering stalls, step down one quality tier automatically
      const renderStartMs = now;

      // Sync weather lighting dynamically if fixture changes
      if (weatherModeRef.current !== lastWeatherApplied) {
        lastWeatherApplied = weatherModeRef.current;
        applyLightingMode(lastWeatherApplied);
      }

      // Sync club colors & contrast kits dynamically if fixture changes
      const activeKits = resolveMatchKitColors(homeClubRef.current, awayClubRef.current);
      const clubKey = `${homeClubRef.current.id}_${awayClubRef.current.id}_${activeKits.away.isAwayKit ? 'alt' : 'pri'}`;
      if (clubKey !== lastClubColorKey) {
        lastClubColorKey = clubKey;
        stadium.updateClubColors(
          activeKits.home.primary,
          activeKits.home.secondary,
          activeKits.away.primary,
          activeKits.away.secondary,
          homeClubRef.current.shortName
        );
      }

      const isMatch = modeRef.current === 'match' && Boolean(liveStateRef?.current);
      const live = isMatch ? liveStateRef!.current : null;
      const players = live ? live.players : tacticsPlayersRef.current;
      currentPlayersSnapshot = players;

      // Update soccer ball world coords & rolling spin
      let ballWorldX = 0;
      let ballWorldZ = 0;

      if (live) {
        const targetBallX = normToWorldX(live.ballX);
        const targetBallZ = normToWorldZ(live.ballY);
        const targetBallY = BALL_RADIUS + live.ballHeight * 11.2;
        const jumpDist = Math.hypot(targetBallX - lastBallWorldX, targetBallZ - lastBallWorldZ);
        if (!ballInitialized || jumpDist > 14) {
          ballWorldX = targetBallX;
          ballWorldZ = targetBallZ;
          lastBallWorldY = targetBallY;
          ballInitialized = true;
        } else {
          const bLerp = 1 - Math.exp(-22 * dt);
          ballWorldX = lastBallWorldX + (targetBallX - lastBallWorldX) * bLerp;
          ballWorldZ = lastBallWorldZ + (targetBallZ - lastBallWorldZ) * bLerp;
          lastBallWorldY = lastBallWorldY + (targetBallY - lastBallWorldY) * bLerp;
        }
        const ballWorldY = lastBallWorldY;

        ballMesh.position.set(ballWorldX, ballWorldY, ballWorldZ);
        // Scale ball up subtly when airborne (cross/shot) and visibly separate its ground shadow
        const loftScale = 1 + Math.min(0.65, live.ballHeight * 0.9);
        ballMesh.scale.setScalar(loftScale);
        ballShadowMesh.position.set(
          ballWorldX + shadowOff.x * (0.45 + live.ballHeight * 2.8),
          0.03,
          ballWorldZ + shadowOff.z * (0.45 + live.ballHeight * 2.8)
        );
        const sScale = Math.max(0.42, 1 - live.ballHeight * 0.48);
        ballShadowMesh.scale.setScalar(sScale);

        const dx = ballWorldX - lastBallWorldX;
        const dz = ballWorldZ - lastBallWorldZ;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.002) {
          _rollAxis.set(dz, 0, -dx).normalize();
          _tmpQuat.setFromAxisAngle(_rollAxis, dist / BALL_RADIUS);
          ballMesh.quaternion.premultiply(_tmpQuat);
        }

        // Update pre-allocated speed trail ring buffer for BOTH crisp passes & powerful shots
        const maxTrail = qualityTier === 0 ? 3 : TRAIL_COUNT;
        const activePassOrShot = live.shotTrailActive || (live.showPassLine && dist > 0.16);
        if (activePassOrShot && dist > 0.16) {
          trailPosX[trailHead] = lastBallWorldX;
          trailPosY[trailHead] = ballWorldY;
          trailPosZ[trailHead] = lastBallWorldZ;
          trailAlpha[trailHead] = live.shotTrailActive ? 0.56 : 0.34;
          trailMats[trailHead].color.set(live.shotTrailActive ? '#FEF08A' : '#E0F2FE');
          trailHead = (trailHead + 1) % maxTrail;
        }
        for (let ti = 0; ti < TRAIL_COUNT; ti++) {
          const tm = trailMeshes[ti];
          if (ti >= maxTrail || trailAlpha[ti] <= 0.02) {
            if (tm.visible) tm.visible = false;
            continue;
          }
          trailAlpha[ti] = Math.max(0, trailAlpha[ti] - dt * 2.4);
          tm.visible = trailAlpha[ti] > 0.02;
          tm.position.set(trailPosX[ti], trailPosY[ti], trailPosZ[ti]);
          const sc = 0.42 + trailAlpha[ti] * 1.0;
          tm.scale.setScalar(sc);
          trailMats[ti].opacity = trailAlpha[ti];
        }

        lastBallWorldX = ballWorldX;
        lastBallWorldZ = ballWorldZ;

        if (live.showPassLine) {
          const endX = normToWorldX(live.ballTargetX);
          const endZ = normToWorldZ(live.ballTargetY);
          const posAttr = passLineGeo.attributes.position as THREE.BufferAttribute;
          posAttr.setXYZ(0, ballWorldX, 0.09, ballWorldZ);
          posAttr.setXYZ(1, endX, 0.09, endZ);
          posAttr.needsUpdate = true;
          passLine.computeLineDistances();
          passLineMat.color.set(live.possession === 'home' ? '#FDE047' : '#38BDF8');
          passLine.visible = true;
        } else {
          passLine.visible = false;
        }

        if (weatherModeRef.current === 'rain' && qualityTier > 0 && live.pendingSplashes.length > 0) {
          let splashGuard = 0;
          while (live.pendingSplashes.length > 0 && splashGuard < 8) {
            splashGuard += 1;
            const sp = live.pendingSplashes.shift();
            if (sp) {
              stadium.spawnSplash(normToWorldX(sp.x), normToWorldZ(sp.y));
            }
          }
          if (live.pendingSplashes.length > 0) live.pendingSplashes.length = 0;
        } else if (live.pendingSplashes.length > 0) {
          live.pendingSplashes.length = 0;
        }
      } else {
        ballMesh.position.set(0, BALL_RADIUS, 0);
        ballMesh.scale.setScalar(1);
        ballShadowMesh.position.set(shadowOff.x * 0.35, 0.03, shadowOff.z * 0.35);
        ballShadowMesh.scale.setScalar(1);
        passLine.visible = false;
        for (let ti = 0; ti < TRAIL_COUNT; ti++) {
          if (trailMeshes[ti].visible) trailMeshes[ti].visible = false;
        }
      }

      // Brief stadium floodlight & screen flash surge on goals
      const flashPulse = live?.goalFlashPulse ?? 0;
      const baseFlood = lastWeatherApplied === 'night' ? 240 : lastWeatherApplied === 'rain' ? 95 : 0;
      const flashBoost = flashPulse * 260;
      for (let fi = 0; fi < floodLights.length; fi++) {
        floodLights[fi].intensity = baseFlood + flashBoost;
      }
      if (flashOverlayRef.current) {
        const flashAlpha = flashPulse > 0.55 ? ((flashPulse - 0.55) / 0.45) * 0.32 : 0;
        flashOverlayRef.current.style.opacity = flashAlpha > 0.005 ? flashAlpha.toFixed(3) : '0';
      }

      // Update stadium silently using adaptive qualityTier
      const crowdExcitement = live?.crowdExcitement ?? 0;
      const lightPulse = Math.max(flashPulse, crowdExcitement * 0.48);
      stadium.updateFans(
        elapsed,
        Boolean(live?.celebrating),
        live?.scoringSide ?? null,
        qualityTier,
        crowdExcitement
      );
      stadium.updateGoalLights(lightPulse, weatherModeRef.current, elapsed, Boolean(live?.celebrating));
      stadium.updateNets(elapsed, live?.netRippleLeft ?? 0, live?.netRippleRight ?? 0);
      stadium.updateRain(dt, weatherModeRef.current === 'rain', qualityTier);
      stadium.updateCornerBanners(dt);
      stadium.updateConfetti(
        dt,
        Boolean(live?.celebrating),
        live?.scoringSide ?? null,
        activeKits.home.primary,
        activeKits.home.secondary,
        activeKits.away.primary,
        activeKits.away.secondary
      );
      if (isMatch) stadium.updateLedScroll(dt);
      if (qualityTier > 0) stadium.updateSplashes(dt);

      // Use cached dimensions (updated via rAF-debounced ResizeObserver) to avoid per-frame layout thrash
      const viewW = cachedViewW;
      const viewH = cachedViewH;

      // Identify active counterpart player (pass receiver OR nearest pressing/challenging defender)
      let counterpartIdx = -1;
      if (live && live.isRunning) {
        if (live.showPassLine) {
          let bestDist = 99;
          for (let k = 0; k < players.length && k < 22; k++) {
            const cand = players[k];
            if (!cand || cand.sentOff || k === live.carrierIdx || cand.team !== live.possession) continue;
            const d = Math.hypot(cand.x - live.ballTargetX, cand.y - live.ballTargetY);
            if (d < bestDist) {
              bestDist = d;
              counterpartIdx = k;
            }
          }
        } else {
          let bestDist = 0.28;
          for (let k = 0; k < players.length && k < 22; k++) {
            const cand = players[k];
            if (!cand || cand.sentOff || cand.team === live.possession) continue;
            const d = Math.hypot(cand.x - live.ballX, cand.y - live.ballY);
            if (d < bestDist) {
              bestDist = d;
              counterpartIdx = k;
            }
          }
        }
      }

      // Update 22 athletic players + lightweight HUD tags
      for (let i = 0; i < 22; i++) {
        const rig = rigs[i];
        const lNode = labelNodes[i];
        const entry = players[i];

        if (!entry || entry.sentOff) {
          rig.root.visible = false;
          if (lNode) lNode.wrap.style.transform = 'translate3d(-9999px, -9999px, 0)';
          continue;
        }

        rig.root.visible = true;
        const resolvedKit = entry.team === 'home' ? activeKits.home : activeKits.away;
        updatePlayerRigKit(
          rig,
          entry.playerId,
          entry.shirtNumber,
          resolvedKit.primary,
          resolvedKit.secondary,
          entry.isGK,
          entry.team === 'home'
        );

        const prev = rigLastPos[i];
        const isDraggedHere = activeDrag && activeDrag.rigIdx === i;
        let wx: number;
        let wz: number;
        if (isDraggedHere) {
          wx = activeDrag!.worldX;
          wz = activeDrag!.worldZ;
        } else {
          const targetWx = normToWorldX(entry.x);
          const targetWz = normToWorldZ(entry.y);
          if (!prev.initialized || Math.hypot(targetWx - prev.x, targetWz - prev.z) > 14) {
            wx = targetWx;
            wz = targetWz;
          } else {
            const pLerp = 1 - Math.exp(-14 * dt);
            wx = prev.x + (targetWx - prev.x) * pLerp;
            wz = prev.z + (targetWz - prev.z) * pLerp;
          }
          rig.root.position.set(wx, 0, wz);
        }

        let speed = 0;
        let facing: number | null = null;
        if (prev.initialized) {
          const mvX = wx - prev.x;
          const mvZ = wz - prev.z;
          const mvDist = Math.hypot(mvX, mvZ);
          speed = mvDist / dt;
          if (mvDist > 0.025) {
            facing = Math.atan2(mvX, mvZ);
          } else if (isMatch) {
            facing = Math.atan2(ballWorldX - wx, ballWorldZ - wz);
          } else {
            facing = entry.team === 'home' ? Math.PI / 2 : -Math.PI / 2;
          }
        }
        prev.x = wx;
        prev.z = wz;
        prev.initialized = true;

        const isCarrier = Boolean(live?.isRunning && live.carrierIdx === i);
        const isCounterpart = Boolean(live?.isRunning && counterpartIdx === i && !isCarrier);
        const isCelebrator = Boolean(
          live?.celebrating &&
            ((live.celebratorIdx === i) ||
              (live.scoringSide &&
                entry.team === live.scoringSide &&
                !entry.isGK &&
                entry.x * (live.scoringSide === 'home' ? 1 : -1) > 0.1))
        );
        const diveAmount =
          live && entry.isGK && live.gkDiveSide === entry.team ? live.gkDiveAmount : 0;
        const diveDir = live ? live.gkDiveDir : 1;
        const kickAmount = live && live.kickPlayerIdx === i ? live.kickAmount : 0;
        const headerAmount = live && live.headerPlayerIdx === i ? (live.headerAmount ?? 0) : 0;
        const tackleAmount = live && live.tacklePlayerIdx === i ? (live.tackleAmount ?? 0) : 0;
        let turnRate = 0;
        if (facing !== null && Number.isFinite(facing)) {
          const rawDiff = facing - rig.root.rotation.y;
          turnRate = THREE.MathUtils.clamp(Math.atan2(Math.sin(rawDiff), Math.cos(rawDiff)) / dt, -6, 6);
        }

        updatePlayerRigPose(
          rig,
          speed,
          dt,
          elapsed,
          isCelebrator,
          facing,
          shadowOff.x,
          shadowOff.z,
          diveAmount,
          diveDir,
          kickAmount,
          isCarrier,
          turnRate,
          headerAmount,
          tackleAmount
        );

        if (isDraggedHere) {
          rig.selectionRing.visible = true;
          rig.directionArrow.visible = false;
          rig.selectionMat.color.set('#10B981');
          rig.selectionMat.opacity = 0.92;
          rig.selectionRing.scale.setScalar(1.06);
        } else if (entry.isSelected) {
          rig.selectionRing.visible = true;
          rig.directionArrow.visible = false;
          rig.selectionMat.color.set('#F59E0B');
          rig.selectionMat.opacity = 0.92;
          rig.selectionRing.scale.setScalar(1.04);
        } else if (entry.isCustom && !isMatch) {
          rig.selectionRing.visible = true;
          rig.directionArrow.visible = false;
          rig.selectionMat.color.set('#34D399');
          rig.selectionMat.opacity = 0.88;
          rig.selectionRing.scale.setScalar(1.0);
        } else if (isCarrier) {
          const pulse = 0.5 + 0.5 * Math.sin(elapsed * 7.5);
          rig.selectionRing.visible = true;
          rig.directionArrow.visible = true;
          rig.selectionMat.color.set('#FACC15');
          rig.selectionMat.opacity = 0.78 + pulse * 0.22;
          const sc = 0.97 + pulse * 0.12;
          rig.selectionRing.scale.setScalar(sc);
          rig.directionArrow.scale.setScalar(sc);
        } else if (isCounterpart) {
          rig.selectionRing.visible = true;
          rig.directionArrow.visible = true;
          rig.selectionMat.color.set('#22C55E');
          rig.selectionMat.opacity = 0.88;
          rig.selectionRing.scale.setScalar(1.0);
          rig.directionArrow.scale.setScalar(1.0);
        } else {
          rig.selectionRing.visible = false;
          rig.directionArrow.visible = false;
        }

        rig.yellowCardPip.visible = entry.yellowCards > 0;

        if (lNode) {
          _tmpVec.set(wx, isMatch ? 4.2 : 4.1, wz).project(camera);
          if (
            _tmpVec.z > 1 ||
            _tmpVec.z < -1 ||
            _tmpVec.x < -1.14 ||
            _tmpVec.x > 1.14 ||
            _tmpVec.y < -1.14 ||
            _tmpVec.y > 1.14
          ) {
            lNode.wrap.style.transform = 'translate3d(-9999px, -9999px, 0)';
          } else {
            const sx = (_tmpVec.x * 0.5 + 0.5) * viewW;
            const sy = (-_tmpVec.y * 0.5 + 0.5) * viewH;
            lNode.wrap.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;

            const matchStyleKey = isMatch ? 'match_broadcast' : 'tactics';
            if (lNode.lastMatchStyle !== matchStyleKey) {
              lNode.lastMatchStyle = matchStyleKey;
              if (isMatch) {
                lNode.tag.style.background = 'transparent';
                lNode.tag.style.padding = '0 2px';
                lNode.tag.style.borderRadius = '0';
                lNode.tag.style.fontSize = '11px';
                lNode.tag.style.fontWeight = '600';
                lNode.tag.style.letterSpacing = '0.015em';
                lNode.tag.style.color = '#FFFFFF';
                lNode.tag.style.fontFamily = '"Plus Jakarta Sans", "Segoe UI", sans-serif';
                lNode.tag.style.textShadow =
                  '0 1px 2px rgba(0,0,0,0.98), 0 0 5px rgba(0,0,0,0.9), 0 2px 6px rgba(0,0,0,0.75)';
                lNode.barTrack.style.display = 'none';
              } else {
                lNode.tag.style.background = 'rgba(11, 17, 26, 0.72)';
                lNode.tag.style.padding = '2px 4px';
                lNode.tag.style.borderRadius = '999px';
                lNode.tag.style.fontSize = '9px';
                lNode.tag.style.fontWeight = '700';
                lNode.tag.style.letterSpacing = '0';
                lNode.tag.style.color = '#F8FAFC';
                lNode.tag.style.fontFamily = '"JetBrains Mono", "Inter", sans-serif';
                lNode.tag.style.textShadow = 'none';
                lNode.barTrack.style.display = 'block';
              }
            }

            const surname = formatPlayerSurname(entry.name);
            const nextText = isMatch ? surname : `${entry.shirtNumber} ${surname}`;
            if (lNode.lastText !== nextText) {
              lNode.lastText = nextText;
              lNode.tag.textContent = nextText;
            }

            const nextCursor = isMatch ? (isCarrier ? 'gold' : isCounterpart ? 'green' : 'none') : 'none';
            if (lNode.lastCursor !== nextCursor) {
              lNode.lastCursor = nextCursor;
              if (nextCursor === 'none') {
                lNode.cursor.style.display = 'none';
              } else {
                lNode.cursor.style.display = 'block';
                lNode.cursor.style.borderTopColor = nextCursor === 'gold' ? '#FACC15' : '#22C55E';
              }
            }

            const nextBorder = isMatch
              ? 'none'
              : entry.isSelected
                ? '1px solid #F59E0B'
                : entry.isCustom
                  ? '1px solid #10B981'
                  : 'none';
            if (lNode.lastBorder !== nextBorder) {
              lNode.lastBorder = nextBorder;
              lNode.tag.style.border = nextBorder;
            }

            if (!isMatch) {
              const ratio = Math.round(Math.max(0, Math.min(100, entry.stamina)));
              const nextWidth = `${ratio}%`;
              if (lNode.lastWidth !== nextWidth) {
                lNode.lastWidth = nextWidth;
                lNode.barFill.style.width = nextWidth;
              }
              const nextBg = ratio > 65 ? '#10B981' : ratio > 35 ? '#F59E0B' : '#EF4444';
              if (lNode.lastBg !== nextBg) {
                lNode.lastBg = nextBg;
                lNode.barFill.style.background = nextBg;
              }
            }
          }
        }
      }

      // Update floating 1.2s Turkish reaction bubbles
      const bubbles = live?.bubbles ?? [];
      for (let b = 0; b < bubbleNodes.length; b++) {
        const bn = bubbleNodes[b];
        const data = bubbles[b];
        if (!data) {
          if (bn.lastKey !== '') {
            bn.lastKey = '';
            bn.wrap.style.transform = 'translate3d(-9999px, -9999px, 0)';
            bn.wrap.style.opacity = '0';
          }
          continue;
        }
        const actor = players.find((p) => p.playerId === data.playerId);
        if (!actor || actor.sentOff) {
          if (bn.lastKey !== '') {
            bn.lastKey = '';
            bn.wrap.style.transform = 'translate3d(-9999px, -9999px, 0)';
          }
          continue;
        }
        const wpX = normToWorldX(actor.x);
        const wpZ = normToWorldZ(actor.y);
        const remainRatio = Math.max(0, Math.min(1, (data.expiresAt - now) / data.duration));
        const floatLift = (1 - remainRatio) * 1.8;
        _tmpVec.set(wpX, 5.5 + floatLift, wpZ).project(camera);

        if (_tmpVec.z > 1 || _tmpVec.z < -1) {
          bn.wrap.style.transform = 'translate3d(-9999px, -9999px, 0)';
          continue;
        }

        const sx = (_tmpVec.x * 0.5 + 0.5) * viewW;
        const sy = (-_tmpVec.y * 0.5 + 0.5) * viewH;
        const bubbleKey = `${data.id}_${data.variant}`;
        if (bn.lastKey !== bubbleKey) {
          bn.lastKey = bubbleKey;
          const pal = BUBBLE_COLORS[data.variant];
          bn.text.textContent = data.text;
          bn.text.style.background = pal.bg;
          bn.text.style.borderColor = pal.border;
          bn.text.style.color = pal.fg;
        }
        bn.wrap.style.opacity = String(remainRatio < 0.25 ? remainRatio / 0.25 : 1);
        bn.wrap.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
      }

      // Single Standard Automatic TV Broadcast Camera:
      // ~1.65x zoom in midfield (clear dribbling + passing lanes), smoothly zooming to ~2.2x near penalty boxes, shots & goals.
      const aspect = viewW / Math.max(1, viewH);
      const wideAdjust = aspect < 1.35 ? Math.min(1.54, (1.35 / Math.max(0.52, aspect)) * 0.86) : 1.0;

      if (isMatch) {
        const absX = Math.abs(ballWorldX);
        const absZ = Math.abs(ballWorldZ);
        const boxProximity =
          THREE.MathUtils.smoothstep(absX, 24, 42) *
          (1 - 0.22 * THREE.MathUtils.smoothstep(absZ, 22, 34));
        const actionZoom = live
          ? Math.max(
              live.celebrating ? 1.0 : 0,
              live.shotTrailActive ? 0.96 : 0,
              live.gkDiveAmount > 0.04 ? 0.95 : 0,
              (live.headerAmount ?? 0) > 0.04 ? 0.78 : 0,
              (live.crowdExcitement ?? 0) * 0.85
            )
          : 0;
        const targetZoom = THREE.MathUtils.clamp(Math.max(boxProximity, actionZoom), 0, 1);
        const zoomRate = targetZoom > _camTarget.autoZoom ? 2.5 : 1.45;
        _camTarget.autoZoom += (targetZoom - _camTarget.autoZoom) * (1 - Math.exp(-zoomRate * dt));
        const z = _camTarget.autoZoom;

        const baseFov =
          aspect < 0.72 ? 47 : aspect < 1.05 ? 43 : aspect < 1.35 ? 39 : 36;
        const closeFov =
          aspect < 0.72 ? 44 : aspect < 1.05 ? 40 : aspect < 1.35 ? 36 : 33;
        const targetFov = THREE.MathUtils.lerp(baseFov, closeFov, z);
        if (Math.abs(camera.fov - targetFov) > 0.08) {
          camera.fov = targetFov;
          camera.updateProjectionMatrix();
        }

        const followAdjust = aspect < 1.35 ? Math.min(1.42, (1.35 / Math.max(0.56, aspect)) * 0.86) : 1.0;
        const maxLookX = THREE.MathUtils.lerp(28.5, 39.5, z);
        const lookXScale = THREE.MathUtils.lerp(0.62, 0.8, z);
        const lookX = THREE.MathUtils.clamp(ballWorldX * lookXScale, -maxLookX, maxLookX);
        const lookZ = THREE.MathUtils.clamp(
          ballWorldZ < 0 ? ballWorldZ * 0.65 : ballWorldZ * 0.94,
          -22.0,
          32.5
        );

        const baseY = THREE.MathUtils.lerp(36.5, 27.5, z);
        const baseDz = THREE.MathUtils.lerp(38.5, 29.0, z);

        _camTarget.trackX = lookX;
        _camTarget.trackZ = lookZ;
        _camTarget.lookX = lookX;
        _camTarget.lookY = THREE.MathUtils.lerp(0.85, 0.95, z);
        _camTarget.lookZ = lookZ;

        _camTarget.camX = THREE.MathUtils.clamp(lookX * 0.88, -35.0, 35.0);
        _camTarget.camY = THREE.MathUtils.clamp(baseY * followAdjust, 25, 52);
        _camTarget.camZ = THREE.MathUtils.clamp(lookZ + baseDz * followAdjust, 4, 82);
      } else {
        const targetFov = aspect < 0.85 ? 52 : aspect < 1.25 ? 46 : 42;
        if (Math.abs(camera.fov - targetFov) > 0.1) {
          camera.fov = targetFov;
          camera.updateProjectionMatrix();
        }
        _camTarget.autoZoom = 0;
        _camTarget.trackX = 0;
        _camTarget.trackZ = 0;
        _camTarget.camX = 0;
        _camTarget.camY = THREE.MathUtils.clamp(46 * wideAdjust, 46, 72);
        _camTarget.camZ = THREE.MathUtils.clamp(60 * wideAdjust, 56, 88);
        _camTarget.lookX = 0;
        _camTarget.lookY = 0.5;
        _camTarget.lookZ = -1.5;
      }

      const camPosAlpha = 1 - Math.exp(-(isMatch ? 3.8 : 2.2) * dt);
      const camLookAlpha = 1 - Math.exp(-(isMatch ? 4.5 : 2.6) * dt);
      _camPos.x += (_camTarget.camX - _camPos.x) * camPosAlpha;
      _camPos.y += (_camTarget.camY - _camPos.y) * camPosAlpha;
      _camPos.z += (_camTarget.camZ - _camPos.z) * camPosAlpha;
      _camLook.x += (_camTarget.lookX - _camLook.x) * camLookAlpha;
      _camLook.y += (_camTarget.lookY - _camLook.y) * camLookAlpha;
      _camLook.z += (_camTarget.lookZ - _camLook.z) * camLookAlpha;

      let sxOff = 0;
      let syOff = 0;
      if (live && live.shakeTimer > 0 && qualityTier > 0) {
        const mag = 1.3 * (live.shakeTimer / 0.36);
        sxOff = (Math.random() - 0.5) * mag;
        syOff = (Math.random() - 0.5) * mag;
      }

      camera.position.set(_camPos.x + sxOff, _camPos.y + syOff, _camPos.z);
      camera.lookAt(_camLook.x, _camLook.y, _camLook.z);

      renderer.render(scene, camera);

      if (isMatch && live && radarCanvasRef.current) {
        drawMiniRadar(
          radarCanvasRef.current,
          players,
          live.ballX,
          live.ballY,
          live.isRunning ? live.carrierIdx : -1,
          counterpartIdx,
          activeKits.home.primary,
          activeKits.away.primary
        );
      }

      // Silent automatic downgrade if sustained frame time exceeds budget on this device
      if (qualityTier > 0 && renderStartMs > 0 && elapsedSinceDraw > 48) {
        slowFrames += 1;
        if (slowFrames >= 20) {
          slowFrames = 0;
          qualityTier = (qualityTier - 1) as QualityTier;
          renderer.setPixelRatio(getTierPixelRatio(qualityTier));
          handleResize();
        }
      } else if (slowFrames > 0) {
        slowFrames = Math.max(0, slowFrames - 1);
      }
    };

    let slowFrames = 0;
    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (resizeRafId) cancelAnimationFrame(resizeRafId);
      cancelAnimationFrame(initResizeRaf);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('resize', scheduleResize);
      window.removeEventListener(STADIUM_BANNERS_UPDATED_EVENT, handleBannersUpdated);
      resizeObs.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('pointercancel', handlePointerUp);
      rigs.forEach((r) => r.dispose());
      stadium.dispose();
      ballTex.dispose();
      ballGeo.dispose();
      ballMat.dispose();
      ballShadowGeo.dispose();
      trailGeo.dispose();
      trailMats.forEach((m) => m.dispose());
      passLineGeo.dispose();
      passLineMat.dispose();
      dragCrossGeo.dispose();
      dragCrossMat.dispose();
      scene.clear();
      if (!contextLost && sharedRenderer === renderer) {
        renderer.renderLists.dispose();
        renderer.clear();
      }
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div ref={containerRef} className={`relative min-w-0 min-h-0 overflow-hidden bg-[#0B111A] select-none ${className}`}>
      <div ref={mountRef} className="w-full h-full" />
      <div
        ref={flashOverlayRef}
        className="absolute inset-0 pointer-events-none"
        style={{
          opacity: 0,
          background:
            'radial-gradient(circle at 50% 42%, rgba(254, 249, 195, 0.92) 0%, rgba(255, 255, 255, 0.55) 45%, rgba(255, 255, 255, 0.18) 100%)',
        }}
      />
      <div ref={labelsContainerRef} className="absolute inset-0 overflow-hidden pointer-events-none" />
      <div ref={bubblesContainerRef} className="absolute inset-0 overflow-hidden pointer-events-none" />

      {mode === 'match' && (
        <div className="absolute bottom-9 sm:bottom-10 right-3 z-10 pointer-events-none rounded-md overflow-hidden border border-white/15">
          <canvas
            ref={radarCanvasRef}
            width={336}
            height={220}
            className="block w-[126px] h-[82px] sm:w-[168px] sm:h-[110px]"
          />
        </div>
      )}

      {(cornerScoreboard || topRightAction) && (
        <div className="absolute top-3 right-3 z-20 flex flex-wrap items-center justify-end gap-1.5 pointer-events-none">
          {cornerScoreboard && (
            <div
              className="pointer-events-none rounded-lg overflow-hidden border border-[#334155] flex items-center text-[11px] font-bold shadow-lg"
              style={{ background: 'rgba(11, 17, 26, 0.92)' }}
            >
              <span className="px-2 py-1 font-mono-num text-emerald-400 border-r border-[#243247]">
                {cornerScoreboard.clockText}
              </span>
              <span className="flex items-center gap-1.5 px-2 py-1 text-white">
                <span
                  className="w-2 h-2 rounded-sm shrink-0"
                  style={{ backgroundColor: cornerScoreboard.homeColor }}
                />
                {cornerScoreboard.homeCode}
                {(cornerScoreboard.homeReds ?? 0) > 0 && (
                  <span className="w-1.5 h-2.5 rounded-[1px] bg-rose-500 inline-block" title="Kırmızı Kart" />
                )}
              </span>
              <span className="px-2 py-1 font-mono-num text-amber-300 bg-[#182232]">
                {cornerScoreboard.homeGoals} - {cornerScoreboard.awayGoals}
              </span>
              <span className="flex items-center gap-1.5 px-2 py-1 text-white">
                {(cornerScoreboard.awayReds ?? 0) > 0 && (
                  <span className="w-1.5 h-2.5 rounded-[1px] bg-rose-500 inline-block" title="Kırmızı Kart" />
                )}
                {cornerScoreboard.awayCode}
                <span
                  className="w-2 h-2 rounded-sm shrink-0"
                  style={{ backgroundColor: cornerScoreboard.awayColor }}
                />
              </span>
              {cornerScoreboard.weatherLabel && (
                <span className="px-2 py-1 text-[10px] font-medium text-slate-300 border-l border-[#243247] hidden sm:inline">
                  {cornerScoreboard.weatherLabel}
                </span>
              )}
            </div>
          )}
          {topRightAction && (
            <div className="pointer-events-auto flex items-center gap-1.5">
              {topRightAction}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
