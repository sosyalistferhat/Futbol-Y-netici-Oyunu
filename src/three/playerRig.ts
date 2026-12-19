import * as THREE from 'three';
import { createRoundBadgeTexture, createShadowDiscTexture } from './textures';

export interface PlayerRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  chestGroup: THREE.Group;
  torsoMat: THREE.MeshStandardMaterial;
  trimMat: THREE.MeshStandardMaterial;
  shortsMat: THREE.MeshStandardMaterial;
  sockMat: THREE.MeshStandardMaterial;
  badgeMat: THREE.MeshBasicMaterial;
  leftShoulderPivot: THREE.Group;
  leftElbowPivot: THREE.Group;
  rightShoulderPivot: THREE.Group;
  rightElbowPivot: THREE.Group;
  leftHipPivot: THREE.Group;
  leftKneePivot: THREE.Group;
  rightHipPivot: THREE.Group;
  rightKneePivot: THREE.Group;
  shadowDisc: THREE.Mesh;
  selectionRing: THREE.Mesh;
  directionArrow: THREE.Mesh;
  selectionMat: THREE.MeshBasicMaterial;
  yellowCardPip: THREE.Mesh;
  hitbox: THREE.Mesh;
  swingPhase: number;
  shirtNumber: number;
  kitKey: string;
  dispose: () => void;
}

const SKIN_TONES = ['#F2C9A5', '#E0AC7E', '#C68652', '#8D5524', '#F5D0B5'];
const HAIR_COLORS = ['#1C1917', '#3B2314', '#5C3A21', '#1E293B', '#A16207'];

// Shared geometries & base materials created ONCE across all 22 players (zero per-frame allocs!)
let sharedResources: {
  geos: {
    upperChest: THREE.CapsuleGeometry;
    shoulders: THREE.SphereGeometry;
    waist: THREE.CapsuleGeometry;
    pelvis: THREE.SphereGeometry;
    neck: THREE.CapsuleGeometry;
    head: THREE.SphereGeometry;
    hair: THREE.SphereGeometry;
    upperArm: THREE.CapsuleGeometry;
    forearm: THREE.CapsuleGeometry;
    elbowJoint: THREE.SphereGeometry;
    hand: THREE.SphereGeometry;
    thigh: THREE.CapsuleGeometry;
    kneeJoint: THREE.SphereGeometry;
    shin: THREE.CapsuleGeometry;
    cleat: THREE.CapsuleGeometry;
    collar: THREE.TorusGeometry;
    chestBand: THREE.CylinderGeometry;
    verticalStripe: THREE.BoxGeometry;
    sleeveBand: THREE.TorusGeometry;
    sockCuff: THREE.TorusGeometry;
    cleatTrim: THREE.BoxGeometry;
    badge: THREE.CircleGeometry;
    shadowDisc: THREE.PlaneGeometry;
    ring: THREE.RingGeometry;
    arrow: THREE.ShapeGeometry;
    card: THREE.BoxGeometry;
    hitbox: THREE.CylinderGeometry;
  };
  shadowTex: THREE.CanvasTexture;
  shadowMat: THREE.MeshBasicMaterial;
  cleatMat: THREE.MeshStandardMaterial;
  cleatTrimMat: THREE.MeshStandardMaterial;
  gloveMat: THREE.MeshStandardMaterial;
  cardMat: THREE.MeshBasicMaterial;
  hitboxMat: THREE.MeshBasicMaterial;
  skinMats: THREE.MeshStandardMaterial[];
  hairMats: THREE.MeshStandardMaterial[];
} | null = null;

