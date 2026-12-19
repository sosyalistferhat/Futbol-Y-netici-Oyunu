export interface KitColorPair {
  primary: string;
  secondary: string;
  accent?: string;
  isAwayKit?: boolean;
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = (hex || '#1D4ED8').replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return [isNaN(r) ? 30 : r, isNaN(g) ? 64 : g, isNaN(b) ? 175 : b];
  }
  if (clean.length >= 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return [isNaN(r) ? 30 : r, isNaN(g) ? 64 : g, isNaN(b) ? 175 : b];
  }
  return [30, 64, 175];
}

export function getRelativeLuminance(hex: string): number {
  const [r, g, b] = parseHexRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

export function colorDistance(hexA: string, hexB: string): number {
  const [r1, g1, b1] = parseHexRgb(hexA);
  const [r2, g2, b2] = parseHexRgb(hexB);
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11);
}

/**
 * Generates a club's built-in contrasting Away Kit so every club owns 2 free kits:
 * Home kit (primary/secondary) and contrasting Away kit.
 */
export function buildClubAwayKit(primaryColor: string, secondaryColor: string, accentColor?: string): KitColorPair {
  const primLum = getRelativeLuminance(primaryColor);
  const secLum = getRelativeLuminance(secondaryColor);

  // If secondary is noticeably bright/dark relative to primary, swap to inverted away kit
  if (colorDistance(primaryColor, secondaryColor) >= 65) {
    return {
      primary: secondaryColor,
      secondary: primaryColor,
      accent: accentColor || primaryColor,
      isAwayKit: true,
    };
  }

  // Fallback high-contrast away kit (crisp Pearl White or Midnight Slate)
  if (primLum < 0.52) {
    return {
      primary: '#F8FAFC',
      secondary: primaryColor,
      accent: accentColor || '#F59E0B',
      isAwayKit: true,
    };
  }
  return {
    primary: secLum < 0.35 ? secondaryColor : '#0F172A',
    secondary: '#F8FAFC',
    accent: accentColor || '#F59E0B',
    isAwayKit: true,
  };
}

/**
 * Automatically switches the away club to a contrasting Away Kit whenever
 * home and away primary jersey colors are too visually similar on the pitch.
 */
export function resolveMatchKitColors(
  home: { primaryColor: string; secondaryColor: string; accentColor?: string },
  away: { primaryColor: string; secondaryColor: string; accentColor?: string }
): { home: KitColorPair; away: KitColorPair } {
  const homeKit: KitColorPair = {
    primary: home.primaryColor,
    secondary: home.secondaryColor,
    accent: home.accentColor,
    isAwayKit: false,
  };

  const primaryDist = colorDistance(home.primaryColor, away.primaryColor);
  // Threshold 92 guarantees red-vs-crimson, navy-vs-black, blue-vs-royal, etc. never clash
  if (primaryDist >= 92) {
    return {
      home: homeKit,
      away: {
        primary: away.primaryColor,
        secondary: away.secondaryColor,
        accent: away.accentColor,
        isAwayKit: false,
      },
    };
  }

  const candidateAway = buildClubAwayKit(away.primaryColor, away.secondaryColor, away.accentColor);
  if (colorDistance(homeKit.primary, candidateAway.primary) >= 92) {
    return { home: homeKit, away: candidateAway };
  }

  // Ultra-safe contrasting fallback opposite to home kit luminance
  const homeLum = getRelativeLuminance(homeKit.primary);
  return {
    home: homeKit,
    away:
      homeLum < 0.55
        ? { primary: '#F8FAFC', secondary: '#0F172A', accent: away.accentColor || '#F59E0B', isAwayKit: true }
        : { primary: '#0F172A', secondary: '#F8FAFC', accent: away.accentColor || '#F59E0B', isAwayKit: true },
  };
}
