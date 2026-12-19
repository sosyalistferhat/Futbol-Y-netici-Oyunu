import * as THREE from 'three';
import { WeatherMode } from '../types';
import {
  createCornerDigitalBannerTexture,
  createFanBannerTexture,
  createLedBoardTexture,
  createNetTexture,
  createPitchTexture,
  GOAL_DEPTH,
  GOAL_HEIGHT,
  GOAL_WIDTH,
  PITCH_LEN,
  PITCH_WID,
} from './textures';
import {
  getActiveBannerSlides,
  loadStadiumBannerConfig,
  StadiumBannerConfig,
} from '../utils/stadiumBanners';

export interface StadiumResources {
  group: THREE.Group;
  pitchMesh: THREE.Mesh;
  pitchMat: THREE.MeshStandardMaterial;
  ledMat: THREE.MeshStandardMaterial;
  lampPanels: THREE.MeshStandardMaterial[];
  netLeftGroup: THREE.Group;
  netRightGroup: THREE.Group;
  fanMesh: THREE.InstancedMesh;
  rainLines: THREE.LineSegments;
  splashRings: Array<{
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    age: number;
    maxAge: number;
    active: boolean;
  }>;
  setWeatherAppearance: (weather: WeatherMode) => void;
  updateFans: (
    time: number,
    isCelebrating: boolean,
    scoringSide: 'home' | 'away' | null,
    qualityTier: 0 | 1 | 2,
    crowdExcitement?: number
  ) => void;
  updateGoalLights: (pulse: number, weather: WeatherMode, time?: number, isCelebrating?: boolean) => void;
  updateNets: (time: number, leftRipple: number, rightRipple: number) => void;
  updateRain: (dt: number, active: boolean, qualityTier: 0 | 1 | 2) => void;
  spawnSplash: (worldX: number, worldZ: number) => void;
  updateSplashes: (dt: number) => void;
  updateClubColors: (homePrimary: string, homeSecondary: string, awayPrimary: string, awaySecondary: string, homeShortName: string) => void;
  updateLedScroll: (dt: number) => void;
  refreshBannerConfig: (cfg?: StadiumBannerConfig) => void;
  updateCornerBanners: (dt: number) => void;
  updateConfetti: (
    dt: number,
    isCelebrating: boolean,
    scoringSide: 'home' | 'away' | null,
    hp: string,
    hs: string,
    ap: string,
    as: string
  ) => void;
  dispose: () => void;
}

interface FanInstanceMeta {
  x: number;
  baseY: number;
  z: number;
  side: 'home' | 'away';
  phase: number;
  scaleY: number;
  isLower: boolean;
}

interface ScarfInstanceMeta {
  x: number;
  baseY: number;
  z: number;
  rotY: number;
  side: 'home' | 'away';
  phase: number;
}

interface FlagInstanceMeta {
  x: number;
  baseY: number;
  z: number;
  rotY: number;
  side: 'home' | 'away';
  phase: number;
}