function getSharedResources() {
  if (sharedResources) return sharedResources;

  const ring = new THREE.RingGeometry(0.96, 1.32, 32);
  ring.rotateX(-Math.PI / 2);

  // Forward-pointing (+Z) ground chevron indicating active player's running direction
  const arrowShape = new THREE.Shape();
  arrowShape.moveTo(0, -2.06);
  arrowShape.lineTo(0.46, -1.48);
  arrowShape.lineTo(0, -1.66);
  arrowShape.lineTo(-0.46, -1.48);
  arrowShape.closePath();
  const arrow = new THREE.ShapeGeometry(arrowShape);
  arrow.rotateX(-Math.PI / 2);

  const shadowDisc = new THREE.PlaneGeometry(2.45, 1.75);
  shadowDisc.rotateX(-Math.PI / 2);

  const cleat = new THREE.CapsuleGeometry(0.115, 0.24, 4, 6);
  cleat.rotateX(Math.PI / 2);

  const shadowTex = createShadowDiscTexture();

  sharedResources = {
    geos: {
      // Sculpted athletic torso: slightly broader rounded shoulders tapering to athletic waist
      upperChest: new THREE.CapsuleGeometry(0.34, 0.36, 5, 10),
      shoulders: new THREE.SphereGeometry(0.3, 10, 8),
      waist: new THREE.CapsuleGeometry(0.26, 0.26, 4, 10),
      pelvis: new THREE.SphereGeometry(0.29, 10, 8),
      neck: new THREE.CapsuleGeometry(0.11, 0.12, 4, 8),
      head: new THREE.SphereGeometry(0.25, 12, 10),
      hair: new THREE.SphereGeometry(0.265, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
      upperArm: new THREE.CapsuleGeometry(0.095, 0.26, 4, 8),
      forearm: new THREE.CapsuleGeometry(0.075, 0.26, 4, 8),
      elbowJoint: new THREE.SphereGeometry(0.085, 6, 6),
      hand: new THREE.SphereGeometry(0.09, 8, 6),
      thigh: new THREE.CapsuleGeometry(0.145, 0.30, 4, 8),
      kneeJoint: new THREE.SphereGeometry(0.115, 6, 6),
      shin: new THREE.CapsuleGeometry(0.10, 0.34, 4, 8),
      cleat,
      collar: (() => {
        const tg = new THREE.TorusGeometry(0.18, 0.042, 6, 12);
        tg.rotateX(Math.PI / 2);
        return tg;
      })(),
      chestBand: new THREE.CylinderGeometry(0.37, 0.33, 0.14, 12),
      verticalStripe: new THREE.BoxGeometry(0.14, 0.62, 0.49),
      sleeveBand: (() => {
        const sb = new THREE.TorusGeometry(0.1, 0.022, 5, 10);
        sb.rotateX(Math.PI / 2);
        return sb;
      })(),
      sockCuff: (() => {
        const sc = new THREE.TorusGeometry(0.108, 0.025, 5, 10);
        sc.rotateX(Math.PI / 2);
        return sc;
      })(),
      cleatTrim: new THREE.BoxGeometry(0.17, 0.07, 0.19),
      badge: new THREE.CircleGeometry(0.45, 22),
      shadowDisc,
      ring,
      arrow,
      card: new THREE.BoxGeometry(0.24, 0.34, 0.05),
      hitbox: new THREE.CylinderGeometry(2.05, 2.05, 3.6, 8),
    },
    shadowTex,
    shadowMat: new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    }),
    cleatMat: new THREE.MeshStandardMaterial({ color: '#0B111A', roughness: 0.38, metalness: 0.14 }),
    cleatTrimMat: new THREE.MeshStandardMaterial({
      color: '#F8FAFC',
      roughness: 0.35,
      emissive: '#38BDF8',
      emissiveIntensity: 0.12,
    }),
    gloveMat: new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.45, metalness: 0.0 }),
    cardMat: new THREE.MeshBasicMaterial({ color: '#FACC15' }),
    hitboxMat: new THREE.MeshBasicMaterial({ visible: false }),
    skinMats: SKIN_TONES.map(
      (hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.65 })
    ),
    hairMats: HAIR_COLORS.map(
      (hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.9 })
    ),
  };

  return sharedResources;
}

export function getSharedShadowMaterial(): THREE.MeshBasicMaterial {
  return getSharedResources().shadowMat;
}

function isLightHex(hex: string): boolean {
  const c = new THREE.Color(hex);
  return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b > 0.62;
}

const sharedBadgeTexCache = new Map<string, THREE.CanvasTexture>();

function getCachedBadgeTexture(
  shirtNumber: number,
  jerseyColor: string,
  trimColor: string,
  isLight: boolean
): THREE.CanvasTexture {
  const key = `${shirtNumber}_${jerseyColor}_${trimColor}_${isLight ? 'L' : 'D'}`;
  let tex = sharedBadgeTexCache.get(key);
  if (!tex) {
    tex = createRoundBadgeTexture(shirtNumber, jerseyColor, trimColor, isLight);
    sharedBadgeTexCache.set(key, tex);
  }
  return tex;
}

