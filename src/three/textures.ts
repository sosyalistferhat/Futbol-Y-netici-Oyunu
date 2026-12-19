import * as THREE from 'three';
import { StadiumBannerSlide } from '../utils/stadiumBanners';

export const PITCH_LEN = 105;
export const PITCH_WID = 68;
export const GOAL_WIDTH = 9.6; // slightly enlarged from 7.32m for crisp broadcast readability
export const GOAL_HEIGHT = 3.2;
export const GOAL_DEPTH = 2.6;
export const BALL_RADIUS = 0.42; // readable at broadcast distance

export function normToWorldX(nx: number): number {
  return (nx - 0.5) * PITCH_LEN;
}

export function normToWorldZ(ny: number): number {
  return (ny - 0.5) * PITCH_WID;
}

export function worldToNorm(x: number, z: number): { nx: number; ny: number } {
  return {
    nx: THREE.MathUtils.clamp(x / PITCH_LEN + 0.5, 0.03, 0.97),
    ny: THREE.MathUtils.clamp(z / PITCH_WID + 0.5, 0.04, 0.96),
  };
}

/**
 * Generates crisp procedural striped grass with regulation white pitch markings.
 */
export function createPitchTexture(
  variant: 'day' | 'night' | 'rain',
  maxAnisotropy: number
): THREE.CanvasTexture {
  const W = 2048;
  const H = 1322;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Rich high-contrast alternating mowed turf stripes (single pre-rendered CanvasTexture!)
  const baseA = variant === 'rain' ? '#157040' : variant === 'night' ? '#1E8E52' : '#28A75E';
  const baseB = variant === 'rain' ? '#0B3E24' : variant === 'night' ? '#105430' : '#146937';

  // Margin around touchlines matches pitch mesh UV 1:1
  const padX = Math.round(W * 0.035);
  const padY = Math.round(H * 0.05);
  const fieldW = W - padX * 2;
  const fieldH = H - padY * 2;

  ctx.fillStyle = baseB;
  ctx.fillRect(0, 0, W, H);

  // 18 mowed turf stripes with natural sun/floodlight gradient shading & feathered transitions
  const stripes = 18;
  const stripeW = fieldW / stripes;
  for (let i = 0; i < stripes; i++) {
    const x0 = padX + i * stripeW;
    const isLight = i % 2 === 0;
    const sGrad = ctx.createLinearGradient(x0, padY, x0, padY + fieldH);
    if (isLight) {
      sGrad.addColorStop(0, variant === 'rain' ? '#136539' : variant === 'night' ? '#1A8049' : '#239B56');
      sGrad.addColorStop(0.5, baseA);
      sGrad.addColorStop(1, variant === 'rain' ? '#125E35' : variant === 'night' ? '#187945' : '#219250');
    } else {
      sGrad.addColorStop(0, variant === 'rain' ? '#093720' : variant === 'night' ? '#0D4B2B' : '#115E31');
      sGrad.addColorStop(0.5, baseB);
      sGrad.addColorStop(1, variant === 'rain' ? '#08331D' : variant === 'night' ? '#0C4628' : '#10572D');
    }
    ctx.fillStyle = sGrad;
    ctx.fillRect(x0, padY, Math.ceil(stripeW) + 1, fieldH);

    // Subtle soft mower feather along stripe edge
    ctx.fillStyle = isLight ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect(x0, padY, 3, fieldH);
  }

  // Subtle horizontal cross-cut stadium sheen bands for authentic broadcast depth
  const hBands = 10;
  const bandH = fieldH / hBands;
  for (let j = 0; j < hBands; j++) {
    ctx.fillStyle = j % 2 === 0 ? 'rgba(255,255,255,0.024)' : 'rgba(0,0,0,0.024)';
    ctx.fillRect(padX, padY + j * bandH, fieldW, bandH);
  }

  // Fine organic grass blade micro-texture (deterministic pseudo-random)
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  for (let i = 0; i < 9000; i++) {
    const gx = rand() * W;
    const gy = rand() * H;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(gx, gy, 2, 3);
  }

  // Realistic worn turf in goal mouths, six-yard areas & center kickoff circle
  const wear = (cx: number, cy: number, rx: number, ry: number, alpha = 0.16) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / Math.max(1, rx));
    const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, rx);
    grad.addColorStop(0, `rgba(138, 114, 66, ${alpha})`);
    grad.addColorStop(0.55, `rgba(126, 108, 64, ${alpha * 0.55})`);
    grad.addColorStop(1, 'rgba(126, 108, 64, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  wear(padX + fieldW * 0.038, padY + fieldH * 0.5, fieldW * 0.048, fieldH * 0.125, 0.22);
  wear(padX + fieldW * 0.962, padY + fieldH * 0.5, fieldW * 0.048, fieldH * 0.125, 0.22);
  wear(padX + fieldW * 0.5, padY + fieldH * 0.5, fieldW * 0.055, fieldH * 0.088, 0.14);

  // Subtle wet sheen patches on rainy pitch
  if (variant === 'rain') {
    for (let p = 0; p < 14; p++) {
      const px = padX + rand() * fieldW;
      const py = padY + rand() * fieldH;
      const pr = 55 + rand() * 95;
      const pg = ctx.createRadialGradient(px, py, 2, px, py, pr);
      pg.addColorStop(0, 'rgba(186, 230, 253, 0.1)');
      pg.addColorStop(1, 'rgba(186, 230, 253, 0)');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.ellipse(px, py, pr * 1.4, pr * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Crisp bright chalk-white pitch markings
  const lineAlpha = variant === 'rain' ? 0.94 : 1.0;
  ctx.strokeStyle = `rgba(255, 255, 255, ${lineAlpha})`;
  ctx.fillStyle = `rgba(255, 255, 255, ${lineAlpha})`;
  ctx.lineWidth = Math.max(8, Math.round(W * 0.0048));

  // Outer boundary rectangle
  ctx.strokeRect(padX, padY, fieldW, fieldH);

  // Halfway line
  ctx.beginPath();
  ctx.moveTo(padX + fieldW / 2, padY);
  ctx.lineTo(padX + fieldW / 2, padY + fieldH);
  ctx.stroke();

  // Center circle (true metric radius 9.15m)
  const pxPerMeterX = fieldW / PITCH_LEN;
  const pxPerMeterY = fieldH / PITCH_WID;
  const centerR = 9.15 * pxPerMeterX;
  ctx.beginPath();
  ctx.arc(padX + fieldW / 2, padY + fieldH / 2, centerR, 0, Math.PI * 2);
  ctx.stroke();

  // Center spot
  ctx.beginPath();
  ctx.arc(padX + fieldW / 2, padY + fieldH / 2, 7, 0, Math.PI * 2);
  ctx.fill();

  // Left & Right penalty areas (16.5m x 40.32m) and 6-yard boxes (5.5m x 18.32m)
  const penW = 16.5 * pxPerMeterX;
  const penH = 40.32 * pxPerMeterY;
  const penY = padY + (fieldH - penH) / 2;

  const sixW = 5.5 * pxPerMeterX;
  const sixH = 18.32 * pxPerMeterY;
  const sixY = padY + (fieldH - sixH) / 2;

  const penSpotDist = 11 * pxPerMeterX;

  // Left
  ctx.strokeRect(padX, penY, penW, penH);
  ctx.strokeRect(padX, sixY, sixW, sixH);
  ctx.beginPath();
  ctx.arc(padX + penSpotDist, padY + fieldH / 2, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(padX + penSpotDist, padY + fieldH / 2, centerR, -0.64, 0.64);
  ctx.stroke();

  // Right
  ctx.strokeRect(padX + fieldW - penW, penY, penW, penH);
  ctx.strokeRect(padX + fieldW - sixW, sixY, sixW, sixH);
  ctx.beginPath();
  ctx.arc(padX + fieldW - penSpotDist, padY + fieldH / 2, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(padX + fieldW - penSpotDist, padY + fieldH / 2, centerR, Math.PI - 0.64, Math.PI + 0.64);
  ctx.stroke();

  // Subtle worn grass patches near penalty spots, goal mouths, and center spot
  wear(padX + fieldW * 0.105, padY + fieldH * 0.5, fieldW * 0.032, fieldH * 0.065);
  wear(padX + fieldW * 0.895, padY + fieldH * 0.5, fieldW * 0.032, fieldH * 0.065);
  wear(padX + fieldW * 0.5, padY + fieldH * 0.5, fieldW * 0.035, fieldH * 0.055);

  // Corner arcs
  const cR = 1.6 * pxPerMeterX;
  const corners: Array<[number, number, number, number]> = [
    [padX, padY, 0, Math.PI / 2],
    [padX + fieldW, padY, Math.PI / 2, Math.PI],
    [padX + fieldW, padY + fieldH, Math.PI, Math.PI * 1.5],
    [padX, padY + fieldH, Math.PI * 1.5, Math.PI * 2],
  ];
  corners.forEach(([cx, cy, a0, a1]) => {
    ctx.beginPath();
    ctx.arc(cx, cy, cR, a0, a1);
    ctx.stroke();
  });

  // Subtle turf blade speckling over chalk lines so markings blend organically into the pitch
  for (let i = 0; i < 650; i++) {
    const lx = padX + (rand() < 0.25 ? (rand() < 0.5 ? rand() * 8 : fieldW - rand() * 8) : rand() * fieldW);
    const ly = padY + (rand() < 0.5 ? rand() * 6 : fieldH - rand() * 6);
    ctx.fillStyle = rand() > 0.5 ? 'rgba(20, 82, 46, 0.26)' : 'rgba(15, 68, 38, 0.2)';
    ctx.fillRect(lx, ly, 3, 2);
  }

  // Technical area dashed white lines + fourth official standing line along far touchline
  const techZ = padY - 14;
  ctx.save();
  ctx.lineWidth = 4;
  ctx.setLineDash([12, 10]);
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.72)';
  ctx.strokeRect(padX + fieldW * 0.34, techZ - 16, fieldW * 0.11, 22);
  ctx.strokeRect(padX + fieldW * 0.55, techZ - 16, fieldW * 0.11, 22);
  ctx.setLineDash([]);
  // Fourth official center mark
  ctx.beginPath();
  ctx.moveTo(padX + fieldW * 0.495, techZ + 2);
  ctx.lineTo(padX + fieldW * 0.505, techZ + 2);
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates classic black-and-white patterned soccer ball texture.
 */
export function createBallTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, W, H);

  const drawPentagon = (cx: number, cy: number, r: number, rot = 0) => {
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = rot + (i / 5) * Math.PI * 2;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  };

  // Classic crisp pentagon patch grid across equirectangular UV
  for (let i = 0; i < 6; i++) {
    const x = (i + 0.5) * (W / 6);
    drawPentagon(x, H * 0.25, 22, -Math.PI / 2);
    drawPentagon(x + W / 12, H * 0.55, 26, Math.PI / 2);
    drawPentagon(x, H * 0.82, 20, -Math.PI / 2);
  }

  // Subtle seam lines
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 6; i++) {
    const x = i * (W / 6);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates vibrant club-colored + blue/yellow LED perimeter ad board texture.
 */
export function createLedBoardTexture(
  homePrimary: string,
  homeSecondary: string,
  clubLabel: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const W = 2048;
  const H = 128;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const segments = [
    { bgA: '#070E24', bgB: '#122252', trim: '#38BDF8', fg: '#F8FAFC', text: 'ANADOLU LİGİ CANLI' },
    { bgA: '#0A0F1E', bgB: '#1E1B4B', trim: '#818CF8', fg: '#FFFFFF', text: clubLabel.toUpperCase() },
    { bgA: '#06131E', bgB: '#0E2940', trim: '#22D3EE', fg: '#E0F2FE', text: 'PLAY ON · ARENA VIP' },
    { bgA: '#0D1322', bgB: '#1B2845', trim: '#FACC15', fg: '#FEF9C3', text: 'RESMİ YAYIN SPONSORU' },
    { bgA: '#090E1C', bgB: '#172554', trim: '#60A5FA', fg: '#FFFFFF', text: 'MENAJERLİK KULÜBÜ' },
  ];

  const segW = W / segments.length;
  segments.forEach((seg, idx) => {
    const x0 = idx * segW;
    const grad = ctx.createLinearGradient(x0, 0, x0 + segW, H);
    grad.addColorStop(0, seg.bgA);
    grad.addColorStop(0.55, seg.bgB);
    grad.addColorStop(1, seg.bgA);
    ctx.fillStyle = grad;
    ctx.fillRect(x0, 0, segW, H);

    // Subtle club tint ribbon along upper edge
    ctx.fillStyle = idx % 2 === 0 ? homePrimary : homeSecondary === '#FFFFFF' ? seg.trim : homeSecondary;
    ctx.globalAlpha = 0.28;
    ctx.fillRect(x0, 6, segW, 18);
    ctx.globalAlpha = 1;

    // Crisp dark divider & luminous accent line
    ctx.fillStyle = 'rgba(0,0,0,0.8)';
    ctx.fillRect(x0, 0, 8, H);
    ctx.fillStyle = seg.trim;
    ctx.fillRect(x0 + 8, 0, 3, H);

    // Top/bottom glowing LED strip borders
    ctx.fillStyle = seg.trim;
    ctx.fillRect(x0, 0, segW, 5);
    ctx.fillRect(x0, H - 5, segW, 5);

    ctx.fillStyle = seg.fg;
    ctx.shadowColor = seg.trim;
    ctx.shadowBlur = 10;
    ctx.font = '800 42px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(seg.text, x0 + segW / 2, H / 2 + 2);
    ctx.shadowBlur = 0;
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates high-contrast colorful supporter banners draped along upper stadium tier rails.
 */
export function createFanBannerTexture(
  homePrimary: string,
  homeSecondary: string,
  clubLabel: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const W = 2048;
  const H = 128;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const banners = [
    { bg: homePrimary, accent: homeSecondary, text: `${clubLabel.toUpperCase()} TARAFTAR GRUBU` },
    { bg: '#0F172A', accent: '#FACC15', text: 'SONUNA KADAR DESTEK' },
    { bg: homeSecondary === '#FFFFFF' ? '#1E293B' : homeSecondary, accent: homePrimary, text: 'ŞAMPİYONLUK YOLUNDA' },
    { bg: homePrimary, accent: '#FFFFFF', text: `ARMA AŞKI · ${clubLabel.toUpperCase()}` },
  ];

  const bw = W / banners.length;
  banners.forEach((b, i) => {
    const x0 = i * bw;
    ctx.fillStyle = b.bg;
    ctx.fillRect(x0, 0, bw, H);

    // Diagonal supporter sash stripe
    ctx.fillStyle = b.accent;
    ctx.beginPath();
    ctx.moveTo(x0 + 18, 0);
    ctx.lineTo(x0 + 62, 0);
    ctx.lineTo(x0 + 38, H);
    ctx.lineTo(x0 - 6, H);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(x0, 0, 8, H);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(x0, 0, bw, 5);
    ctx.fillRect(x0, H - 5, bw, 5);

    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 6;
    ctx.font = '900 40px "Inter", "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeText(b.text, x0 + bw / 2 + 12, H / 2 + 2);
    ctx.fillText(b.text, x0 + bw / 2 + 12, H / 2 + 2);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates crisp braided white diamond mesh texture for realistic 3D goal nets.
 */
export function createNetTexture(): THREE.CanvasTexture {
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, S, S);
  const step = 32;

  // Subtle dark cord outline for sharp readability against turf & stands
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.42)';
  ctx.lineWidth = 8;
  for (let i = -S; i < S * 2; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + S, S);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(i + S, 0);
    ctx.lineTo(i, S);
    ctx.stroke();
  }

  // Crisp braided white twine
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.96)';
  ctx.lineWidth = 5;
  for (let i = -S; i < S * 2; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + S, S);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(i + S, 0);
    ctx.lineTo(i, S);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 2.5);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates high-contrast circular shirt-number badge with sharp numeral outline.
 */
export function createRoundBadgeTexture(
  num: number,
  bgHex: string,
  trimHex: string,
  isLightJersey: boolean
): THREE.CanvasTexture {
  const S = 192;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, S, S);
  ctx.globalAlpha = 0.96;
  ctx.fillStyle = bgHex;
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, S * 0.44, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 1;
  ctx.strokeStyle = trimHex;
  ctx.lineWidth = 10;
  ctx.stroke();

  ctx.font = '900 108px "JetBrains Mono", "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = isLightJersey ? 'rgba(255,255,255,0.9)' : 'rgba(5,10,18,0.9)';
  ctx.lineWidth = 12;
  ctx.strokeText(String(num), S / 2, S * 0.54);

  ctx.fillStyle = isLightJersey ? '#0B111A' : '#FFFFFF';
  ctx.fillText(String(num), S / 2, S * 0.54);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a crisp LED corner billboard CanvasTexture for sponsor visuals,
 * VIP announcements, and partner brand ads (with optional external imageUrl).
 */
export function createCornerDigitalBannerTexture(
  slide: StadiumBannerSlide,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const W = 1024;
  const H = 320;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);

  const drawContent = (img?: HTMLImageElement | null) => {
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, slide.bgColor);
    grad.addColorStop(1, '#090F1A');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Subtle LED scanline grid sheen
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    for (let y = 0; y < H; y += 8) {
      ctx.fillRect(0, y, W, 2);
    }

    // Glowing top & bottom trim bars
    ctx.fillStyle = slide.accentColor;
    ctx.fillRect(0, 0, W, 10);
    ctx.fillRect(0, H - 10, W, 10);
    ctx.fillRect(0, 0, 14, H);

    let textLeft = 52;
    let textMaxW = W - 90;

    if (img && img.naturalWidth > 0) {
      const boxH = H - 72;
      const boxW = Math.min(260, (img.naturalWidth / Math.max(1, img.naturalHeight)) * boxH);
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(36, 36, boxW + 16, boxH);
      ctx.drawImage(img, 44, 44, boxW, boxH - 16);
      ctx.restore();
      textLeft = 44 + boxW + 34;
      textMaxW = W - textLeft - 42;
    }

    // Category badge pill
    ctx.font = '800 26px "Inter", "Segoe UI", sans-serif';
    const badgeW = Math.min(340, ctx.measureText(slide.badge.toUpperCase()).width + 44);
    ctx.fillStyle = slide.accentColor;
    ctx.fillRect(textLeft, 44, badgeW, 44);
    ctx.fillStyle = '#0B111A';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(slide.badge.toUpperCase(), textLeft + 22, 67, badgeW - 36);

    // Main sponsor/VIP headline
    ctx.fillStyle = slide.textColor;
    ctx.font = '900 58px "Inter", "Segoe UI", sans-serif';
    ctx.fillText(slide.title.toUpperCase(), textLeft, 152, textMaxW);

    // Subtitle
    if (slide.subtitle) {
      ctx.fillStyle = 'rgba(226, 232, 240, 0.92)';
      ctx.font = '600 30px "Inter", "Segoe UI", sans-serif';
      ctx.fillText(slide.subtitle, textLeft, 224, textMaxW);
    }

    // Outer frame border
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, W - 6, H - 6);
    tex.needsUpdate = true;
  };

  drawContent(null);

  if (slide.imageUrl && typeof Image !== 'undefined') {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => drawContent(img);
    img.onerror = () => {};
    img.src = slide.imageUrl;
  }

  return tex;
}

/**
 * Generates a single soft oval radial-gradient contact shadow texture shared by
 * all 22 players and the soccer ball (replaces expensive real-time shadow maps!).
 */
export function createShadowDiscTexture(): THREE.CanvasTexture {
  const S = 128;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, S, S);
  const grad = ctx.createRadialGradient(S / 2, S / 2, 4, S / 2, S / 2, S * 0.48);
  grad.addColorStop(0, 'rgba(4, 12, 8, 0.68)');
  grad.addColorStop(0.55, 'rgba(4, 12, 8, 0.34)');
  grad.addColorStop(1, 'rgba(4, 12, 8, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}