export function buildStadium(
  homePrimary: string,
  homeSecondary: string,
  awayPrimary: string,
  awaySecondary: string,
  homeShortName: string,
  maxAnisotropy: number,
  initialWeather: WeatherMode
): StadiumResources {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // Track procedural pitch textures for each weather mode (lazy-cached)
  const pitchTexCache: Partial<Record<WeatherMode, THREE.CanvasTexture>> = {};
  const getPitchTex = (w: WeatherMode) => {
    if (!pitchTexCache[w]) {
      const t = createPitchTexture(w, maxAnisotropy);
      pitchTexCache[w] = t;
      disposables.push(t);
    }
    return pitchTexCache[w]!;
  };

  // --- 1. Outer Concrete/Track Apron (sits flush below turf at y = -0.08) ---
  const outerGroundGeo = new THREE.PlaneGeometry(240, 190);
  const outerGroundMat = new THREE.MeshStandardMaterial({
    color: '#1E293B',
    roughness: 0.92,
    metalness: 0.05,
  });
  const outerGround = new THREE.Mesh(outerGroundGeo, outerGroundMat);
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.09;
  group.add(outerGround);
  disposables.push(outerGroundGeo, outerGroundMat);

  // Clean uniform dark-emerald apron tucked seamlessly beneath the main turf
  const apronGeo = new THREE.PlaneGeometry(PITCH_LEN + 20, PITCH_WID + 18);
  const apronMat = new THREE.MeshStandardMaterial({
    color: initialWeather === 'rain' ? '#0B3620' : initialWeather === 'night' ? '#0F4428' : '#135733',
    roughness: 0.92,
    metalness: 0.0,
  });
  const apron = new THREE.Mesh(apronGeo, apronMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -0.04;
  group.add(apron);
  disposables.push(apronGeo, apronMat);

  // --- 2. Playing Pitch (single high-res CanvasTexture, UV matches touchline margin 1:1) ---
  const marginW = PITCH_LEN / (1 - 0.07);
  const marginH = PITCH_WID / (1 - 0.1);
  const pitchGeo = new THREE.PlaneGeometry(marginW, marginH);
  const pitchMat = new THREE.MeshStandardMaterial({
    map: getPitchTex(initialWeather),
    roughness: initialWeather === 'rain' ? 0.28 : 0.85,
    metalness: initialWeather === 'rain' ? 0.12 : 0.0,
    envMapIntensity: initialWeather === 'rain' ? 1.25 : 0.35,
  });
  const pitchMesh = new THREE.Mesh(pitchGeo, pitchMat);
  pitchMesh.rotation.x = -Math.PI / 2;
  pitchMesh.position.y = 0;
  group.add(pitchMesh);
  disposables.push(pitchGeo, pitchMat);

  // --- 3. Crisp Single-Strip Perimeter LED Advertising Boards (4 inward-facing planes) ---
  let ledTex = createLedBoardTexture(homePrimary, homeSecondary, homeShortName, maxAnisotropy);
  ledTex.repeat.set(3, 1);
  const ledMat = new THREE.MeshStandardMaterial({
    map: ledTex,
    emissive: new THREE.Color('#FFFFFF'),
    emissiveMap: ledTex,
    emissiveIntensity: initialWeather === 'night' ? 0.85 : initialWeather === 'rain' ? 0.58 : 0.45,
    roughness: 0.45,
    metalness: 0.08,
  });
  disposables.push(ledMat);

  const ledH = 1.45;
  const ledSideGeo = new THREE.PlaneGeometry(PITCH_LEN + 10, ledH);
  const ledEndGeo = new THREE.PlaneGeometry(PITCH_WID + 8, ledH);
  disposables.push(ledSideGeo, ledEndGeo);

  const northLed = new THREE.Mesh(ledSideGeo, ledMat);
  northLed.position.set(0, ledH / 2 - 0.02, -(PITCH_WID / 2 + 4.4));

  const southLed = new THREE.Mesh(ledSideGeo, ledMat);
  southLed.position.set(0, ledH / 2 - 0.02, PITCH_WID / 2 + 3.8);
  southLed.rotation.y = Math.PI;

  // Broadcast-camera-facing South LED sponsor strip + dark top cap right below bottom touchline
  const southBroadcastLed = new THREE.Mesh(ledSideGeo, ledMat);
  southBroadcastLed.position.set(0, ledH / 2 - 0.02, PITCH_WID / 2 + 4.18);
  const southLedCapGeo = new THREE.BoxGeometry(PITCH_LEN + 10, 0.14, 0.48);
  const southLedCapMat = new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.6, metalness: 0.4 });
  const southLedCap = new THREE.Mesh(southLedCapGeo, southLedCapMat);
  southLedCap.position.set(0, ledH - 0.02, PITCH_WID / 2 + 3.99);
  disposables.push(southLedCapGeo, southLedCapMat);

  const westLed = new THREE.Mesh(ledEndGeo, ledMat);
  westLed.position.set(-(PITCH_LEN / 2 + 5.2), ledH / 2 - 0.02, 0);
  westLed.rotation.y = Math.PI / 2;

  const eastLed = new THREE.Mesh(ledEndGeo, ledMat);
  eastLed.position.set(PITCH_LEN / 2 + 5.2, ledH / 2 - 0.02, 0);
  eastLed.rotation.y = -Math.PI / 2;

  group.add(northLed, southLed, southBroadcastLed, southLedCap, westLed, eastLed);

  // --- 4. Corner Flags (all 4 corners) ---
  const flagPoleGeo = new THREE.CylinderGeometry(0.06, 0.06, 1.85, 6);
  const flagPoleMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.45 });
  const flagClothGeo = new THREE.BoxGeometry(0.75, 0.48, 0.04);
  const flagClothMat = new THREE.MeshStandardMaterial({
    color: '#FACC15',
    roughness: 0.6,
    emissive: '#78350F',
    emissiveIntensity: 0.15,
  });
  disposables.push(flagPoleGeo, flagPoleMat, flagClothGeo, flagClothMat);

  const corners: Array<[number, number, number]> = [
    [-PITCH_LEN / 2, -PITCH_WID / 2, Math.PI * 0.25],
    [PITCH_LEN / 2, -PITCH_WID / 2, Math.PI * 0.75],
    [PITCH_LEN / 2, PITCH_WID / 2, -Math.PI * 0.75],
    [-PITCH_LEN / 2, PITCH_WID / 2, -Math.PI * 0.25],
  ];
  corners.forEach(([cx, cz, ang]) => {
    const cg = new THREE.Group();
    cg.position.set(cx, 0, cz);
    const pole = new THREE.Mesh(flagPoleGeo, flagPoleMat);
    pole.position.y = 1.85 / 2;
    const cloth = new THREE.Mesh(flagClothGeo, flagClothMat);
    cloth.position.set(Math.cos(ang) * 0.36, 1.56, Math.sin(ang) * 0.36);
    cloth.rotation.y = -ang;
    cg.add(pole, cloth);
    group.add(cg);
  });

  // --- 5. 3D Goals with Posts, Crossbars & Semi-Transparent Rippling Nets ---
  const postMat = new THREE.MeshStandardMaterial({
    color: '#F8FAFC',
    roughness: 0.25,
    metalness: 0.4,
  });
  const netTex = createNetTexture();
  const netMat = new THREE.MeshStandardMaterial({
    map: netTex,
    transparent: true,
    opacity: 0.78,
    alphaTest: 0.08,
    side: THREE.DoubleSide,
    roughness: 0.9,
    depthWrite: false,
  });
  const goalInteriorMat = new THREE.MeshBasicMaterial({
    color: '#06140D',
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  disposables.push(postMat, netTex, netMat, goalInteriorMat);

  const postGeo = new THREE.CylinderGeometry(0.17, 0.17, GOAL_HEIGHT, 8);
  const crossbarGeo = new THREE.CylinderGeometry(0.17, 0.17, GOAL_WIDTH + 0.34, 8);
  crossbarGeo.rotateX(Math.PI / 2);
  const backStanchionGeo = new THREE.CylinderGeometry(0.11, 0.11, GOAL_DEPTH, 6);
  backStanchionGeo.rotateZ(Math.PI / 2);
  const backVerticalGeo = new THREE.CylinderGeometry(0.09, 0.09, GOAL_HEIGHT, 6);
  const groundBackGeo = new THREE.CylinderGeometry(0.08, 0.08, GOAL_WIDTH, 6);
  groundBackGeo.rotateX(Math.PI / 2);
  const groundSideGeo = new THREE.CylinderGeometry(0.08, 0.08, GOAL_DEPTH, 6);
  groundSideGeo.rotateZ(Math.PI / 2);
  const braceLen = Math.hypot(GOAL_DEPTH, GOAL_HEIGHT);
  const rearBraceGeo = new THREE.CylinderGeometry(0.06, 0.06, braceLen, 6);
  const netBackGeo = new THREE.PlaneGeometry(GOAL_WIDTH, GOAL_HEIGHT, 12, 6);
  const netSideGeo = new THREE.PlaneGeometry(GOAL_DEPTH, GOAL_HEIGHT, 6, 4);
  const netTopGeo = new THREE.PlaneGeometry(GOAL_DEPTH, GOAL_WIDTH, 6, 8);
  const goalFloorGeo = new THREE.PlaneGeometry(GOAL_DEPTH, GOAL_WIDTH);
  goalFloorGeo.rotateX(-Math.PI / 2);
  disposables.push(
    postGeo,
    crossbarGeo,
    backStanchionGeo,
    backVerticalGeo,
    groundBackGeo,
    groundSideGeo,
    rearBraceGeo,
    netBackGeo,
    netSideGeo,
    netTopGeo,
    goalFloorGeo
  );

  const buildGoal = (isLeft: boolean) => {
    const dir = isLeft ? -1 : 1;
    const goalGroup = new THREE.Group();
    goalGroup.position.set(dir * (PITCH_LEN / 2), 0, 0);

    const p1 = new THREE.Mesh(postGeo, postMat);
    p1.position.set(0, GOAL_HEIGHT / 2, -GOAL_WIDTH / 2);

    const p2 = new THREE.Mesh(postGeo, postMat);
    p2.position.set(0, GOAL_HEIGHT / 2, GOAL_WIDTH / 2);

    const bar = new THREE.Mesh(crossbarGeo, postMat);
    bar.position.set(0, GOAL_HEIGHT, 0);

    const st1 = new THREE.Mesh(backStanchionGeo, postMat);
    st1.position.set(dir * (GOAL_DEPTH / 2), GOAL_HEIGHT, -GOAL_WIDTH / 2);
    const st2 = new THREE.Mesh(backStanchionGeo, postMat);
    st2.position.set(dir * (GOAL_DEPTH / 2), GOAL_HEIGHT, GOAL_WIDTH / 2);

    const bp1 = new THREE.Mesh(backVerticalGeo, postMat);
    bp1.position.set(dir * GOAL_DEPTH, GOAL_HEIGHT / 2, -GOAL_WIDTH / 2);
    const bp2 = new THREE.Mesh(backVerticalGeo, postMat);
    bp2.position.set(dir * GOAL_DEPTH, GOAL_HEIGHT / 2, GOAL_WIDTH / 2);

    const gBack = new THREE.Mesh(groundBackGeo, postMat);
    gBack.position.set(dir * GOAL_DEPTH, 0.08, 0);
    const gSide1 = new THREE.Mesh(groundSideGeo, postMat);
    gSide1.position.set(dir * (GOAL_DEPTH / 2), 0.08, -GOAL_WIDTH / 2);
    const gSide2 = new THREE.Mesh(groundSideGeo, postMat);
    gSide2.position.set(dir * (GOAL_DEPTH / 2), 0.08, GOAL_WIDTH / 2);

    const braceTilt = dir * Math.atan2(GOAL_DEPTH, GOAL_HEIGHT);
    const brace1 = new THREE.Mesh(rearBraceGeo, postMat);
    brace1.position.set(dir * (GOAL_DEPTH / 2), GOAL_HEIGHT / 2, -GOAL_WIDTH / 2);
    brace1.rotation.z = -braceTilt;
    const brace2 = new THREE.Mesh(rearBraceGeo, postMat);
    brace2.position.set(dir * (GOAL_DEPTH / 2), GOAL_HEIGHT / 2, GOAL_WIDTH / 2);
    brace2.rotation.z = -braceTilt;

    // Subtle shadowed floor inside goal box for crisp depth perception (zero shadowMap cost!)
    const floorShade = new THREE.Mesh(goalFloorGeo, goalInteriorMat);
    floorShade.position.set(dir * (GOAL_DEPTH / 2), 0.03, 0);

    const netGroup = new THREE.Group();
    const backNet = new THREE.Mesh(netBackGeo, netMat);
    backNet.position.set(dir * GOAL_DEPTH, GOAL_HEIGHT / 2, 0);
    backNet.rotation.y = Math.PI / 2;

    const leftSideNet = new THREE.Mesh(netSideGeo, netMat);
    leftSideNet.position.set(dir * (GOAL_DEPTH / 2), GOAL_HEIGHT / 2, -GOAL_WIDTH / 2);
    const rightSideNet = new THREE.Mesh(netSideGeo, netMat);
    rightSideNet.position.set(dir * (GOAL_DEPTH / 2), GOAL_HEIGHT / 2, GOAL_WIDTH / 2);

    const topNet = new THREE.Mesh(netTopGeo, netMat);
    topNet.position.set(dir * (GOAL_DEPTH / 2), GOAL_HEIGHT, 0);
    topNet.rotation.x = Math.PI / 2;
    topNet.rotation.z = Math.PI / 2;

    netGroup.add(backNet, leftSideNet, rightSideNet, topNet);
    goalGroup.add(p1, p2, bar, st1, st2, bp1, bp2, gBack, gSide1, gSide2, brace1, brace2, floorShade, netGroup);
    group.add(goalGroup);
    return netGroup;
  };

  const netLeftGroup = buildGoal(true);
  const netRightGroup = buildGoal(false);

  // --- 6. Four-Sided Tall Enclosed Tiered Stands & Continuous Roof Canopy Frame ---
  const concreteMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.9, metalness: 0.05 });
  const concourseMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.88, metalness: 0.05 });
  const stairMat = new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.78, metalness: 0.0 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.5, metalness: 0.5 });
  const roofFasciaMat = new THREE.MeshStandardMaterial({
    color: '#1E293B',
    emissive: new THREE.Color(homePrimary),
    emissiveIntensity: 0.16,
    roughness: 0.45,
    metalness: 0.35,
  });
  disposables.push(concreteMat, concourseMat, stairMat, roofMat, roofFasciaMat);

  const fanMetas: FanInstanceMeta[] = [];
  const scarfMetas: ScarfInstanceMeta[] = [];
  const flagMetas: FlagInstanceMeta[] = [];

  const addTieredStand = (
    length: number,
    rows: number,
    posX: number,
    posZ: number,
    rotY: number,
    includeRoof: boolean,
    isAwaySide: boolean,
    stepDepth = 2.0,
    stepRise = 1.45,
    fanSpacing = 6.8,
    collectExtras = false
  ) => {
    const stand = new THREE.Group();
    stand.position.set(posX, 0, posZ);
    stand.rotation.y = rotY;

    const stairIndices = [-0.36, -0.12, 0.12, 0.36].map((f) => f * length);

    for (let r = 0; r < rows; r++) {
      const tierGap = r >= 5 ? 1.5 : 0; // concrete aisle deck between lower and upper tier
      const yTop = (r + 1) * stepRise;
      const zOff = r * stepDepth + tierGap;

      const stepGeo = new THREE.BoxGeometry(length, yTop, stepDepth);
      const stepMesh = new THREE.Mesh(stepGeo, r % 2 === 0 ? concreteMat : concourseMat);
      stepMesh.position.set(0, yTop / 2, zOff + stepDepth / 2);
      stand.add(stepMesh);
      disposables.push(stepGeo);

      // Subtle stair strips going up the stand
      stairIndices.forEach((sx) => {
        const sGeo = new THREE.BoxGeometry(1.5, 0.14, stepDepth + 0.05);
        const sMesh = new THREE.Mesh(sGeo, stairMat);
        sMesh.position.set(sx, yTop + 0.05, zOff + stepDepth / 2);
        stand.add(sMesh);
        disposables.push(sGeo);
      });

      // Lightweight fan spacing inside a single InstancedMesh
      const cols = Math.floor(length / fanSpacing);
      for (let c = 0; c < cols; c++) {
        const localX = -length / 2 + 3.0 + c * fanSpacing;
        if (stairIndices.some((sx) => Math.abs(localX - sx) < 1.6)) continue;
        if (((r * 13 + c * 7) % 13) === 0) continue;

        const worldPt = new THREE.Vector3(localX, yTop, zOff + stepDepth * 0.5);
        worldPt.applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
        worldPt.add(new THREE.Vector3(posX, 0, posZ));

        const awayBlock = isAwaySide || (length > 110 && localX > length * 0.24 && r >= 2);
        const side: 'home' | 'away' = awayBlock ? 'away' : 'home';
        const phase = ((r * 31 + c * 17) % 100) * 0.0628;
        fanMetas.push({
          x: worldPt.x,
          baseY: yTop,
          z: worldPt.z,
          side,
          phase,
          scaleY: 0.9 + (((r + c) % 4) * 0.1),
          isLower: r < 5,
        });

        // Supporter scarves held aloft across both lower & upper tribunes
        if (collectExtras && (r * 7 + c * 3) % 4 === 0) {
          scarfMetas.push({
            x: worldPt.x,
            baseY: yTop + 1.85,
            z: worldPt.z,
            rotY,
            side,
            phase,
          });
        }

        // Giant waving ultras flags behind both goals & lower/upper ultras clusters
        if (
          collectExtras &&
          (r === 1 || r === 3 || r === 6) &&
          c % 5 === 2 &&
          (length < 115 || Math.abs(localX) > length * 0.14)
        ) {
          flagMetas.push({
            x: worldPt.x,
            baseY: yTop + 2.45,
            z: worldPt.z,
            rotY,
            side,
            phase,
          });
        }
      }
    }

    // Back concrete retaining wall (full height under roof canopy, compact parapet on near-camera South stand)
    const totalDepth = rows * stepDepth + (rows > 5 ? 1.5 : 0);
    const totalH = rows * stepRise + 3.4;
    const backWallH = includeRoof ? totalH + 1.8 : rows * stepRise + 1.1;
    const backWallGeo = new THREE.BoxGeometry(length + 2, backWallH, 1.8);
    const backWall = new THREE.Mesh(backWallGeo, concourseMat);
    backWall.position.set(0, backWallH / 2, totalDepth + 0.9);
    stand.add(backWall);
    disposables.push(backWallGeo);

    // Wide architectural roof canopy & front fascia lip framing the broadcast camera
    if (includeRoof) {
      const canopyDepth = totalDepth + 9.5;
      const canopyGeo = new THREE.BoxGeometry(length + 14, 1.15, canopyDepth);
      const canopy = new THREE.Mesh(canopyGeo, roofMat);
      canopy.position.set(0, totalH + 1.6, totalDepth * 0.45);
      canopy.rotation.x = 0.07;
      stand.add(canopy);
      disposables.push(canopyGeo);

      // Front fascia valance beam facing inward toward the pitch
      const fasciaGeo = new THREE.BoxGeometry(length + 14, 1.55, 0.9);
      const fascia = new THREE.Mesh(fasciaGeo, roofFasciaMat);
      fascia.position.set(0, totalH + 0.6, totalDepth * 0.45 - canopyDepth / 2 + 0.4);
      stand.add(fascia);
      disposables.push(fasciaGeo);

      // Steel roof support columns
      const colGeo = new THREE.CylinderGeometry(0.32, 0.4, totalH + 1.8, 6);
      [-0.46, -0.23, 0, 0.23, 0.46].forEach((f) => {
        const col = new THREE.Mesh(colGeo, stairMat);
        col.position.set(f * length, (totalH + 1.8) / 2, totalDepth + 0.15);
        stand.add(col);
      });
      disposables.push(colGeo);
    }

    group.add(stand);
  };

  // Supporter banners draped along upper-tier stadium fronts (taraftar pankartları)
  let fanBannerTex = createFanBannerTexture(homePrimary, homeSecondary, homeShortName, maxAnisotropy);
  fanBannerTex.repeat.set(2, 1);
  const fanBannerMat = new THREE.MeshStandardMaterial({
    map: fanBannerTex,
    roughness: 0.55,
    metalness: 0.04,
    emissive: new THREE.Color('#FFFFFF'),
    emissiveMap: fanBannerTex,
    emissiveIntensity: initialWeather === 'night' ? 0.35 : 0.08,
  });
  const northBannerGeo = new THREE.PlaneGeometry(PITCH_LEN + 34, 2.3);
  const endBannerGeo = new THREE.PlaneGeometry(PITCH_WID + 32, 2.3);
  disposables.push(fanBannerMat, northBannerGeo, endBannerGeo);

  const northBanner = new THREE.Mesh(northBannerGeo, fanBannerMat);
  northBanner.position.set(0, 8.6, -(PITCH_WID / 2 + 16.2));
  const westBanner = new THREE.Mesh(endBannerGeo, fanBannerMat);
  westBanner.position.set(-(PITCH_LEN / 2 + 17.0), 8.6, 0);
  westBanner.rotation.y = Math.PI / 2;
  const eastBanner = new THREE.Mesh(endBannerGeo, fanBannerMat);
  eastBanner.position.set(PITCH_LEN / 2 + 17.0, 8.6, 0);
  eastBanner.rotation.y = -Math.PI / 2;
  group.add(northBanner, westBanner, eastBanner);

  // --- 6b. Upper-Left & Upper-Right Digital Corner Tribune Banners (auto-rotating Sponsor/VIP/Brand) ---
  const cornerBezelMat = new THREE.MeshStandardMaterial({
    color: '#0B111A',
    roughness: 0.4,
    metalness: 0.65,
  });
  const leftCornerScreenMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
  const rightCornerScreenMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
  const cornerBezelGeo = new THREE.BoxGeometry(23.8, 7.8, 0.55);
  const cornerScreenGeo = new THREE.PlaneGeometry(23.0, 7.0);
  const cornerPostGeo = new THREE.CylinderGeometry(0.24, 0.28, 6.2, 6);
  disposables.push(
    cornerBezelMat,
    leftCornerScreenMat,
    rightCornerScreenMat,
    cornerBezelGeo,
    cornerScreenGeo,
    cornerPostGeo
  );

  const buildCornerBillboard = (
    x: number,
    y: number,
    z: number,
    rotY: number,
    screenMat: THREE.MeshBasicMaterial
  ) => {
    const bb = new THREE.Group();
    bb.position.set(x, y, z);
    bb.rotation.y = rotY;

    const bezel = new THREE.Mesh(cornerBezelGeo, cornerBezelMat);
    const screen = new THREE.Mesh(cornerScreenGeo, screenMat);
    screen.position.z = 0.29;

    const postL = new THREE.Mesh(cornerPostGeo, stairMat);
    postL.position.set(-8.5, -5.6, -0.1);
    const postR = new THREE.Mesh(cornerPostGeo, stairMat);
    postR.position.set(8.5, -5.6, -0.1);

    bb.add(bezel, screen, postL, postR);
    group.add(bb);
    return bb;
  };

  const leftCornerBoard = buildCornerBillboard(-37.0, 14.8, -49.2, 0.22, leftCornerScreenMat);
  const rightCornerBoard = buildCornerBillboard(37.0, 14.8, -49.2, -0.22, rightCornerScreenMat);

  let cornerBannerConfig: StadiumBannerConfig = loadStadiumBannerConfig();
  let cornerSlideTextures: THREE.CanvasTexture[] = [];
  let cornerSlideIndex = 0;
  let cornerSlideTimer = 0;

  const applyCornerSlideTextures = () => {
    if (cornerSlideTextures.length === 0) {
      leftCornerBoard.visible = false;
      rightCornerBoard.visible = false;
      return;
    }
    leftCornerBoard.visible = true;
    rightCornerBoard.visible = true;
    const leftTex = cornerSlideTextures[cornerSlideIndex % cornerSlideTextures.length];
    const rightTex =
      cornerSlideTextures[(cornerSlideIndex + (cornerSlideTextures.length > 1 ? 1 : 0)) % cornerSlideTextures.length];
    leftCornerScreenMat.map = leftTex;
    leftCornerScreenMat.needsUpdate = true;
    rightCornerScreenMat.map = rightTex;
    rightCornerScreenMat.needsUpdate = true;
  };

  const rebuildCornerBannerTextures = (cfg: StadiumBannerConfig) => {
    cornerBannerConfig = cfg;
    cornerSlideTextures.forEach((t) => t.dispose());
    const activeSlides = getActiveBannerSlides(cfg);
    cornerSlideTextures = activeSlides.map((slide) => createCornerDigitalBannerTexture(slide, maxAnisotropy));
    cornerSlideIndex = 0;
    cornerSlideTimer = 0;
    applyCornerSlideTextures();
  };
  rebuildCornerBannerTextures(cornerBannerConfig);

  // North (far side facing broadcast camera — tall 2-tier stand + deep roof overhang)
  addTieredStand(PITCH_LEN + 44, 12, 0, -(PITCH_WID / 2 + 6.2), Math.PI, true, false, 2.0, 1.45, 4.6, true);
  // West (left goal end — home ultras behind goal)
  addTieredStand(PITCH_WID + 44, 11, -(PITCH_LEN / 2 + 7.0), 0, -Math.PI / 2, true, false, 2.0, 1.45, 4.6, true);
  // East (right goal end — away ultras behind goal)
  addTieredStand(PITCH_WID + 44, 11, PITCH_LEN / 2 + 7.0, 0, Math.PI / 2, true, true, 2.0, 1.45, 4.6, true);
  // South (near camera side — slim 3-row strip of colorful fans, scarves & flags right beneath bottom touchline)
  addTieredStand(PITCH_LEN + 44, 3, 0, PITCH_WID / 2 + 4.6, 0, false, false, 1.65, 0.7, 3.0, true);

  // Enclosed stadium corner infill walls (blocks any diagonal sky/background leak!)
  const cornerWallGeo = new THREE.BoxGeometry(28, 22, 28);
  const cornerCoords: Array<[number, number]> = [
    [-(PITCH_LEN / 2 + 22), -(PITCH_WID / 2 + 20)],
    [PITCH_LEN / 2 + 22, -(PITCH_WID / 2 + 20)],
    [-(PITCH_LEN / 2 + 22), PITCH_WID / 2 + 20],
    [PITCH_LEN / 2 + 22, PITCH_WID / 2 + 20],
  ];
  cornerCoords.forEach(([cx, cz]) => {
    const cw = new THREE.Mesh(cornerWallGeo, concourseMat);
    cw.position.set(cx, 11, cz);
    group.add(cw);
  });
  disposables.push(cornerWallGeo);

  // --- 7. InstancedMesh Live Fans + Waving Scarves + Giant Ultras Flags (Lower & Upper Tiers) ---
  const fanGeo = new THREE.BoxGeometry(1.22, 1.72, 0.88);
  fanGeo.translate(0, 0.86, 0); // origin at seat base
  const fanMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.85,
    metalness: 0.0,
  });
  const fanMesh = new THREE.InstancedMesh(fanGeo, fanMat, fanMetas.length);
  fanMesh.frustumCulled = false; // fans bounce on goals & dangerous shots
  fanMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const scarfGeo = new THREE.BoxGeometry(1.42, 0.24, 0.09);
  const scarfMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.7,
    metalness: 0.0,
  });
  const scarfMesh = new THREE.InstancedMesh(scarfGeo, scarfMat, Math.max(1, scarfMetas.length));
  scarfMesh.visible = scarfMetas.length > 0;
  scarfMesh.frustumCulled = false;
  scarfMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const ultrasFlagGeo = new THREE.PlaneGeometry(2.7, 1.7);
  const ultrasFlagMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.65,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const ultrasFlagMesh = new THREE.InstancedMesh(ultrasFlagGeo, ultrasFlagMat, Math.max(1, flagMetas.length));
  ultrasFlagMesh.visible = flagMetas.length > 0;
  ultrasFlagMesh.frustumCulled = false;
  ultrasFlagMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();

  const applyFanColors = (hp: string, hs: string, ap: string, as: string) => {
    const h1 = new THREE.Color(hp);
    const h2 = new THREE.Color(hs);
    const a1 = new THREE.Color(ap);
    const a2 = new THREE.Color(as);
    const neutral = new THREE.Color('#E2E8F0');
    fanMetas.forEach((m, i) => {
      const pickRoll = (i * 19) % 10;
      if (m.side === 'home') {
        colorTmp.copy(pickRoll < 6 ? h1 : pickRoll < 9 ? h2 : neutral);
      } else {
        colorTmp.copy(pickRoll < 6 ? a1 : pickRoll < 9 ? a2 : neutral);
      }
      fanMesh.setColorAt(i, colorTmp);
    });
    if (fanMesh.instanceColor) fanMesh.instanceColor.needsUpdate = true;

    scarfMetas.forEach((m, i) => {
      const alt = i % 2 === 0;
      colorTmp.copy(m.side === 'home' ? (alt ? h1 : h2) : (alt ? a1 : a2));
      scarfMesh.setColorAt(i, colorTmp);
    });
    if (scarfMesh.instanceColor) scarfMesh.instanceColor.needsUpdate = true;

    flagMetas.forEach((m, i) => {
      const alt = i % 3 === 0;
      colorTmp.copy(m.side === 'home' ? (alt ? h2 : h1) : (alt ? a2 : a1));
      ultrasFlagMesh.setColorAt(i, colorTmp);
    });
    if (ultrasFlagMesh.instanceColor) ultrasFlagMesh.instanceColor.needsUpdate = true;
  };

  fanMetas.forEach((m, i) => {
    dummy.position.set(m.x, m.baseY, m.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, m.scaleY, 1);
    dummy.updateMatrix();
    fanMesh.setMatrixAt(i, dummy.matrix);
  });
  fanMesh.instanceMatrix.needsUpdate = true;
  fanMesh.computeBoundingSphere();

  scarfMetas.forEach((m, i) => {
    dummy.position.set(m.x, m.baseY, m.z);
    dummy.rotation.set(0, m.rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    scarfMesh.setMatrixAt(i, dummy.matrix);
  });
  scarfMesh.instanceMatrix.needsUpdate = true;

  flagMetas.forEach((m, i) => {
    dummy.position.set(m.x, m.baseY, m.z);
    dummy.rotation.set(0, m.rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    ultrasFlagMesh.setMatrixAt(i, dummy.matrix);
  });
  ultrasFlagMesh.instanceMatrix.needsUpdate = true;

  applyFanColors(homePrimary, homeSecondary, awayPrimary, awaySecondary);
  group.add(fanMesh, scarfMesh, ultrasFlagMesh);
  disposables.push(fanGeo, fanMat, scarfGeo, scarfMat, ultrasFlagGeo, ultrasFlagMat);

  // --- 8. Four Corner Floodlight Towers + Visible Pitch Light Beams (Işık Hüzmeleri) ---
  const lampPanels: THREE.MeshStandardMaterial[] = [];
  const beamMats: THREE.MeshBasicMaterial[] = [];
  const mastMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.45, metalness: 0.75 });
  const housingMat = new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.55, metalness: 0.5 });
  const mastGeo = new THREE.CylinderGeometry(0.45, 0.85, 34, 6);
  const headGeo = new THREE.BoxGeometry(7.5, 4.4, 1.4);
  const panelGeo = new THREE.PlaneGeometry(6.8, 3.6);
  disposables.push(mastMat, housingMat, mastGeo, headGeo, panelGeo);

  // Soft vertical gradient texture for volumetric stadium floodlight beams
  const beamCanvas = document.createElement('canvas');
  beamCanvas.width = 64;
  beamCanvas.height = 128;
  const bCtx = beamCanvas.getContext('2d')!;
  const bGrad = bCtx.createLinearGradient(0, 0, 0, 128);
  bGrad.addColorStop(0, 'rgba(255, 252, 232, 0.85)');
  bGrad.addColorStop(0.45, 'rgba(254, 249, 195, 0.28)');
  bGrad.addColorStop(1, 'rgba(254, 249, 195, 0.0)');
  bCtx.fillStyle = bGrad;
  bCtx.fillRect(0, 0, 64, 128);
  const beamTex = new THREE.CanvasTexture(beamCanvas);
  beamTex.colorSpace = THREE.SRGBColorSpace;
  disposables.push(beamTex);

  const beamGeo = new THREE.ConeGeometry(24, 68, 16, 1, true);
  // Cone tip at lamp head (y = 0) fanning down along -Y, then rotated to point at pitch quarter
  beamGeo.translate(0, -34, 0);
  disposables.push(beamGeo);

  const towerPositions: Array<[number, number, number, number]> = [
    [-PITCH_LEN / 2 - 15, -PITCH_WID / 2 - 16, -16, -8],
    [PITCH_LEN / 2 + 15, -PITCH_WID / 2 - 16, 16, -8],
    [-PITCH_LEN / 2 - 15, PITCH_WID / 2 + 16, -16, 8],
    [PITCH_LEN / 2 + 15, PITCH_WID / 2 + 16, 16, 8],
  ];

  const _beamFrom = new THREE.Vector3();
  const _beamTo = new THREE.Vector3();
  const _beamDir = new THREE.Vector3();
  const _negY = new THREE.Vector3(0, -1, 0);

  towerPositions.forEach(([tx, tz, targetX, targetZ]) => {
    const tGroup = new THREE.Group();
    tGroup.position.set(tx, 0, tz);

    const mast = new THREE.Mesh(mastGeo, mastMat);
    mast.position.y = 17;
    tGroup.add(mast);

    const headGroup = new THREE.Group();
    headGroup.position.y = 34.2;
    headGroup.lookAt(targetX, 0, targetZ);

    const housing = new THREE.Mesh(headGeo, housingMat);
    headGroup.add(housing);

    const pMat = new THREE.MeshStandardMaterial({
      color: initialWeather === 'night' ? '#FFFCE8' : '#E2E8F0',
      emissive: new THREE.Color(initialWeather === 'night' ? '#FEF08A' : '#94A3B8'),
      emissiveIntensity: initialWeather === 'night' ? 2.4 : initialWeather === 'rain' ? 0.9 : 0.15,
      roughness: 0.2,
    });
    lampPanels.push(pMat);
    disposables.push(pMat);

    const panel = new THREE.Mesh(panelGeo, pMat);
    panel.position.z = 0.72;
    headGroup.add(panel);

    tGroup.add(headGroup);
    group.add(tGroup);

    // Volumetric light beam cone from lamp head down onto pitch
    const bMat = new THREE.MeshBasicMaterial({
      map: beamTex,
      color: initialWeather === 'rain' ? '#BAE6FD' : '#FEF9C3',
      transparent: true,
      opacity: initialWeather === 'night' ? 0.26 : initialWeather === 'rain' ? 0.13 : 0.04,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    beamMats.push(bMat);
    disposables.push(bMat);

    const beamMesh = new THREE.Mesh(beamGeo, bMat);
    _beamFrom.set(tx, 34.0, tz);
    _beamTo.set(targetX, 0, targetZ);
    _beamDir.subVectors(_beamTo, _beamFrom).normalize();
    beamMesh.position.copy(_beamFrom);
    beamMesh.quaternion.setFromUnitVectors(_negY, _beamDir);
    group.add(beamMesh);
  });

  // --- 8b. Far-Touchline Dugouts (Bucket Seats) & Animated Technical Directors + Fourth Official ---
  const dugoutFrameMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.55, metalness: 0.45 });
  const dugoutGlassMat = new THREE.MeshStandardMaterial({
    color: '#CBD5E1',
    roughness: 0.25,
    metalness: 0.1,
    transparent: true,
    opacity: 0.34,
  });
  const homeSeatMat = new THREE.MeshStandardMaterial({ color: homePrimary, roughness: 0.55 });
  const awaySeatMat = new THREE.MeshStandardMaterial({ color: awayPrimary, roughness: 0.55 });
  const techLineMat = new THREE.MeshBasicMaterial({ color: '#F8FAFC', transparent: true, opacity: 0.85 });
  const homeCoachMat = new THREE.MeshStandardMaterial({ color: homePrimary, roughness: 0.65 });
  const awayCoachMat = new THREE.MeshStandardMaterial({ color: awayPrimary, roughness: 0.65 });
  const officialCoatMat = new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.6 });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#E2B49A', roughness: 0.7 });

  const shelterBackGeo = new THREE.BoxGeometry(10.5, 2.3, 0.25);
  const shelterRoofGeo = new THREE.BoxGeometry(10.6, 0.18, 2.2);
  const shelterSideGeo = new THREE.BoxGeometry(0.18, 2.3, 2.1);
  const bucketBaseGeo = new THREE.BoxGeometry(1.12, 0.24, 0.78);
  const bucketBackGeo = new THREE.BoxGeometry(1.06, 0.82, 0.2);
  const officialDeskGeo = new THREE.BoxGeometry(2.2, 1.1, 0.9);
  const techZoneFrontGeo = new THREE.PlaneGeometry(7.2, 0.16);
  techZoneFrontGeo.rotateX(-Math.PI / 2);
  const techZoneSideGeo = new THREE.PlaneGeometry(0.16, 2.4);
  techZoneSideGeo.rotateX(-Math.PI / 2);
  const mgrLegsGeo = new THREE.BoxGeometry(0.54, 0.82, 0.3);
  const mgrTorsoGeo = new THREE.BoxGeometry(0.68, 0.76, 0.36);
  const mgrHeadGeo = new THREE.SphereGeometry(0.22, 8, 8);
  const mgrArmGeo = new THREE.BoxGeometry(0.16, 0.6, 0.16);

  disposables.push(
    dugoutFrameMat,
    dugoutGlassMat,
    homeSeatMat,
    awaySeatMat,
    techLineMat,
    homeCoachMat,
    awayCoachMat,
    officialCoatMat,
    skinMat,
    shelterBackGeo,
    shelterRoofGeo,
    shelterSideGeo,
    bucketBaseGeo,
    bucketBackGeo,
    officialDeskGeo,
    techZoneFrontGeo,
    techZoneSideGeo,
    mgrLegsGeo,
    mgrTorsoGeo,
    mgrHeadGeo,
    mgrArmGeo
  );

  const dugoutZ = -PITCH_WID / 2 - 4.2;
  const addDugout = (cx: number, seatMat: THREE.MeshStandardMaterial) => {
    const dg = new THREE.Group();
    dg.position.set(cx, 0, dugoutZ);

    const back = new THREE.Mesh(shelterBackGeo, dugoutGlassMat);
    back.position.set(0, 1.15, -1.0);
    const roof = new THREE.Mesh(shelterRoofGeo, dugoutFrameMat);
    roof.position.set(0, 2.32, 0);
    const sideL = new THREE.Mesh(shelterSideGeo, dugoutGlassMat);
    sideL.position.set(-5.25, 1.15, 0);
    const sideR = new THREE.Mesh(shelterSideGeo, dugoutGlassMat);
    sideR.position.set(5.25, 1.15, 0);
    dg.add(back, roof, sideL, sideR);

    // 6 individual racing bucket seats inside each dugout
    for (let s = 0; s < 6; s++) {
      const sx = -3.75 + s * 1.5;
      const seatBase = new THREE.Mesh(bucketBaseGeo, seatMat);
      seatBase.position.set(sx, 0.42, -0.25);
      const seatBack = new THREE.Mesh(bucketBackGeo, seatMat);
      seatBack.position.set(sx, 0.86, -0.58);
      seatBack.rotation.x = -0.14;
      dg.add(seatBase, seatBack);
    }

    // Technical area boundary markings in front of each dugout
    const tzFront = new THREE.Mesh(techZoneFrontGeo, techLineMat);
    tzFront.position.set(0, 0.02, 2.55);
    const tzL = new THREE.Mesh(techZoneSideGeo, techLineMat);
    tzL.position.set(-3.55, 0.02, 1.35);
    const tzR = new THREE.Mesh(techZoneSideGeo, techLineMat);
    tzR.position.set(3.55, 0.02, 1.35);
    dg.add(tzFront, tzL, tzR);

    group.add(dg);
  };
  addDugout(-11.5, homeSeatMat);
  addDugout(11.5, awaySeatMat);

  const buildSidelinePerson = (coatMat: THREE.MeshStandardMaterial, x: number, z: number) => {
    const pGroup = new THREE.Group();
    pGroup.position.set(x, 0, z);
    const legs = new THREE.Mesh(mgrLegsGeo, officialCoatMat);
    legs.position.y = 0.41;
    const torso = new THREE.Mesh(mgrTorsoGeo, coatMat);
    torso.position.y = 1.16;
    const head = new THREE.Mesh(mgrHeadGeo, skinMat);
    head.position.y = 1.74;
    const armL = new THREE.Mesh(mgrArmGeo, coatMat);
    armL.position.set(-0.44, 1.18, 0);
    const armR = new THREE.Mesh(mgrArmGeo, coatMat);
    armR.position.set(0.44, 1.18, 0);
    pGroup.add(legs, torso, head, armL, armR);
    group.add(pGroup);
    return { pGroup, armL, armR, baseX: x };
  };

  const homeManager = buildSidelinePerson(homeCoachMat, -8.5, dugoutZ + 1.55);
  const awayManager = buildSidelinePerson(awayCoachMat, 8.5, dugoutZ + 1.55);
  buildSidelinePerson(officialCoatMat, 0, dugoutZ + 0.95);

  // Fourth official compact desk centered between the two dugouts
  const officialDesk = new THREE.Mesh(officialDeskGeo, dugoutFrameMat);
  officialDesk.position.set(0, 0.55, dugoutZ + 0.25);
  group.add(officialDesk);

  // --- 9. Lightweight 3D Rain Line Streaks (reduced for smooth low-spec FPS) ---
  const RAIN_COUNT = 110;
  const rainPositions = new Float32Array(RAIN_COUNT * 2 * 3);
  const rainSpeeds = new Float32Array(RAIN_COUNT);
  for (let i = 0; i < RAIN_COUNT; i++) {
    const rx = (Math.random() - 0.5) * 124;
    const ry = Math.random() * 44;
    const rz = (Math.random() - 0.5) * 86;
    rainSpeeds[i] = 28 + Math.random() * 14;
    const b = i * 6;
    rainPositions[b] = rx;
    rainPositions[b + 1] = ry;
    rainPositions[b + 2] = rz;
    rainPositions[b + 3] = rx - 0.45;
    rainPositions[b + 4] = ry - 2.6;
    rainPositions[b + 5] = rz + 0.25;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = new THREE.LineBasicMaterial({
    color: '#BAE6FD',
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.visible = initialWeather === 'rain';
  rainLines.frustumCulled = false;
  group.add(rainLines);
  disposables.push(rainGeo, rainMat);

  // --- 10. Pooled 3D Water Splash Rings for Rain Physics ---
  const splashGeo = new THREE.RingGeometry(0.35, 0.56, 18);
  splashGeo.rotateX(-Math.PI / 2);
  disposables.push(splashGeo);

  const splashRings: StadiumResources['splashRings'] = [];
  for (let i = 0; i < 12; i++) {
    const sMat = new THREE.MeshBasicMaterial({
      color: '#BAE6FD',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(splashGeo, sMat);
    mesh.position.y = 0.04;
    mesh.visible = false;
    group.add(mesh);
    disposables.push(sMat);
    splashRings.push({ mesh, mat: sMat, age: 0, maxAge: 0.5, active: false });
  }

  let splashCursor = 0;
  const spawnSplash = (worldX: number, worldZ: number) => {
    const item = splashRings[splashCursor % splashRings.length];
    splashCursor += 1;
    item.active = true;
    item.age = 0;
    item.mesh.position.set(worldX, 0.05, worldZ);
    item.mesh.scale.set(0.6, 0.6, 0.6);
    item.mat.opacity = 0.78;
    item.mesh.visible = true;
  };

  const updateSplashes = (dt: number) => {
    for (let i = 0; i < splashRings.length; i++) {
      const r = splashRings[i];
      if (!r.active) continue;
      r.age += dt;
      if (r.age >= r.maxAge) {
        r.active = false;
        r.mesh.visible = false;
      } else {
        const t = r.age / r.maxAge;
        const sc = 0.6 + t * 3.4;
        r.mesh.scale.set(sc, sc, sc);
        r.mat.opacity = (1 - t) * 0.72;
      }
    }
  };

  // --- 11. Pooled InstancedMesh Goal Confetti Celebration (zero per-frame alloc!) ---
  const CONFETTI_COUNT = 140;
  const confettiGeo = new THREE.PlaneGeometry(0.62, 0.36);
  const confettiMat = new THREE.MeshBasicMaterial({
    color: '#FFFFFF',
    side: THREE.DoubleSide,
  });
  const confettiMesh = new THREE.InstancedMesh(confettiGeo, confettiMat, CONFETTI_COUNT);
  confettiMesh.visible = false;
  confettiMesh.frustumCulled = false;
  confettiMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(confettiMesh);
  disposables.push(confettiGeo, confettiMat);

  const cX = new Float32Array(CONFETTI_COUNT);
  const cY = new Float32Array(CONFETTI_COUNT);
  const cZ = new Float32Array(CONFETTI_COUNT);
  const cVx = new Float32Array(CONFETTI_COUNT);
  const cVy = new Float32Array(CONFETTI_COUNT);
  const cVz = new Float32Array(CONFETTI_COUNT);
  const cRot = new Float32Array(CONFETTI_COUNT);
  const cRotSpd = new Float32Array(CONFETTI_COUNT);
  let confettiTimer = 0;
  let wasCelebrating = false;
  const confettiDummy = new THREE.Object3D();
  const confettiColorTmp = new THREE.Color();

  const triggerConfettiBurst = (
    scoringSide: 'home' | 'away' | null,
    hp: string,
    hs: string,
    ap: string,
    as: string
  ) => {
    const teamPri = scoringSide === 'away' ? ap : hp;
    const teamSec = scoringSide === 'away' ? as : hs;
    const palette = [teamPri, teamSec, '#FACC15', '#FFFFFF'];
    const c1 = new THREE.Color(palette[0]);
    const c2 = new THREE.Color(palette[1]);
    const cGold = new THREE.Color(palette[2]);
    const cWhite = new THREE.Color(palette[3]);

    for (let i = 0; i < CONFETTI_COUNT; i++) {
      // Burst from behind scoring goal end + far upper tribune rim
      const fromNorthStand = i % 3 === 0;
      if (fromNorthStand) {
        cX[i] = (Math.random() - 0.5) * 90;
        cY[i] = 11 + Math.random() * 6;
        cZ[i] = -39 - Math.random() * 6;
        cVx[i] = (Math.random() - 0.5) * 9;
        cVy[i] = 4 + Math.random() * 9;
        cVz[i] = 8 + Math.random() * 14;
      } else {
        const goalSign = scoringSide === 'away' ? -1 : 1;
        cX[i] = goalSign * (46 + Math.random() * 10);
        cY[i] = 8 + Math.random() * 8;
        cZ[i] = (Math.random() - 0.5) * 38;
        cVx[i] = -goalSign * (7 + Math.random() * 13);
        cVy[i] = 6 + Math.random() * 10;
        cVz[i] = (Math.random() - 0.5) * 14;
      }
      cRot[i] = Math.random() * Math.PI * 2;
      cRotSpd[i] = (Math.random() - 0.5) * 12;

      const roll = i % 5;
      confettiColorTmp.copy(
        roll === 0 || roll === 1 ? c1 : roll === 2 ? c2 : roll === 3 ? cGold : cWhite
      );
      confettiMesh.setColorAt(i, confettiColorTmp);
    }
    if (confettiMesh.instanceColor) confettiMesh.instanceColor.needsUpdate = true;
    confettiTimer = 3.2;
    confettiMesh.visible = true;
  };

  const updateConfetti = (
    dt: number,
    isCelebrating: boolean,
    scoringSide: 'home' | 'away' | null,
    hp: string,
    hs: string,
    ap: string,
    as: string
  ) => {
    if (isCelebrating && !wasCelebrating) {
      triggerConfettiBurst(scoringSide, hp, hs, ap, as);
    }
    wasCelebrating = isCelebrating;

    if (confettiTimer <= 0) {
      if (confettiMesh.visible) confettiMesh.visible = false;
      return;
    }

    confettiTimer = Math.max(0, confettiTimer - dt);
    const fade = Math.min(1, confettiTimer / 0.7);
    for (let i = 0; i < CONFETTI_COUNT; i++) {
      cVy[i] -= 7.8 * dt;
      cVx[i] *= 1 - Math.min(0.4, dt * 0.7);
      cVz[i] *= 1 - Math.min(0.4, dt * 0.7);
      cX[i] += cVx[i] * dt;
      cY[i] += cVy[i] * dt;
      cZ[i] += cVz[i] * dt;
      if (cY[i] < 0.08) {
        cY[i] = 0.08;
        cVy[i] = 0;
        cVx[i] *= 0.6;
        cVz[i] *= 0.6;
      }
      cRot[i] += cRotSpd[i] * dt;

      confettiDummy.position.set(cX[i], cY[i], cZ[i]);
      confettiDummy.rotation.set(cRot[i], cRot[i] * 0.7, cRot[i] * 0.4);
      confettiDummy.scale.setScalar(fade);
      confettiDummy.updateMatrix();
      confettiMesh.setMatrixAt(i, confettiDummy.matrix);
    }
    confettiMesh.instanceMatrix.needsUpdate = true;
    if (confettiTimer === 0) confettiMesh.visible = false;
  };

  const setWeatherAppearance = (w: WeatherMode) => {
    pitchMat.map = getPitchTex(w);
    if (w === 'rain') {
      pitchMat.roughness = 0.25;
      pitchMat.metalness = 0.14;
      pitchMat.envMapIntensity = 1.4;
      ledMat.emissiveIntensity = 0.7;
      apronMat.color.set('#0F4226');
    } else if (w === 'night') {
      pitchMat.roughness = 0.76;
      pitchMat.metalness = 0.02;
      pitchMat.envMapIntensity = 0.55;
      ledMat.emissiveIntensity = 1.0;
      apronMat.color.set('#124D2D');
    } else {
      pitchMat.roughness = 0.86;
      pitchMat.metalness = 0.0;
      pitchMat.envMapIntensity = 0.35;
      ledMat.emissiveIntensity = 0.28;
      apronMat.color.set('#17623A');
    }
    pitchMat.needsUpdate = true;

    lampPanels.forEach((p) => {
      if (w === 'night') {
        p.color.set('#FFFCE8');
        p.emissive.set('#FEF08A');
        p.emissiveIntensity = 2.4;
      } else if (w === 'rain') {
        p.color.set('#E0F2FE');
        p.emissive.set('#BAE6FD');
        p.emissiveIntensity = 1.0;
      } else {
        p.color.set('#E2E8F0');
        p.emissive.set('#94A3B8');
        p.emissiveIntensity = 0.12;
      }
    });
    beamMats.forEach((bm) => {
      if (w === 'night') {
        bm.color.set('#FEF9C3');
        bm.opacity = 0.26;
      } else if (w === 'rain') {
        bm.color.set('#BAE6FD');
        bm.opacity = 0.13;
      } else {
        bm.color.set('#FFFBEB');
        bm.opacity = 0.04;
      }
    });
    rainLines.visible = w === 'rain';
  };

  let fanThrottle = 0;
  let fansResetAtLow = false;
  const updateFans = (
    time: number,
    isCelebrating: boolean,
    scoringSide: 'home' | 'away' | null,
    qualityTier: 0 | 1 | 2,
    crowdExcitement = 0
  ) => {
    // Animate Home & Away Technical Directors pacing & reacting in their technical boxes
    const homeGoalCheer = isCelebrating && scoringSide === 'home';
    const awayGoalCheer = isCelebrating && scoringSide === 'away';
    homeManager.pGroup.position.x = homeManager.baseX + Math.sin(time * 0.85) * 1.15;
    awayManager.pGroup.position.x = awayManager.baseX + Math.cos(time * 0.8) * 1.15;
    homeManager.armL.rotation.x = homeGoalCheer ? -2.7 : Math.sin(time * 2.2) * 0.38 - 0.15;
    homeManager.armR.rotation.x = homeGoalCheer ? -2.7 : Math.cos(time * 2.2) * 0.35 - 0.15;
    awayManager.armL.rotation.x = awayGoalCheer ? -2.7 : Math.cos(time * 2.1) * 0.38 - 0.15;
    awayManager.armR.rotation.x = awayGoalCheer ? -2.7 : Math.sin(time * 2.1) * 0.35 - 0.15;

    const hype = Math.max(0, Math.min(1, crowdExcitement));
    const activeBurst = isCelebrating || hype > 0.25;

    // Low-tier devices keep fans still during calm play (zero idle matrix uploads!)
    if (qualityTier === 0 && !activeBurst) {
      if (!fansResetAtLow) {
        for (let i = 0; i < fanMetas.length; i++) {
          const m = fanMetas[i];
          dummy.position.set(m.x, m.baseY, m.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, m.scaleY, 1);
          dummy.updateMatrix();
          fanMesh.setMatrixAt(i, dummy.matrix);
        }
        fanMesh.instanceMatrix.needsUpdate = true;
        fansResetAtLow = true;
      }
      return;
    }
    fansResetAtLow = false;
    fanThrottle += 1;
    const mod = qualityTier === 2 ? 2 : 3;
    if (!activeBurst && fanThrottle % mod !== 0) return;

    for (let i = 0; i < fanMetas.length; i++) {
      const m = fanMetas[i];
      const jumpTeam = isCelebrating && (!scoringSide || m.side === scoringSide);
      const waveSpeed = jumpTeam ? 12.0 : hype > 0.35 ? 8.2 : 2.6;
      const wavePhase = Math.sin(time * waveSpeed - m.x * 0.12 - m.z * 0.05 + m.phase * 0.4);
      const amp = jumpTeam ? 1.05 : isCelebrating ? 0.36 : 0.1 + hype * 0.52;
      const offset = Math.max(0, wavePhase) * amp;
      dummy.position.set(m.x, m.baseY + offset, m.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, m.scaleY + (jumpTeam || hype > 0.35 ? offset * 0.16 : 0), 1);
      dummy.updateMatrix();
      fanMesh.setMatrixAt(i, dummy.matrix);
    }
    fanMesh.instanceMatrix.needsUpdate = true;

    // Supporter scarves lift & wave across lower & upper stands
    const scarfAmp = isCelebrating ? 0.55 : 0.12 + hype * 0.35;
    for (let i = 0; i < scarfMetas.length; i++) {
      const s = scarfMetas[i];
      const lift = Math.max(0, Math.sin(time * (isCelebrating ? 10.5 : 4.2 + hype * 4) + s.phase)) * scarfAmp;
      const tiltZ = Math.sin(time * (isCelebrating ? 11 : 4.6) + s.phase) * (isCelebrating ? 0.38 : 0.18 + hype * 0.18);
      dummy.position.set(s.x, s.baseY + lift, s.z);
      dummy.rotation.set(0, s.rotY, tiltZ);
      dummy.scale.set(1, 1 + lift * 0.25, 1);
      dummy.updateMatrix();
      scarfMesh.setMatrixAt(i, dummy.matrix);
    }
    if (scarfMetas.length > 0) scarfMesh.instanceMatrix.needsUpdate = true;

    // Giant ultras flags billow briskly behind goals & tribune corners
    const flagSpd = isCelebrating ? 9.2 : 3.4 + hype * 4.2;
    const flagTilt = isCelebrating ? 0.44 : 0.18 + hype * 0.22;
    for (let i = 0; i < flagMetas.length; i++) {
      const f = flagMetas[i];
      const swayZ = Math.sin(time * flagSpd + f.phase) * flagTilt;
      const swayY = Math.cos(time * (flagSpd * 0.7) + f.phase) * 0.24;
      dummy.position.set(f.x, f.baseY + Math.max(0, Math.sin(time * flagSpd + f.phase)) * (isCelebrating ? 0.45 : 0.12), f.z);
      dummy.rotation.set(0, f.rotY + swayY, swayZ);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      ultrasFlagMesh.setMatrixAt(i, dummy.matrix);
    }
    if (flagMetas.length > 0) ultrasFlagMesh.instanceMatrix.needsUpdate = true;
  };

  let lastFlashApplied = -1;
  const updateGoalLights = (pulse: number, w: WeatherMode, time = 0, isCelebrating = false) => {
    const strobe = isCelebrating ? 0.48 + 0.52 * Math.abs(Math.sin(time * 13.5)) : 0;
    const combined = Math.max(0, Math.min(1, Math.max(pulse, strobe)));
    if (Math.abs(combined - lastFlashApplied) < 0.015 && !isCelebrating) return;
    lastFlashApplied = combined;
    const baseIntensity = w === 'night' ? 2.4 : w === 'rain' ? 1.0 : 0.12;
    const boost = combined * (w === 'night' ? 3.4 : 2.3);
    for (let i = 0; i < lampPanels.length; i++) {
      const altStrobe = isCelebrating && i % 2 === 1 ? 0.65 + 0.35 * Math.cos(time * 17) : 1.0;
      lampPanels[i].emissiveIntensity = baseIntensity + boost * altStrobe;
    }
    const baseBeam = w === 'night' ? 0.26 : w === 'rain' ? 0.13 : 0.04;
    const beamBoost = combined * (w === 'night' ? 0.34 : 0.24);
    for (let i = 0; i < beamMats.length; i++) {
      beamMats[i].opacity = baseBeam + beamBoost;
    }
    roofFasciaMat.emissiveIntensity = 0.16 + combined * 1.65;
  };

  const updateNets = (time: number, leftRipple: number, rightRipple: number) => {
    if (leftRipple > 0) {
      const wave = Math.sin(time * 32) * leftRipple;
      const wave2 = Math.cos(time * 21) * leftRipple;
      netLeftGroup.scale.set(1 + Math.abs(wave) * 0.22 + wave * 0.12, 1 + wave2 * 0.05, 1 - wave * 0.08);
      netLeftGroup.position.x = -Math.abs(wave) * 0.35;
    } else if (netLeftGroup.scale.x !== 1 || netLeftGroup.position.x !== 0) {
      netLeftGroup.scale.set(1, 1, 1);
      netLeftGroup.position.x = 0;
    }
    if (rightRipple > 0) {
      const wave = Math.sin(time * 32) * rightRipple;
      const wave2 = Math.cos(time * 21) * rightRipple;
      netRightGroup.scale.set(1 + Math.abs(wave) * 0.22 + wave * 0.12, 1 + wave2 * 0.05, 1 - wave * 0.08);
      netRightGroup.position.x = Math.abs(wave) * 0.35;
    } else if (netRightGroup.scale.x !== 1 || netRightGroup.position.x !== 0) {
      netRightGroup.scale.set(1, 1, 1);
      netRightGroup.position.x = 0;
    }
  };

  const updateRain = (dt: number, active: boolean, qualityTier: 0 | 1 | 2) => {
    rainLines.visible = active;
    if (!active) return;
    const activeCount = qualityTier === 2 ? RAIN_COUNT : qualityTier === 1 ? 65 : 32;
    rainGeo.setDrawRange(0, activeCount * 2);
    const arr = rainGeo.attributes.position.array as Float32Array;
    for (let i = 0; i < activeCount; i++) {
      const b = i * 6;
      const spd = rainSpeeds[i] * dt;
      arr[b] -= spd * 0.14;
      arr[b + 1] -= spd;
      arr[b + 3] = arr[b] - 0.45;
      arr[b + 4] = arr[b + 1] - 2.6;
      arr[b + 5] = arr[b + 2] + 0.25;
      if (arr[b + 1] < 0) {
        const nx = (Math.random() - 0.5) * 124;
        const ny = 38 + Math.random() * 14;
        const nz = (Math.random() - 0.5) * 86;
        arr[b] = nx;
        arr[b + 1] = ny;
        arr[b + 2] = nz;
        arr[b + 3] = nx - 0.45;
        arr[b + 4] = ny - 2.6;
        arr[b + 5] = nz + 0.25;
      }
    }
    rainGeo.attributes.position.needsUpdate = true;
  };

  const updateClubColors = (
    hp: string,
    hs: string,
    ap: string,
    as: string,
    shortName: string
  ) => {
    applyFanColors(hp, hs, ap, as);
    homeSeatMat.color.set(hp);
    awaySeatMat.color.set(ap);
    homeCoachMat.color.set(hp);
    awayCoachMat.color.set(ap);
    const oldTex = ledTex;
    ledTex = createLedBoardTexture(hp, hs, shortName, maxAnisotropy);
    ledTex.repeat.set(3, 1);
    ledMat.map = ledTex;
    ledMat.emissiveMap = ledTex;
    ledMat.needsUpdate = true;
    oldTex.dispose();

    const oldBannerTex = fanBannerTex;
    fanBannerTex = createFanBannerTexture(hp, hs, shortName, maxAnisotropy);
    fanBannerTex.repeat.set(2, 1);
    fanBannerMat.map = fanBannerTex;
    fanBannerMat.emissiveMap = fanBannerTex;
    fanBannerMat.needsUpdate = true;
    oldBannerTex.dispose();
  };

  const updateLedScroll = (dt: number) => {
    ledTex.offset.x = (ledTex.offset.x + dt * 0.085) % 1;
  };

  const refreshBannerConfig = (cfg?: StadiumBannerConfig) => {
    rebuildCornerBannerTextures(cfg ?? loadStadiumBannerConfig());
  };

  const updateCornerBanners = (dt: number) => {
    if (cornerSlideTextures.length <= 1) return;
    const interval = Math.max(3, cornerBannerConfig.rotationSeconds || 6);
    cornerSlideTimer += dt;
    if (cornerSlideTimer >= interval) {
      cornerSlideTimer = 0;
      cornerSlideIndex = (cornerSlideIndex + 1) % cornerSlideTextures.length;
      applyCornerSlideTextures();
    }
  };

  const dispose = () => {
    ledTex.dispose();
    fanBannerTex.dispose();
    cornerSlideTextures.forEach((t) => t.dispose());
    disposables.forEach((d) => d.dispose());
  };

  return {
    group,
    pitchMesh,
    pitchMat,
    ledMat,
    lampPanels,
    netLeftGroup,
    netRightGroup,
    fanMesh,
    rainLines,
    splashRings,
    setWeatherAppearance,
    updateFans,
    updateGoalLights,
    updateNets,
    updateRain,
    spawnSplash,
    updateSplashes,
    updateClubColors,
    updateLedScroll,
    refreshBannerConfig,
    updateCornerBanners,
    updateConfetti,
    dispose,
  };
}