/**
 * Creates a natural, athletic 3D footballer using CapsuleGeometry & SphereGeometry
 * with zero box/robot silhouettes, counter-rhythm knee & elbow bends, soft oval ground
 * shadow disc (no shadowMap cost!), and a tiny semi-transparent round shirt badge.
 */
export function createPlayerRig(
  playerIndex: number,
  playerId: string,
  shirtNumber: number,
  primaryHex: string,
  secondaryHex: string,
  isGK: boolean,
  isHome: boolean
): PlayerRig {
  const res = getSharedResources();
  const g = res.geos;

  const root = new THREE.Group();
  root.scale.setScalar(1.38);

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const chestGroup = new THREE.Group();
  chestGroup.position.y = 1.05; // pivots forward smoothly when running/breathing!
  bodyGroup.add(chestGroup);

  const jerseyColor = isGK ? (isHome ? '#F59E0B' : '#06B6D4') : primaryHex;
  const trimColor = isGK ? '#0B111A' : secondaryHex;
  const shortsColor = isGK ? '#111827' : isLightHex(primaryHex) ? '#1E293B' : secondaryHex;
  const sockColor = isGK ? (isHome ? '#F59E0B' : '#06B6D4') : primaryHex;

  const skinMat = res.skinMats[playerIndex % res.skinMats.length];
  const hairMat = res.hairMats[(playerIndex * 3) % res.hairMats.length];

  const torsoMat = new THREE.MeshStandardMaterial({
    color: jerseyColor,
    roughness: 0.52,
    metalness: 0.08,
    emissive: new THREE.Color(jerseyColor),
    emissiveIntensity: 0.08,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.54, metalness: 0.04 });
  const shortsMat = new THREE.MeshStandardMaterial({ color: shortsColor, roughness: 0.64 });
  const sockMat = new THREE.MeshStandardMaterial({ color: sockColor, roughness: 0.68 });

  const badgeTex = getCachedBadgeTexture(shirtNumber, jerseyColor, trimColor, isLightHex(jerseyColor));
  const badgeMat = new THREE.MeshBasicMaterial({
    map: badgeTex,
    transparent: true,
    depthWrite: false,
  });

  // --- Sculpted Athletic Torso (wider rounded shoulders, tapered waist) ---
  const waistMesh = new THREE.Mesh(g.waist, torsoMat);
  waistMesh.position.set(0, 0.24, 0);
  waistMesh.scale.set(0.95, 1, 0.68);
  chestGroup.add(waistMesh);

  const upperChest = new THREE.Mesh(g.upperChest, torsoMat);
  upperChest.position.set(0, 0.56, 0.01);
  upperChest.scale.set(1.18, 0.96, 0.68);
  chestGroup.add(upperChest);

  // Rounded athletic shoulders
  const leftShoulderCap = new THREE.Mesh(g.shoulders, torsoMat);
  leftShoulderCap.position.set(-0.37, 0.73, 0);
  leftShoulderCap.scale.set(0.68, 0.6, 0.65);
  const rightShoulderCap = new THREE.Mesh(g.shoulders, torsoMat);
  rightShoulderCap.position.set(0.37, 0.73, 0);
  rightShoulderCap.scale.set(0.68, 0.6, 0.65);
  chestGroup.add(leftShoulderCap, rightShoulderCap);

  // Crisp jersey collar & chest accent stripe for clear broadcast silhouette
  const collarRing = new THREE.Mesh(g.collar, trimMat);
  collarRing.position.set(0, 0.84, 0.01);
  chestGroup.add(collarRing);

  const chestBand = new THREE.Mesh(g.chestBand, trimMat);
  chestBand.position.set(0, 0.56, 0.01);
  chestBand.scale.set(1.08, 1.0, 0.65);
  chestGroup.add(chestBand);

  const verticalStripe = new THREE.Mesh(g.verticalStripe, trimMat);
  verticalStripe.position.set(0, 0.45, 0.01);
  chestGroup.add(verticalStripe);

  // Crisp high-contrast circular shirt number badge on upper back (and subtle front)
  const backBadge = new THREE.Mesh(g.badge, badgeMat);
  backBadge.position.set(0, 0.58, -0.26);
  backBadge.rotation.y = Math.PI;
  chestGroup.add(backBadge);

  const frontBadge = new THREE.Mesh(g.badge, badgeMat);
  frontBadge.position.set(0, 0.56, 0.27);
  frontBadge.scale.setScalar(0.58);
  chestGroup.add(frontBadge);

  // Neck + Head + Hair
  const neck = new THREE.Mesh(g.neck, skinMat);
  neck.position.set(0, 0.88, 0.02);
  chestGroup.add(neck);

  const head = new THREE.Mesh(g.head, skinMat);
  head.position.set(0, 1.15, 0.03);
  chestGroup.add(head);

  const hair = new THREE.Mesh(g.hair, hairMat);
  hair.position.set(0, 1.19, 0.01);
  hair.rotation.x = -0.2;
  chestGroup.add(hair);

  // Pelvis / shorts base
  const pelvis = new THREE.Mesh(g.pelvis, shortsMat);
  pelvis.position.set(0, 1.0, 0);
  pelvis.scale.set(1.12, 0.78, 0.82);
  bodyGroup.add(pelvis);

  // --- Articulated Arms (Shoulder -> Upper Arm -> Elbow -> Forearm -> Hand/GK Glove) ---
  const buildArm = (xSign: number) => {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.position.set(xSign * 0.44, 0.72, 0);

    const upperArm = new THREE.Mesh(g.upperArm, torsoMat);
    upperArm.position.y = -0.18;
    shoulderPivot.add(upperArm);

    const sleeveTrim = new THREE.Mesh(g.sleeveBand, trimMat);
    sleeveTrim.position.y = -0.3;
    shoulderPivot.add(sleeveTrim);

    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(0, -0.36, 0);

    const elbow = new THREE.Mesh(g.elbowJoint, skinMat);
    elbowPivot.add(elbow);

    const forearm = new THREE.Mesh(g.forearm, skinMat);
    forearm.position.y = -0.18;
    elbowPivot.add(forearm);

    const hand = new THREE.Mesh(g.hand, isGK ? res.gloveMat : skinMat);
    hand.position.y = -0.38;
    if (isGK) hand.scale.setScalar(1.45);
    elbowPivot.add(hand);

    shoulderPivot.add(elbowPivot);
    return { shoulderPivot, elbowPivot };
  };
  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  chestGroup.add(leftArm.shoulderPivot, rightArm.shoulderPivot);

  // --- Articulated Legs (Hip -> Thigh -> Knee -> Shin/Sock -> Rounded Cleat) ---
  const buildLeg = (xSign: number) => {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(xSign * 0.175, 0.94, 0);

    const thigh = new THREE.Mesh(g.thigh, shortsMat);
    thigh.position.y = -0.22;
    hipPivot.add(thigh);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.44, 0);

    const knee = new THREE.Mesh(g.kneeJoint, skinMat);
    kneePivot.add(knee);

    const shin = new THREE.Mesh(g.shin, sockMat);
    shin.position.y = -0.22;
    kneePivot.add(shin);

    const sockCuff = new THREE.Mesh(g.sockCuff, trimMat);
    sockCuff.position.set(0, -0.08, 0);
    kneePivot.add(sockCuff);

    const cleat = new THREE.Mesh(g.cleat, res.cleatMat);
    cleat.position.set(0, -0.44, 0.09);
    kneePivot.add(cleat);

    const cleatHighlight = new THREE.Mesh(g.cleatTrim, res.cleatTrimMat);
    cleatHighlight.position.set(0, -0.41, 0.16);
    kneePivot.add(cleatHighlight);

    hipPivot.add(kneePivot);
    return { hipPivot, kneePivot };
  };
  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  bodyGroup.add(leftLeg.hipPivot, rightLeg.hipPivot);

  // --- Lightweight Ground Oval Shadow Disc (offset dynamically by sun/floodlight angle!) ---
  const shadowDisc = new THREE.Mesh(g.shadowDisc, res.shadowMat);
  shadowDisc.position.set(-0.35, 0.025, 0.25);
  root.add(shadowDisc);

  // Selection / Carrier / Counterpart Ring + Running Direction Arrow resting on ground
  const selectionMat = new THREE.MeshBasicMaterial({
    color: '#FACC15',
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  const selectionRing = new THREE.Mesh(g.ring, selectionMat);
  selectionRing.position.y = 0.048;
  selectionRing.visible = false;
  root.add(selectionRing);

  const directionArrow = new THREE.Mesh(g.arrow, selectionMat);
  directionArrow.position.y = 0.05;
  directionArrow.visible = false;
  root.add(directionArrow);

  // Yellow card indicator pip above right shoulder
  const yellowCardPip = new THREE.Mesh(g.card, res.cardMat);
  yellowCardPip.position.set(0.55, 2.55, 0);
  yellowCardPip.visible = false;
  root.add(yellowCardPip);

  // Invisible Raycaster hitbox for smooth mouse/touch drag-and-drop
  const hitbox = new THREE.Mesh(g.hitbox, res.hitboxMat);
  hitbox.position.y = 1.65;
  hitbox.userData.playerId = playerId;
  root.add(hitbox);

  const kitKey = `${shirtNumber}_${jerseyColor}_${trimColor}_${isGK ? 'gk' : 'out'}`;

  const dispose = () => {
    badgeMat.dispose();
    torsoMat.dispose();
    trimMat.dispose();
    shortsMat.dispose();
    sockMat.dispose();
    selectionMat.dispose();
  };

  return {
    root,
    bodyGroup,
    chestGroup,
    torsoMat,
    trimMat,
    shortsMat,
    sockMat,
    badgeMat,
    leftShoulderPivot: leftArm.shoulderPivot,
    leftElbowPivot: leftArm.elbowPivot,
    rightShoulderPivot: rightArm.shoulderPivot,
    rightElbowPivot: rightArm.elbowPivot,
    leftHipPivot: leftLeg.hipPivot,
    leftKneePivot: leftLeg.kneePivot,
    rightHipPivot: rightLeg.hipPivot,
    rightKneePivot: rightLeg.kneePivot,
    shadowDisc,
    selectionRing,
    directionArrow,
    selectionMat,
    yellowCardPip,
    hitbox,
    swingPhase: playerIndex * 1.15,
    shirtNumber,
    kitKey,
    dispose,
  };
}

export function updatePlayerRigKit(
  rig: PlayerRig,
  playerId: string,
  shirtNumber: number,
  primaryHex: string,
  secondaryHex: string,
  isGK: boolean,
  isHome: boolean
) {
  rig.hitbox.userData.playerId = playerId;
  const jerseyColor = isGK ? (isHome ? '#F59E0B' : '#06B6D4') : primaryHex;
  const trimColor = isGK ? '#0B111A' : secondaryHex;
  const key = `${shirtNumber}_${jerseyColor}_${trimColor}_${isGK ? 'gk' : 'out'}`;
  if (rig.kitKey === key) return;

  rig.kitKey = key;
  rig.shirtNumber = shirtNumber;
  const shortsColor = isGK ? '#111827' : isLightHex(primaryHex) ? '#1E293B' : secondaryHex;
  const sockColor = isGK ? (isHome ? '#F59E0B' : '#06B6D4') : primaryHex;

  rig.torsoMat.color.set(jerseyColor);
  rig.torsoMat.emissive.set(jerseyColor);
  rig.trimMat.color.set(trimColor);
  rig.shortsMat.color.set(shortsColor);
  rig.sockMat.color.set(sockColor);

  rig.badgeMat.map = getCachedBadgeTexture(shirtNumber, jerseyColor, trimColor, isLightHex(jerseyColor));
  rig.badgeMat.needsUpdate = true;
}

/**
 * Natural human running gait: slight forward lean, counter-rhythm knee & elbow bends,
 * joyful celebration hops, and subtle breathing while standing idle.
 */
export function updatePlayerRigPose(
  rig: PlayerRig,
  speed: number,
  dt: number,
  elapsed: number,
  isCelebrating: boolean,
  facingAngleRad: number | null,
  shadowOffsetX: number,
  shadowOffsetZ: number,
  diveAmount = 0,
  diveDir = 1,
  kickAmount = 0,
  isCarrier = false,
  turnRate = 0,
  headAmount = 0,
  tackleAmount = 0
) {
  if (facingAngleRad !== null && Number.isFinite(facingAngleRad)) {
    const rawDiff = facingAngleRad - rig.root.rotation.y;
    const diff = Math.atan2(Math.sin(rawDiff), Math.cos(rawDiff));
    rig.root.rotation.y += diff * Math.min(1, dt * 13);
  }

  // Keep shadow disc offset in world-consistent sun/floodlight direction
  const cosY = Math.cos(-rig.root.rotation.y);
  const sinY = Math.sin(-rig.root.rotation.y);
  rig.shadowDisc.position.x = shadowOffsetX * cosY - shadowOffsetZ * sinY;
  rig.shadowDisc.position.z = shadowOffsetX * sinY + shadowOffsetZ * cosY;

  // Goalkeeper dramatic full-stretch plonjon dive toward the ball corner!
  if (diveAmount > 0.01) {
    const arc = Math.sin(diveAmount * Math.PI);
    rig.bodyGroup.rotation.x = 0;
    rig.bodyGroup.rotation.z = diveDir * arc * 1.48;
    rig.bodyGroup.rotation.y = diveDir * arc * 0.18;
    rig.bodyGroup.position.y = arc * 0.96;
    rig.bodyGroup.position.x = -diveDir * arc * 1.15;
    rig.chestGroup.rotation.x = 0.14 * arc;
    rig.leftShoulderPivot.rotation.x = -2.95 * arc;
    rig.rightShoulderPivot.rotation.x = -2.95 * arc;
    rig.leftShoulderPivot.rotation.z = -0.22 * arc;
    rig.rightShoulderPivot.rotation.z = 0.22 * arc;
    rig.leftElbowPivot.rotation.x = -0.08;
    rig.rightElbowPivot.rotation.x = -0.08;
    rig.leftHipPivot.rotation.x = 0.28 * arc;
    rig.rightHipPivot.rotation.x = -0.22 * arc;
    rig.leftKneePivot.rotation.x = 0.34 * arc;
    rig.rightKneePivot.rotation.x = 0.26 * arc;
    return;
  }

  // Defender timed sliding tackle lunge low along the turf
  if (tackleAmount > 0.02) {
    const prog = 1 - tackleAmount; // 0 -> 1
    const arc = Math.sin(Math.min(1, prog) * Math.PI);
    rig.bodyGroup.position.y = 0.22 * arc;
    rig.bodyGroup.position.x = 0;
    rig.bodyGroup.rotation.x = -1.04 * arc;
    rig.bodyGroup.rotation.z = 0.28 * arc;
    rig.bodyGroup.rotation.y = 0.22 * arc;
    rig.chestGroup.rotation.x = 0.26 * arc;
    rig.chestGroup.rotation.y = -0.2 * arc;
    rig.rightHipPivot.rotation.x = -1.36 * arc;
    rig.rightKneePivot.rotation.x = 0.06;
    rig.leftHipPivot.rotation.x = 0.34 * arc;
    rig.leftKneePivot.rotation.x = 1.25 * arc;
    rig.leftShoulderPivot.rotation.x = 0.4 * arc;
    rig.rightShoulderPivot.rotation.x = -0.35 * arc;
    rig.leftShoulderPivot.rotation.z = -0.78 * arc;
    rig.rightShoulderPivot.rotation.z = 0.78 * arc;
    rig.leftElbowPivot.rotation.x = -0.3;
    rig.rightElbowPivot.rotation.x = -0.3;
    return;
  }

  // In-box athletic header leap & forward snap!
  if (headAmount > 0.02) {
    const prog = 1 - headAmount; // 0 -> 1
    const jumpArc = Math.sin(prog * Math.PI);
    const snap =
      prog < 0.38
        ? -THREE.MathUtils.smoothstep(prog, 0, 0.38) * 0.36 // arch back
        : -0.36 + THREE.MathUtils.smoothstep(prog, 0.38, 0.72) * 0.88; // snap head forward
    rig.bodyGroup.position.y = jumpArc * 1.18;
    rig.bodyGroup.rotation.x = 0;
    rig.bodyGroup.rotation.z = 0.06 * snap;
    rig.bodyGroup.rotation.y = 0;
    rig.bodyGroup.position.x = 0;
    rig.chestGroup.rotation.x = snap;
    rig.chestGroup.rotation.y = 0;
    rig.leftShoulderPivot.rotation.x = -0.6 * jumpArc;
    rig.rightShoulderPivot.rotation.x = -0.6 * jumpArc;
    rig.leftShoulderPivot.rotation.z = -0.82 * jumpArc;
    rig.rightShoulderPivot.rotation.z = 0.82 * jumpArc;
    rig.leftElbowPivot.rotation.x = -0.55;
    rig.rightElbowPivot.rotation.x = -0.55;
    rig.leftHipPivot.rotation.x = 0.32 * jumpArc;
    rig.rightHipPivot.rotation.x = 0.32 * jumpArc;
    rig.leftKneePivot.rotation.x = 0.72 * jumpArc;
    rig.rightKneePivot.rotation.x = 0.72 * jumpArc;
    return;
  }

  if (isCelebrating) {
    const hop = Math.max(0, Math.sin(elapsed * 12 + rig.swingPhase)) * 0.48;
    rig.bodyGroup.position.y = hop;
    rig.bodyGroup.rotation.x = 0;
    rig.bodyGroup.rotation.z = 0;
    rig.bodyGroup.rotation.y = Math.sin(elapsed * 6 + rig.swingPhase) * 0.14;
    rig.bodyGroup.position.x = 0;
    rig.chestGroup.rotation.x = 0.05;
    rig.leftShoulderPivot.rotation.x = -2.5 + Math.sin(elapsed * 9) * 0.16;
    rig.rightShoulderPivot.rotation.x = -2.5 - Math.sin(elapsed * 9) * 0.16;
    rig.leftElbowPivot.rotation.x = -0.35;
    rig.rightElbowPivot.rotation.x = -0.35;
    rig.leftHipPivot.rotation.x = Math.sin(elapsed * 10) * 0.25;
    rig.rightHipPivot.rotation.x = -Math.sin(elapsed * 10) * 0.25;
    rig.leftKneePivot.rotation.x = 0.25;
    rig.rightKneePivot.rotation.x = 0.25;
    return;
  }

  // Distinct pass/shot body turn + powerful kicking leg whip & follow-through
  if (kickAmount > 0.02) {
    const prog = 1 - kickAmount; // 0 -> 1
    const kickSwing =
      prog < 0.26
        ? -THREE.MathUtils.smoothstep(prog, 0, 0.26) * 0.82
        : prog < 0.66
          ? -0.82 + THREE.MathUtils.smoothstep(prog, 0.26, 0.66) * 2.18
          : 1.36 * (1 - THREE.MathUtils.smoothstep(prog, 0.66, 1.0));
    const snapPower = Math.max(0, kickSwing);
    const bodyTwist =
      prog < 0.3
        ? 0.24 * THREE.MathUtils.smoothstep(prog, 0, 0.3)
        : 0.24 - 0.66 * THREE.MathUtils.smoothstep(prog, 0.3, 0.8);
    rig.bodyGroup.rotation.x = 0;
    rig.bodyGroup.rotation.y = bodyTwist * 0.65;
    rig.chestGroup.rotation.x = 0.3 * snapPower - 0.08 * Math.max(0, -kickSwing);
    rig.chestGroup.rotation.y = bodyTwist;
    rig.rightHipPivot.rotation.x = -kickSwing;
    rig.rightKneePivot.rotation.x = prog < 0.4 ? 0.85 * (1 - prog * 1.9) : 0.14 * (1 - snapPower * 0.5);
    rig.leftHipPivot.rotation.x = 0.38 * snapPower;
    rig.leftKneePivot.rotation.x = 0.22;
    rig.leftShoulderPivot.rotation.x = -0.85 * snapPower;
    rig.rightShoulderPivot.rotation.x = 0.72 * snapPower;
    rig.leftShoulderPivot.rotation.z = -0.32 * snapPower;
    rig.rightShoulderPivot.rotation.z = 0.32 * snapPower;
    rig.bodyGroup.position.y = 0.12 * snapPower;
    rig.bodyGroup.rotation.z = -0.14 * kickSwing;
    return;
  }

  // Smoothly return dive/kick/tackle offsets; sharpen foot dribble cadence for ball carrier
  const runFactor = THREE.MathUtils.clamp(speed / 8.5, 0, 1.45);
  if (runFactor > 0.06 || isCarrier) {
    const activeFactor = Math.max(isCarrier ? 0.52 : 0, runFactor);
    rig.swingPhase += dt * (isCarrier ? 7.2 + activeFactor * 8.2 : 4.8 + activeFactor * 8.6);
    const phase = rig.swingPhase;
    const amp = Math.min(1.25, 0.36 + activeFactor * 0.74);
    const stride = Math.sin(phase) * (isCarrier ? 0.82 : 0.76) * amp;

    // Distinct ball-touch dribble foot cadence when carrying ball
    const dribbleTap = isCarrier ? Math.max(0, Math.sin(phase * 1.5)) * 0.28 : 0;
    rig.leftHipPivot.rotation.x = -stride;
    rig.rightHipPivot.rotation.x = stride + dribbleTap;
    rig.leftKneePivot.rotation.x = Math.max(0.08, Math.sin(phase + 0.8) * 1.0 * Math.min(1.15, amp));
    rig.rightKneePivot.rotation.x = Math.max(0.08, Math.sin(phase + Math.PI + 0.8) * 1.0 * Math.min(1.15, amp) + dribbleTap * 0.65);

    // Counter-rhythm arms with wider balance when dribbling
    rig.leftShoulderPivot.rotation.x = stride * 0.9;
    rig.rightShoulderPivot.rotation.x = -stride * 0.9;
    rig.leftShoulderPivot.rotation.z = THREE.MathUtils.lerp(rig.leftShoulderPivot.rotation.z, isCarrier ? -0.22 : -0.06, Math.min(1, dt * 8));
    rig.rightShoulderPivot.rotation.z = THREE.MathUtils.lerp(rig.rightShoulderPivot.rotation.z, isCarrier ? 0.22 : 0.06, Math.min(1, dt * 8));
    rig.leftElbowPivot.rotation.x = -0.6 - Math.max(0, -stride) * 0.8;
    rig.rightElbowPivot.rotation.x = -0.6 - Math.max(0, stride) * 0.8;

    // Crisp shoulder feint & upper-body turn on direction changes
    const feintLean = isCarrier
      ? THREE.MathUtils.clamp(-turnRate * 0.09, -0.25, 0.25) + Math.sin(elapsed * 8.5 + rig.swingPhase * 0.4) * 0.07
      : THREE.MathUtils.clamp(-turnRate * 0.04, -0.12, 0.12);
    const targetChestYaw = isCarrier
      ? Math.sin(phase) * 0.17 * amp + THREE.MathUtils.clamp(turnRate * 0.12, -0.26, 0.26)
      : Math.sin(phase) * 0.11 * amp + THREE.MathUtils.clamp(turnRate * 0.06, -0.14, 0.14);

    const smoothK = 1 - Math.exp(-13 * dt);
    rig.bodyGroup.rotation.x *= 1 - smoothK;
    rig.bodyGroup.rotation.z = THREE.MathUtils.lerp(rig.bodyGroup.rotation.z, feintLean, smoothK);
    rig.bodyGroup.rotation.y = THREE.MathUtils.lerp(rig.bodyGroup.rotation.y, -targetChestYaw * 0.4, smoothK);
    rig.bodyGroup.position.x *= 1 - smoothK;
    rig.chestGroup.rotation.x = THREE.MathUtils.lerp(rig.chestGroup.rotation.x, 0.21 * Math.min(1.15, amp), smoothK);
    rig.chestGroup.rotation.y = THREE.MathUtils.lerp(rig.chestGroup.rotation.y, targetChestYaw, smoothK);
    rig.bodyGroup.position.y = Math.abs(Math.cos(phase)) * 0.14 * Math.min(1.1, amp);
  } else {
    // Gentle athletic idle breathing stance
    const settle = Math.min(1, dt * 7);
    rig.leftHipPivot.rotation.x *= 1 - settle;
    rig.rightHipPivot.rotation.x *= 1 - settle;
    rig.leftKneePivot.rotation.x = THREE.MathUtils.lerp(rig.leftKneePivot.rotation.x, 0.06, settle);
    rig.rightKneePivot.rotation.x = THREE.MathUtils.lerp(rig.rightKneePivot.rotation.x, 0.06, settle);
    rig.leftShoulderPivot.rotation.x *= 1 - settle;
    rig.rightShoulderPivot.rotation.x *= 1 - settle;
    rig.leftShoulderPivot.rotation.z *= 1 - settle;
    rig.rightShoulderPivot.rotation.z *= 1 - settle;
    rig.leftElbowPivot.rotation.x = THREE.MathUtils.lerp(rig.leftElbowPivot.rotation.x, -0.22, settle);
    rig.rightElbowPivot.rotation.x = THREE.MathUtils.lerp(rig.rightElbowPivot.rotation.x, -0.22, settle);
    rig.chestGroup.rotation.x = THREE.MathUtils.lerp(rig.chestGroup.rotation.x, 0.03, settle);
    rig.chestGroup.rotation.y *= 1 - settle;
    rig.bodyGroup.rotation.x *= 1 - settle;
    rig.bodyGroup.rotation.y *= 1 - settle;
    rig.bodyGroup.rotation.z *= 1 - settle;
    rig.bodyGroup.position.x *= 1 - settle;

    const breath = Math.sin(elapsed * 2.2 + rig.swingPhase);
    rig.chestGroup.position.y = 1.05 + breath * 0.018;
    rig.bodyGroup.position.y = 0;
  }
}
