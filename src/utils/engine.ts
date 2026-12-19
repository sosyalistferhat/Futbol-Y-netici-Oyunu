import {
  BoardWarning,
  Club,
  ExpiringPlayerDecision,
  FiredState,
  Fixture,
  FriendlyMatchReport,
  GameMode,
  GameState,
  IncomingTransferOffer,
  JobOffer,
  LiveMatchResult,
  ManagerJobOffer,
  MarketPlayer,
  MatchEvent,
  MatchTactic,
  NewsItem,
  Player,
  PressHeadline,
  SeasonSummary,
  Standing,
  TrainingFocus,
  TransferListing,
  WeatherMode,
  WeeklyFinanceBreakdown,
} from '../types';
import { buildNationalCupBracket } from './nationalCup';
import {
  calculateMarketValue,
  calculateWage,
  CLUB_SEEDS,
  computePlayerAttributes,
  createClubFromSeed,
  createInitialClubs,
  createMarketRegen,
  createRegenPlayer,
  FORMATIONS,
  generateFictionalName,
  generateMarketPlayers,
  getRandomExternalClub,
  LEGACY_CLUB_ID_MAP,
  nextId,
  pick,
  randInt,
  TACTIC_PRESET_MAP,
} from '../data/clubs';
import { buildChampionsLeagueTournament } from './championsLeague';

export const SAVE_STORAGE_KEY = 'fm27_save_v1';
export const ONLINE_SAVE_STORAGE_KEY = 'menajerlik_online_save_v1';
export const ACTIVE_MODE_STORAGE_KEY = 'menajerlik_active_mode_v1';
export const MARKET_REFRESH_MS = 60 * 60 * 1000; // 1 hour (60:00)
export const INCOMING_OFFER_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours response window
export const TRANSFER_LISTING_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours (1 day) transfer listing window

export function getReleaseSeveranceFee(player: { wage: number; contractYears: number }): number {
  const yearsFactor = Math.min(2, Math.max(1, player.contractYears || 1));
  return Math.max(25_000, Math.round((player.wage * 0.5 * yearsFactor) / 10_000) * 10_000);
}

export function getContractRenewalFee(player: { marketValue?: number; wage?: number }): number {
  const mv = player.marketValue ?? (player.wage ? player.wage * 12 : 0);
  return Math.max(200_000, Math.round((mv * 0.12) / 50_000) * 50_000);
}

/**
 * Seeds a few surplus AI club players into the 24h Transfer Listesi (Satılık)
 * while keeping every AI club safely at >= 18 players.
 */
export function seedAiTransferListings(
  clubs: Club[],
  existing: TransferListing[] = [],
  userClubId: string | null = null,
  nowMs = Date.now(),
  targetAiCount = 4
): { clubs: Club[]; listings: TransferListing[] } {
  const activeListings = existing.filter((l) => l.expiresAt > nowMs);
  const aiCount = activeListings.filter((l) => l.sellerClubId !== userClubId).length;
  if (aiCount >= targetAiCount) {
    return { clubs, listings: activeListings };
  }

  let workingClubs = clubs;
  const nextListings = [...activeListings];
  const needed = targetAiCount - aiCount;
  const candidates: Array<{ club: Club; player: Player }> = [];

  workingClubs.forEach((c) => {
    if (c.id === userClubId || c.players.length <= 19) return;
    const benchPool = c.players.filter((p) => !p.isStarter && !p.isLoaned);
    if (benchPool.length > 0) {
      const picked = benchPool[Math.floor(Math.random() * benchPool.length)];
      candidates.push({ club: c, player: picked });
    }
  });

  // Shuffle candidates lightly and pick up to `needed`
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }

  for (const item of candidates.slice(0, needed)) {
    const askRaw = item.player.marketValue * (0.85 + Math.random() * 0.3);
    const askingPrice = Math.max(200_000, Math.round(askRaw / 50_000) * 50_000);
    const offsetMs = Math.floor(Math.random() * 4 * 60 * 60 * 1000); // stagger expiry slightly (20-24h)
    const listedAt = nowMs - offsetMs;
    nextListings.push({
      id: nextId('tlist'),
      player: { ...item.player, isStarter: false, slotIndex: null },
      sellerClubId: item.club.id,
      sellerClubName: item.club.name,
      sellerClubShort: item.club.shortName,
      sellerPrimaryColor: item.club.primaryColor,
      sellerSecondaryColor: item.club.secondaryColor,
      askingPrice,
      listedAt,
      expiresAt: listedAt + TRANSFER_LISTING_TTL_MS,
    });
    workingClubs = workingClubs.map((c) =>
      c.id === item.club.id
        ? { ...c, players: c.players.filter((p) => p.id !== item.player.id) }
        : c
    );
  }

  return { clubs: workingClubs, listings: nextListings };
}

/**
 * Automatically expires 24-hour transfer listings that went unsold
 * and returns every unsold player back to their owning club.
 */
export function expireTransferListings(
  state: GameState,
  nowMs = Date.now()
): { nextState: GameState; expiredCount: number } {
  const current = Array.isArray(state.transferListings) ? state.transferListings : [];
  if (current.length === 0) return { nextState: state, expiredCount: 0 };

  const active: TransferListing[] = [];
  const expired: TransferListing[] = [];
  for (const listing of current) {
    if (listing.expiresAt > nowMs) {
      active.push(listing);
    } else {
      expired.push(listing);
    }
  }
  if (expired.length === 0) return { nextState: state, expiredCount: 0 };

  const returnedNews: NewsItem[] = [];
  const currentWeek = Math.min(getTotalLeagueWeeks(state.clubs.length), state.currentWeek);
  const clubs = state.clubs.map((c) => {
    const returningForClub = expired
      .filter((l) => l.sellerClubId === c.id)
      .map((l) => l.player)
      .filter((p) => !c.players.some((existing) => existing.id === p.id))
      .map((p) => ({ ...p, isStarter: false, slotIndex: null }));
    if (returningForClub.length === 0) return c;
    if (c.id === state.userClubId) {
      returningForClub.forEach((p) => {
        returnedNews.push(
          createNews(
            currentWeek,
            state.season,
            'transfer',
            `Transfer Listesi Süresi Doldu: ${p.name} 24 saat içinde satılmadığı için kulübüne geri döndü.`
          )
        );
      });
    }
    return {
      ...c,
      players: [...c.players, ...returningForClub],
    };
  });

  return {
    expiredCount: expired.length,
    nextState: {
      ...state,
      clubs,
      transferListings: active,
      news: returnedNews.length > 0 ? [...returnedNews, ...state.news].slice(0, 15) : state.news,
    },
  };
}

export function getStorageKeyForMode(mode: GameMode): string {
  return mode === 'online' ? ONLINE_SAVE_STORAGE_KEY : SAVE_STORAGE_KEY;
}

export function getSavedActiveMode(): GameMode {
  try {
    const raw = localStorage.getItem(ACTIVE_MODE_STORAGE_KEY);
    if (raw === 'online' || raw === 'career') return raw;
    // Default to career if player already has a career save
    if (localStorage.getItem(SAVE_STORAGE_KEY)) return 'career';
    return 'online';
  } catch {
    return 'career';
  }
}

export function saveActiveMode(mode: GameMode): void {
  try {
    localStorage.setItem(ACTIVE_MODE_STORAGE_KEY, mode);
  } catch {
    // ignore storage errors
  }
}

export function getTodayDateKey(nowMs = Date.now()): string {
  const d = new Date(nowMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getLocalDayNumber(nowMs = Date.now()): number {
  const d = new Date(nowMs);
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
}

/**
 * Alternating daytime 14:00 tournament:
 * Even calendar day = Şampiyonlar Ligi, Odd calendar day = Ulusal Kupa.
 */
export function getDaytimeCompetitionForDate(nowMs = Date.now()): 'champions' | 'cup' {
  return getLocalDayNumber(nowMs) % 2 === 0 ? 'champions' : 'cup';
}

export function generateInviteCode(seedText = ''): string {
  const clean = seedText.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 3);
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 5; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `MK${clean || 'TR'}${suffix}`.slice(0, 10);
}

export function createPressHeadline(
  week: number,
  season: number,
  headline: string,
  subline: string,
  tag: PressHeadline['tag'] = 'LİG'
): PressHeadline {
  return {
    id: nextId('prs'),
    week,
    season,
    headline,
    subline,
    tag,
    createdAt: Date.now(),
  };
}

/**
 * Returns the epoch ms for the next daily Online League kickoff at 21:00 local time.
 */
export function getNextDailyMatchTimestamp(nowMs = Date.now()): number {
  const now = new Date(nowMs);
  const target = new Date(nowMs);
  target.setHours(21, 0, 0, 0);
  if (target.getTime() <= now.getTime()) {
    target.setDate(target.getDate() + 1);
  }
  return target.getTime();
}

/**
 * Returns the epoch ms for the next 14:00 daytime Cup / Champions League kickoff.
 */
export function getNextDaytimeMatchTimestamp(nowMs = Date.now()): number {
  const now = new Date(nowMs);
  const target = new Date(nowMs);
  target.setHours(14, 0, 0, 0);
  if (target.getTime() <= now.getTime()) {
    target.setDate(target.getDate() + 1);
  }
  return target.getTime();
}

/**
 * Online sideline bonus (+1.5%) is active during BOTH official match windows:
 * Daytime Cup/CL (13:55–14:35) and Evening League (20:55–21:35).
 */
export function isWithinOnlineBonusWindow(nowMs = Date.now()): boolean {
  const d = new Date(nowMs);
  const mins = d.getHours() * 60 + d.getMinutes();
  const inDaytime = mins >= 13 * 60 + 55 && mins <= 14 * 60 + 35;
  const inEvening = mins >= 20 * 60 + 55 && mins <= 21 * 60 + 35;
  return inDaytime || inEvening;
}

export function getTotalLeagueWeeks(clubCount = 18): number {
  return Math.max(2, (clubCount - 1) * 2);
}

export const SEASON_PRIZES: Record<number, number> = {
  1: 18_000_000,
  2: 14_000_000,
  3: 10_500_000,
  4: 8_200_000,
  5: 6_600_000,
  6: 5_400_000,
  7: 4_500_000,
  8: 3_800_000,
  9: 3_200_000,
  10: 2_700_000,
  11: 2_300_000,
  12: 2_000_000,
  13: 1_750_000,
  14: 1_500_000,
  15: 1_250_000,
  16: 1_000_000,
  17: 800_000,
  18: 600_000,
};

export function formatTRY(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  const abs = Math.round(Math.abs(amount));
  return `${sign}₺${abs.toLocaleString('tr-TR')}`;
}

export function formatCountdown(ms: number): string {
  const clamped = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatOfferCountdown(ms: number): string {
  const clamped = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getClubRating(club: Club): number {
  const starters = club.players.filter((p) => p.isStarter);
  if (starters.length === 0) return 60;
  return Math.round(starters.reduce((sum, p) => sum + p.rating, 0) / starters.length);
}

export function getStarters(club: Club): Player[] {
  const slots = FORMATIONS[club.formation];
  const starters = club.players
    .filter((p) => p.isStarter)
    .sort((a, b) => (a.slotIndex ?? 99) - (b.slotIndex ?? 99));
  return starters.slice(0, slots.length);
}

export function getBench(club: Club): Player[] {
  return club.players
    .filter((p) => !p.isStarter)
    .sort((a, b) => b.rating - a.rating);
}

export function estimateAttendance(homeClub: Club, awayClub: Club): number {
  const repFactor = (homeClub.reputation + awayClub.reputation) / 200;
  const pricePenalty = Math.max(0.42, Math.min(1.08, 1.06 - (homeClub.ticketPrice - 200) / 1450));
  const levelBonus = 0.72 + homeClub.stadiumLevel * 0.05;
  const fillRate = Math.max(0.38, Math.min(0.99, levelBonus * (0.68 + repFactor * 0.42) * pricePenalty));
  return Math.round(homeClub.stadiumCapacity * fillRate);
}

export function calculateTicketIncome(homeClub: Club, awayClub?: Club): { attendance: number; income: number } {
  const attendance = awayClub
    ? estimateAttendance(homeClub, awayClub)
    : Math.round(homeClub.stadiumCapacity * Math.max(0.48, Math.min(0.94, 0.72 + homeClub.stadiumLevel * 0.045 - (homeClub.ticketPrice - 240) / 2400)));
  // Balanced matchday economy: ticket revenue stays cleanly between ₺400.000 and ₺1.200.000
  const scaledRaw = Math.round(attendance * Math.min(48, Math.max(18, homeClub.ticketPrice * 0.085)));
  const clampedIncome = Math.max(400_000, Math.min(1_200_000, scaledRaw));
  return {
    attendance,
    income: clampedIncome,
  };
}

export function getStadiumExpandCost(currentLevel: number): number {
  if (currentLevel <= 2) return 1_500_000;
  if (currentLevel === 3) return 2_000_000;
  if (currentLevel === 4) return 2_750_000;
  return 3_500_000 + Math.max(0, currentLevel - 5) * 1_000_000;
}

export function getFacilityUpgradeCost(currentLevel: number): number {
  if (currentLevel <= 1) return 900_000;
  if (currentLevel === 2) return 1_450_000;
  if (currentLevel === 3) return 2_100_000;
  return 2_800_000 + Math.max(0, currentLevel - 4) * 950_000;
}

export function isPlayerUnavailable(p: Player): boolean {
  return (p.injuryWeeks ?? 0) > 0 || (p.suspendedMatches ?? 0) > 0;
}

export function calculateClubSquadAverages(club: Club): { avgAge: number; avgRating: number; stars: Player[] } {
  const count = Math.max(1, club.players.length);
  const avgAge = Number((club.players.reduce((s, p) => s + p.age, 0) / count).toFixed(1));
  const avgRating = Number((club.players.reduce((s, p) => s + p.rating, 0) / count).toFixed(1));
  const stars = [...club.players].sort((a, b) => b.rating - a.rating || b.potential - a.potential).slice(0, 3);
  return { avgAge, avgRating, stars };
}

export function calculateWeeklyFinance(
  club: Club,
  isHome: boolean,
  ticketIncome: number,
  week: number,
  vipActive = false
): WeeklyFinanceBreakdown {
  const sponsorIncome = club.sponsorWeekly ?? Math.round((club.reputation * 5200) / 10000) * 10000;
  const winStreak = club.winStreak ?? 0;
  const jerseyIncome = Math.round(
    (club.reputation * 1650 + club.stadiumLevel * 22000 + winStreak * 38000) / 1000
  ) * 1000;
  const vipBonus = vipActive ? 120_000 : 0;
  const totalIncome = (isHome ? ticketIncome : 0) + sponsorIncome + jerseyIncome + vipBonus;

  const totalWages = club.players.reduce((sum, p) => sum + p.wage, 0);
  // Scaled weekly wage load so league budgets stay tight and realistic across a 14-week season
  const wageExpense = Math.round(totalWages * 0.28);
  const facilityTotal =
    (club.stadiumLevel || 1) +
    (club.academyLevel ?? 1) +
    (club.medicalLevel ?? 1) +
    (club.trainingLevel ?? 1);
  const maintenanceExpense = facilityTotal * 35_000;
  const travelExpense = isHome ? 0 : 145_000;
  const totalExpense = wageExpense + maintenanceExpense + travelExpense;

  return {
    week,
    ticketIncome: isHome ? ticketIncome : 0,
    sponsorIncome,
    jerseyIncome,
    vipBonus,
    totalIncome,
    wageExpense,
    maintenanceExpense,
    travelExpense,
    totalExpense,
    net: totalIncome - totalExpense,
  };
}

export function autoFixUnavailableStarters(club: Club): { updatedClub: Club; swappedCount: number } {
  const players = club.players.map((p) => ({ ...p }));
  let swappedCount = 0;

  // 1) Replace any injured or red-card suspended starters with best available bench players
  const currentStarters = players.filter((p) => p.isStarter);
  for (const st of currentStarters) {
    if (!isPlayerUnavailable(st)) continue;
    const candidates = players
      .filter((p) => !p.isStarter && !isPlayerUnavailable(p))
      .sort((a, b) => {
        const sameA = a.group === st.group ? 1 : 0;
        const sameB = b.group === st.group ? 1 : 0;
        if (sameA !== sameB) return sameB - sameA;
        return b.rating - a.rating;
      });
    const sub = candidates[0];
    if (!sub) continue;
    const slot = st.slotIndex;
    st.isStarter = false;
    st.slotIndex = null;
    sub.isStarter = true;
    sub.slotIndex = slot;
    swappedCount += 1;
  }

  // 2) Auto-fill if starting XI ever dropped below 11 (e.g. retirement, sale, corrupted save)
  const usedSlots = new Set<number>();
  const validStarters: Player[] = [];
  for (const p of players) {
    if (!p.isStarter) continue;
    if (validStarters.length >= 11) {
      p.isStarter = false;
      p.slotIndex = null;
      continue;
    }
    if (typeof p.slotIndex === 'number' && p.slotIndex >= 0 && p.slotIndex <= 10 && !usedSlots.has(p.slotIndex)) {
      usedSlots.add(p.slotIndex);
    } else {
      p.slotIndex = null;
    }
    validStarters.push(p);
  }

  let fillGuard = 0;
  while (validStarters.length < 11 && validStarters.length < players.length && fillGuard < 20) {
    fillGuard += 1;
    const promo = players
      .filter((p) => !p.isStarter)
      .sort((a, b) => {
        const availA = isPlayerUnavailable(a) ? 0 : 1;
        const availB = isPlayerUnavailable(b) ? 0 : 1;
        if (availA !== availB) return availB - availA;
        return b.rating - a.rating;
      })[0];
    if (!promo) break;
    promo.isStarter = true;
    promo.slotIndex = null;
    validStarters.push(promo);
    swappedCount += 1;
  }

  // 3) Assign unique slot indices 0..10 to every starter missing a valid slot
  for (const st of validStarters) {
    if (typeof st.slotIndex === 'number' && st.slotIndex >= 0 && st.slotIndex <= 10) continue;
    for (let s = 0; s < 11; s++) {
      if (!usedSlots.has(s)) {
        st.slotIndex = s;
        usedSlots.add(s);
        break;
      }
    }
  }

  return { updatedClub: { ...club, players }, swappedCount };
}

export function createNews(
  week: number,
  season: number,
  category: NewsItem['category'],
  text: string
): NewsItem {
  return {
    id: nextId('news'),
    week,
    season,
    category,
    text,
    timestamp: Date.now(),
  };
}

export function rollFixtureWeather(): WeatherMode {
  const r = Math.random();
  if (r < 0.45) return 'day';
  if (r < 0.8) return 'night';
  return 'rain';
}

const COPYRIGHT_TEXT_REPLACEMENTS: Array<[RegExp, string]> = [
  [/RAMS Park/gi, 'Kızılkaya Arenası'],
  [/Vodafone Park/gi, 'Demirspor Stadyumu'],
  [/Ülker Stadyumu/gi, 'Marmara Kartalı Parkı'],
  [/Papara Park/gi, 'Karafırtına Stadyumu'],
  [/Tüpraş Stadyumu/gi, 'Demirspor Stadyumu'],
  [/MEDAŞ Konya Büyükşehir Stadyumu/gi, 'Yeşildağ Şehir Stadyumu'],
  [/Gürsel Aksel Stadyumu/gi, 'Bozkır Arena'],
  [/Süper Lig/gi, 'Anadolu Ligi'],
  [/Super Lig/gi, 'Anadolu Ligi'],
  [/Galatasaray/gi, 'Kızılkaya Gücü'],
  [/Fenerbahçe|Fenerbahce/gi, 'Marmara Kartalı'],
  [/Beşiktaş|Besiktas/gi, 'Demirspor'],
  [/Trabzonspor/gi, 'Karafırtına'],
  [/Konyaspor/gi, 'Yeşildağ'],
  [/Göztepe|Goztepe/gi, 'Bozkır Beyleri'],
  [/Başakşehir|Basaksehir/gi, 'Toros Yıldızı'],
  [/Samsunspor/gi, 'Ege Poyraz'],
  [/Sivasspor/gi, 'Anadolu Gücü'],
  [/Antalyaspor/gi, 'Akdeniz Spor'],
  [/Kayserispor/gi, 'Erciyes Spor'],
  [/Alanyaspor/gi, 'Kıyıspor'],
  [/Kasımpaşa|Kasimpasa/gi, 'Haliçspor'],
  [/Rizespor/gi, 'Çaykent Spor'],
  [/Hatayspor/gi, 'Defnespor'],
  [/Adana Demirspor/gi, 'Çukurovaspor'],
  [/Gaziantep FK/gi, 'Bakırkent FK'],
  [/Eyüpspor/gi, 'Altınboynuz'],
  [/Bodrumspor/gi, 'Körfezspor'],
];

export function sanitizeCopyrightText(text: string): string {
  let out = text;
  for (let i = 0; i < COPYRIGHT_TEXT_REPLACEMENTS.length; i++) {
    const [pattern, replacement] = COPYRIGHT_TEXT_REPLACEMENTS[i];
    out = out.replace(pattern, replacement);
  }
  return out;
}

export function getPlayerAvgRating(p: Player): number {
  if (Array.isArray(p.recentRatings) && p.recentRatings.length > 0) {
    const sum = p.recentRatings.reduce((acc, v) => acc + v, 0);
    return Number((sum / p.recentRatings.length).toFixed(1));
  }
  return typeof p.avgRating === 'number' ? Number(p.avgRating.toFixed(1)) : 0;
}

export function getClubTargetRank(club: Club, clubs: Club[]): number {
  const ordered = [...clubs].sort((a, b) => b.reputation - a.reputation);
  const idx = ordered.findIndex((c) => c.id === club.id);
  const n = clubs.length;
  if (n <= 8) {
    if (idx <= 1) return 2;
    if (idx <= 3) return 4;
    if (idx <= 5) return 6;
    return 7;
  }
  if (idx <= 2) return 2;
  if (idx <= 5) return 5;
  if (idx <= 9) return 9;
  if (idx <= 13) return 13;
  return 15;
}

export function getClubTargetText(club: Club, clubs: Club[]): string {
  const t = getClubTargetRank(club, clubs);
  if (t <= 2) return 'Şampiyonlar Ligi (İlk 2)';
  if (t <= 5) return 'Üst Sıralar (İlk 5)';
  if (t <= 9) return 'Orta Üst (İlk 9)';
  if (t <= 13) return 'Orta Sıra (İlk 13)';
  return 'Ligde Kalma';
}

/**
 * Generates a balanced double round-robin schedule for 8 teams (14 weeks, 4 matches/week).
 */
export function generateFixtures(clubs: Club[]): Fixture[] {
  const ids = clubs.map((c) => c.id);
  const n = ids.length;
  const half = n / 2;
  const rotating = ids.slice(1);
  const firstHalf: Fixture[] = [];

  for (let round = 0; round < n - 1; round++) {
    const week = round + 1;
    const roundTeams = [ids[0], ...rotating];
    for (let i = 0; i < half; i++) {
      const a = roundTeams[i];
      const b = roundTeams[n - 1 - i];
      const swap = (round + i) % 2 === 1;
      firstHalf.push({
        id: `fix_w${week}_${i}`,
        week,
        homeClubId: swap ? b : a,
        awayClubId: swap ? a : b,
        played: false,
        homeGoals: 0,
        awayGoals: 0,
        attendance: 0,
        ticketIncome: 0,
        weather: rollFixtureWeather(),
      });
    }
    const last = rotating.pop()!;
    rotating.unshift(last);
  }

  const secondHalf: Fixture[] = firstHalf.map((f, idx) => ({
    id: `fix_w${f.week + (n - 1)}_${idx % half}`,
    week: f.week + (n - 1),
    homeClubId: f.awayClubId,
    awayClubId: f.homeClubId,
    played: false,
    homeGoals: 0,
    awayGoals: 0,
    attendance: 0,
    ticketIncome: 0,
    weather: rollFixtureWeather(),
  }));

  return [...firstHalf, ...secondHalf];
}

export function createInitialStandings(clubs: Club[]): Standing[] {
  return clubs.map((c) => ({
    clubId: c.id,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    points: 0,
  }));
}

export function sortStandings(standings: Standing[]): Standing[] {
  return [...standings].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    const gdA = a.goalsFor - a.goalsAgainst;
    const gdB = b.goalsFor - b.goalsAgainst;
    if (gdB !== gdA) return gdB - gdA;
    if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
    return a.clubId.localeCompare(b.clubId);
  });
}

export function updateStandingsWithResult(
  standings: Standing[],
  homeClubId: string,
  awayClubId: string,
  homeGoals: number,
  awayGoals: number
): Standing[] {
  return standings.map((row) => {
    if (row.clubId === homeClubId) {
      return {
        ...row,
        played: row.played + 1,
        won: row.won + (homeGoals > awayGoals ? 1 : 0),
        drawn: row.drawn + (homeGoals === awayGoals ? 1 : 0),
        lost: row.lost + (homeGoals < awayGoals ? 1 : 0),
        goalsFor: row.goalsFor + homeGoals,
        goalsAgainst: row.goalsAgainst + awayGoals,
        points: row.points + (homeGoals > awayGoals ? 3 : homeGoals === awayGoals ? 1 : 0),
      };
    }
    if (row.clubId === awayClubId) {
      return {
        ...row,
        played: row.played + 1,
        won: row.won + (awayGoals > homeGoals ? 1 : 0),
        drawn: row.drawn + (awayGoals === homeGoals ? 1 : 0),
        lost: row.lost + (awayGoals < homeGoals ? 1 : 0),
        goalsFor: row.goalsFor + awayGoals,
        goalsAgainst: row.goalsAgainst + homeGoals,
        points: row.points + (awayGoals > homeGoals ? 3 : awayGoals === homeGoals ? 1 : 0),
      };
    }
    return row;
  });
}

export function simulateMatchQuick(
  fixture: Fixture,
  homeClub: Club,
  awayClub: Club,
  tactic: MatchTactic = 'dengeli',
  onlineBonusClubId?: string | null
): LiveMatchResult {
  const homePreset = TACTIC_PRESET_MAP[tactic] ?? TACTIC_PRESET_MAP[homeClub.tacticPreset] ?? TACTIC_PRESET_MAP.dengeli;
  const awayPreset = TACTIC_PRESET_MAP[awayClub.tacticPreset] ?? TACTIC_PRESET_MAP.dengeli;

  const homeBonusMult = onlineBonusClubId === homeClub.id ? 1.015 : 1.0;
  const awayBonusMult = onlineBonusClubId === awayClub.id ? 1.015 : 1.0;

  const homeBase = getClubRating(homeClub) * homeBonusMult + 2.4;
  const awayBase = getClubRating(awayClub) * awayBonusMult;
  const diff = (homeBase - awayBase) / 7;

  const homeAtkBoost = (homePreset.shootTendency - 1) * 0.65 + homePreset.attackPush * 1.4;
  const awayAtkBoost = (awayPreset.shootTendency - 1) * 0.55 + awayPreset.attackPush * 1.2;

  const expectedHome = Math.max(0.35, 1.46 + diff + homeAtkBoost + awayPreset.defendLine * 1.2);
  const expectedAway = Math.max(0.28, 1.14 - diff + awayAtkBoost + homePreset.defendLine * 1.2);

  const samplePoisson = (lambda: number): number => {
    const L = Math.exp(-lambda);
    let k = 0;
    let p = 1;
    do {
      k += 1;
      p *= Math.random();
    } while (p > L && k < 7);
    return Math.min(6, Math.max(0, k - 1));
  };

  const homeGoals = samplePoisson(expectedHome);
  const awayGoals = samplePoisson(expectedAway);
  const { attendance, income } = calculateTicketIncome(homeClub, awayClub);

  const pickScorer = (club: Club): Player => {
    const starters = getStarters(club);
    const pool = starters.filter((p) => p.group !== 'GK');
    const weighted: Player[] = [];
    pool.forEach((p) => {
      const w = p.group === 'FWD' ? 5 : p.group === 'MID' ? 3 : 1;
      for (let i = 0; i < w; i++) weighted.push(p);
    });
    return pick(weighted.length ? weighted : club.players);
  };

  const goalScorers: LiveMatchResult['goalScorers'] = [];
  const events: MatchEvent[] = [];

  for (let i = 0; i < homeGoals; i++) {
    const scorer = pickScorer(homeClub);
    const assistPool = getStarters(homeClub).filter((p) => p.id !== scorer.id && p.group !== 'GK');
    const assist = assistPool.length && Math.random() < 0.72 ? pick(assistPool).name : undefined;
    goalScorers.push({ clubId: homeClub.id, playerName: scorer.name, assistName: assist });
    events.push({
      minute: randInt(4, 90),
      type: 'goal',
      clubId: homeClub.id,
      playerName: scorer.name,
      assistName: assist,
      text: `GOL! ${scorer.name} (${homeClub.shortName})${assist ? ` — Asist: ${assist}` : ''}`,
    });
  }
  for (let i = 0; i < awayGoals; i++) {
    const scorer = pickScorer(awayClub);
    const assistPool = getStarters(awayClub).filter((p) => p.id !== scorer.id && p.group !== 'GK');
    const assist = assistPool.length && Math.random() < 0.72 ? pick(assistPool).name : undefined;
    goalScorers.push({ clubId: awayClub.id, playerName: scorer.name, assistName: assist });
    events.push({
      minute: randInt(4, 90),
      type: 'goal',
      clubId: awayClub.id,
      playerName: scorer.name,
      assistName: assist,
      text: `GOL! ${scorer.name} (${awayClub.shortName})${assist ? ` — Asist: ${assist}` : ''}`,
    });
  }

  // Lightweight card events for summary
  if (Math.random() < 0.65) {
    const cardTeam = Math.random() < 0.5 ? homeClub : awayClub;
    const cardPlayer = pick(getStarters(cardTeam));
    if (cardPlayer) {
      events.push({
        minute: randInt(15, 88),
        type: 'yellow',
        clubId: cardTeam.id,
        playerName: cardPlayer.name,
        text: `Sarı Kart: ${cardPlayer.name} (${cardTeam.shortName})`,
      });
    }
  }
  events.sort((a, b) => a.minute - b.minute);

  return {
    fixtureId: fixture.id,
    homeClubId: homeClub.id,
    awayClubId: awayClub.id,
    homeGoals,
    awayGoals,
    attendance,
    ticketIncome: income,
    events,
    goalScorers,
  };
}

/**
 * Pure mathematical friendly match simulation — zero side effects on budget,
 * fitness, morale, cards, injuries, standings, or fixtures.
 */
export function simulateFriendlyMatch(
  homeClub: Club,
  awayClub: Club,
  homeTactic?: MatchTactic
): FriendlyMatchReport {
  const homePreset =
    TACTIC_PRESET_MAP[homeTactic ?? homeClub.tacticPreset] ?? TACTIC_PRESET_MAP.dengeli;
  const awayPreset = TACTIC_PRESET_MAP[awayClub.tacticPreset] ?? TACTIC_PRESET_MAP.dengeli;

  const homeRating = getClubRating(homeClub) + 1.4;
  const awayRating = getClubRating(awayClub);
  const diff = (homeRating - awayRating) / 7;

  const homeAtk = (homePreset.shootTendency - 1) * 0.6 + homePreset.attackPush * 1.3;
  const awayAtk = (awayPreset.shootTendency - 1) * 0.5 + awayPreset.attackPush * 1.1;

  const expHome = Math.max(0.4, 1.42 + diff + homeAtk + awayPreset.defendLine * 1.0);
  const expAway = Math.max(0.35, 1.15 - diff + awayAtk + homePreset.defendLine * 1.0);

  const samplePoisson = (lambda: number): number => {
    const L = Math.exp(-lambda);
    let k = 0;
    let p = 1;
    do {
      k += 1;
      p *= Math.random();
    } while (p > L && k < 7);
    return Math.min(6, Math.max(0, k - 1));
  };

  const homeGoals = samplePoisson(expHome);
  const awayGoals = samplePoisson(expAway);
  const rawPoss = Math.round(
    Math.max(32, Math.min(68, 50 + (homeRating - awayRating) * 1.4 + (homePreset.passTendency - awayPreset.passTendency) * 3))
  );
  const homeShots = Math.max(homeGoals + 2, Math.round(7 + expHome * 4 + randInt(-2, 3)));
  const awayShots = Math.max(awayGoals + 1, Math.round(6 + expAway * 4 + randInt(-2, 3)));

  const pickAttacker = (cl: Club) => {
    const pool = getStarters(cl).filter((p) => p.group !== 'GK');
    return pool.length ? pick(pool).name : cl.players[0]?.name ?? 'Oyuncu';
  };

  const events: FriendlyMatchReport['events'] = [];
  for (let i = 0; i < homeGoals; i++) {
    const name = pickAttacker(homeClub);
    events.push({
      minute: randInt(5, 89),
      team: 'home',
      kind: 'goal',
      text: `GOL! ${name} (${homeClub.shortName}) ağları sarstı!`,
    });
  }
  for (let i = 0; i < awayGoals; i++) {
    const name = pickAttacker(awayClub);
    events.push({
      minute: randInt(5, 89),
      team: 'away',
      kind: 'goal',
      text: `GOL! ${name} (${awayClub.shortName}) skoru değiştirdi.`,
    });
  }

  // Add a few lightweight tactical highlights
  const extraCount = randInt(2, 4);
  for (let i = 0; i < extraCount; i++) {
    const isHome = Math.random() < 0.55;
    const cl = isHome ? homeClub : awayClub;
    const name = pickAttacker(cl);
    const kindPool: Array<'chance' | 'save' | 'post'> = ['chance', 'save', 'post'];
    const kind = pick(kindPool);
    const text =
      kind === 'post'
        ? `${name} (${cl.shortName}) direkten döndü!`
        : kind === 'save'
          ? `${name} (${cl.shortName}) şut çekti, kaleci harika kurtardı.`
          : `${name} (${cl.shortName}) tehlikeli bir hücum geliştirdi.`;
    events.push({ minute: randInt(8, 86), team: isHome ? 'home' : 'away', kind, text });
  }
  events.sort((a, b) => a.minute - b.minute);

  return {
    id: nextId('frd'),
    homeName: homeClub.shortName,
    awayName: awayClub.shortName,
    homeCode: homeClub.shortCode,
    awayCode: awayClub.shortCode,
    homeColor: homeClub.primaryColor,
    awayColor: awayClub.primaryColor,
    homeGoals,
    awayGoals,
    homeShots,
    awayShots,
    homePoss: rawPoss,
    awayPoss: 100 - rawPoss,
    events,
    playedAt: Date.now(),
  };
}

export function createInitialGameState(mode: GameMode = 'career'): GameState {
  const rawClubs = createInitialClubs();
  const nowTs = Date.now();
  const { clubs, listings: transferListings } = seedAiTransferListings(rawClubs, [], null, nowTs, 4);
  const fixtures = generateFixtures(clubs);
  const standings = createInitialStandings(clubs);
  const marketPlayers = generateMarketPlayers(15, clubs);

  return {
    version: 1,
    started: false,
    userClubId: null,
    season: 1,
    currentWeek: 1,
    clubs,
    fixtures,
    standings,
    marketPlayers,
    marketResetAt: nowTs + MARKET_REFRESH_MS,
    trainingDoneWeek: null,
    lastTrainingFocus: null,
    news: [
      createNews(
        1,
        1,
        'season',
        mode === 'online'
          ? 'Online Çok Oyunculu Anadolu Ligi açıldı! Lig maçları her akşam 21:00\'da, ŞL / Ulusal Kupa ise 14:00\'te otomatik oynanır.'
          : '2026/27 Kariyer Modu sezonu başladı! Beklemeden art arda maça çıkıp şampiyonluk yarışına katılın.'
      ),
    ],
    manager: {
      name: 'Teknik Direktör',
      email: '',
    },
    fired: null,
    boardConfidence: 65,
    boardWarning: null,
    recentResults: [],
    pendingManagerOffer: null,
    incomingOffers: [],
    transferListings,
    seasonSummary: null,
    soundMuted: false,
    lastSavedAt: null,
    trophies: 0,
    clTrophies: 0,
    cupTrophies: 0,
    leagueRoomCode: mode === 'online' ? 'ANADOLU1' : undefined,
    leagueRoomName: mode === 'online' ? 'Anadolu Ligi #ANADOLU1' : undefined,
    nationalCup: buildNationalCupBracket(clubs, clubs[0].id, 1),
    vipActive: false,
    vipExpiresAt: null,
    diamonds: 0,
    adCooldownUntil: 0,
    lastScoutNote: null,
    gameMode: mode,
    onlineNextMatchAt: getNextDailyMatchTimestamp(),
    onlineCupDay: getDaytimeCompetitionForDate() === 'cup',
    onlineDaytimeCompetition: getDaytimeCompetitionForDate(),
    onlineLastPlayedDate: null,
    onlineLastDaytimeDate: null,
    onlineBonusActive: isWithinOnlineBonusWindow(),
    lastNaturalRegenAt: Date.now(),
    hourlyRegenCarry: { fitness: 0, morale: 0, injury: 0 },
    healthKits: 0,
    moraleKits: 0,
    teamTrainingFreeDate: null,
    indivTrainingFreeDate: null,
    dailyLoginStreak: 0,
    lastDailyClaimDate: null,
    inviteCode: generateInviteCode('MK'),
    inviteRewardCount: 0,
    redeemedInviteCode: null,
    winBonusActive: false,
    secretCampActive: false,
    prestigePoints: 0,
    earnedBadges: [],
    totalWins: 0,
    totalGoalsScored: 0,
    youthDevelopedCount: 0,
    pressHeadlines: [
      createPressHeadline(
        1,
        1,
        'Yeni Sezon Perdesi Açılıyor!',
        'Anadolu Ligi ve Ulusal Kupa\'da şampiyonluk yarışı kıran kırana başlayacak.',
        'LİG'
      ),
    ],
  };
}

export const HOURLY_REGEN_MS = 60 * 60 * 1000;
export const INJURY_HOURS_PER_WEEK = 24;

export function getPlayerInjuryHours(p: { injuryWeeks?: number; injuryHours?: number }): number {
  if (typeof p.injuryHours === 'number' && p.injuryHours >= 0) return Math.round(p.injuryHours);
  return Math.max(0, (p.injuryWeeks ?? 0) * INJURY_HOURS_PER_WEEK);
}

/**
 * Applies slow real-time hourly natural recovery:
 * Base rate per 1 hour: +2 Fitness, +1 Morale, -1 hour injury remaining.
 * Active VIP Manager bonus: +20% speed (exact via carry accumulator).
 */
export function applyHourlyNaturalRegen(
  state: GameState,
  nowMs = Date.now()
): { nextState: GameState; hoursApplied: number } {
  if (!state.started) return { nextState: state, hoursApplied: 0 };

  const anchor =
    typeof state.lastNaturalRegenAt === 'number' && state.lastNaturalRegenAt > 0
      ? state.lastNaturalRegenAt
      : nowMs;

  const rawElapsed = Math.floor((nowMs - anchor) / HOURLY_REGEN_MS);
  if (rawElapsed <= 0) {
    if (typeof state.lastNaturalRegenAt !== 'number') {
      return { nextState: { ...state, lastNaturalRegenAt: nowMs }, hoursApplied: 0 };
    }
    return { nextState: state, hoursApplied: 0 };
  }

  const hoursApplied = Math.min(72, rawElapsed);
  const vipMult = state.vipActive ? 1.2 : 1.0;
  const carry = state.hourlyRegenCarry ?? { fitness: 0, morale: 0, injury: 0 };

  const totalFit = carry.fitness + hoursApplied * 2 * vipMult;
  const userFitGain = Math.floor(totalFit);
  const totalMor = carry.morale + hoursApplied * 1 * vipMult;
  const userMorGain = Math.floor(totalMor);
  const totalInj = carry.injury + hoursApplied * 1 * vipMult;
  const userInjDrop = Math.floor(totalInj);

  const aiFitGain = hoursApplied * 2;
  const aiMorGain = hoursApplied * 1;
  const aiInjDrop = hoursApplied * 1;

  const nextClubs = state.clubs.map((c) => {
    const isUser = c.id === state.userClubId;
    const fGain = isUser ? userFitGain : aiFitGain;
    const mGain = isUser ? userMorGain : aiMorGain;
    const iDrop = isUser ? userInjDrop : aiInjDrop;
    if (fGain === 0 && mGain === 0 && iDrop === 0) return c;

    return {
      ...c,
      players: c.players.map((p) => {
        const curHours = getPlayerInjuryHours(p);
        const nextHours = curHours > 0 ? Math.max(0, curHours - iDrop) : 0;
        const nextWeeks = nextHours > 0 ? Math.max(1, Math.ceil(nextHours / INJURY_HOURS_PER_WEEK)) : 0;
        return {
          ...p,
          fitness: Math.min(100, p.fitness + fGain),
          health: Math.min(100, (p.health ?? 100) + mGain),
          morale: Math.min(100, p.morale + mGain),
          injuryHours: nextHours,
          injuryWeeks: nextWeeks,
        };
      }),
    };
  });

  const nextAnchor =
    rawElapsed > 72 ? nowMs : anchor + hoursApplied * HOURLY_REGEN_MS;

  return {
    hoursApplied,
    nextState: {
      ...state,
      clubs: nextClubs,
      lastNaturalRegenAt: nextAnchor,
      hourlyRegenCarry: {
        fitness: Number((totalFit - userFitGain).toFixed(4)),
        morale: Number((totalMor - userMorGain).toFixed(4)),
        injury: Number((totalInj - userInjDrop).toFixed(4)),
      },
    },
  };
}

/**
 * Applies official Champions League match fatigue, morale changes, and defeat injury risk
 * to the user's club so CL matches follow the same economy as League & Career matches.
 */
export function applyCLRoundFatigue(
  state: GameState,
  outcome: 'W' | 'D' | 'L'
): { clubs: Club[]; injuryNames: string[] } {
  const injuryNames: string[] = [];
  const clubs = state.clubs.map((c) => {
    if (c.id !== state.userClubId) return c;
    const medicalLevel = c.medicalLevel ?? 1;
    const updatedPlayers = c.players.map((p) => {
      const playedMatch = p.isStarter && !isPlayerUnavailable(p);
      let nextFitness = p.fitness;
      let nextMorale = p.morale;
      let nextInjuryHours = getPlayerInjuryHours(p);
      let nextInjuryWeeks = nextInjuryHours > 0 ? Math.max(1, Math.ceil(nextInjuryHours / INJURY_HOURS_PER_WEEK)) : 0;

      if (playedMatch) {
        nextFitness = Math.max(25, Math.min(100, p.fitness - randInt(12, 18)));
        nextMorale = Math.max(
          25,
          Math.min(100, p.morale + (outcome === 'W' ? randInt(2, 5) : outcome === 'D' ? 0 : -randInt(4, 8)))
        );
        const injuryRisk =
          outcome === 'L'
            ? p.fitness < 65
              ? 0.14
              : 0.065
            : p.fitness < 65
              ? 0.06
              : 0.02;
        if (nextInjuryHours === 0 && Math.random() < injuryRisk) {
          const rawWeeks = randInt(1, 3);
          const reduction = medicalLevel >= 5 ? 2 : medicalLevel >= 3 ? 1 : 0;
          nextInjuryWeeks = Math.max(1, rawWeeks - reduction);
          nextInjuryHours = nextInjuryWeeks * INJURY_HOURS_PER_WEEK;
          injuryNames.push(`${p.name} (${nextInjuryWeeks} hafta)`);
        }
      } else {
        nextFitness = Math.min(100, p.fitness + randInt(1, 3));
        if (outcome === 'L') nextMorale = Math.max(30, p.morale - randInt(1, 2));
        else if (outcome === 'W') nextMorale = Math.min(100, p.morale + 1);
      }

      return {
        ...p,
        fitness: nextFitness,
        morale: nextMorale,
        injuryHours: nextInjuryHours,
        injuryWeeks: nextInjuryWeeks,
      };
    });
    return { ...c, players: updatedPlayers };
  });
  return { clubs, injuryNames };
}

export function evaluatePrestigeAndBadges(state: GameState): {
  prestigePoints: number;
  earnedBadges: string[];
} {
  const trophies = state.trophies ?? 0;
  const clTrophies = state.clTrophies ?? 0;
  const cupTrophies = state.cupTrophies ?? 0;
  const totalWins = state.totalWins ?? 0;
  const totalGoals = state.totalGoalsScored ?? 0;
  const youthDev = state.youthDevelopedCount ?? 0;
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  const clubBonus = userClub ? getClubRating(userClub) * 5 : 0;

  const prestigePoints = Math.max(
    0,
    Math.round(
      totalWins * 25 +
        totalGoals * 2 +
        trophies * 500 +
        clTrophies * 1200 +
        cupTrophies * 400 +
        youthDev * 60 +
        clubBonus
    )
  );

  const badgeSet = new Set<string>(state.earnedBadges ?? []);
  if (youthDev >= 3) badgeSet.add('Yetenek Avcısı');
  if (trophies + clTrophies + cupTrophies >= 2) badgeSet.add('Kupa Koleksiyoneri');

  return {
    prestigePoints,
    earnedBadges: Array.from(badgeSet),
  };
}

export function applyMatchResultToState(
  state: GameState,
  result: LiveMatchResult,
  competition: 'league' | 'champions' | 'cup' = 'league'
): GameState {
  const clubs = state.clubs.map((c) => {
    const scorers = result.goalScorers.filter((g) => g.clubId === c.id);
    const isHome = c.id === result.homeClubId;
    const isAway = c.id === result.awayClubId;
    if (!isHome && !isAway) return c;

    const teamGoalsFor = isHome ? result.homeGoals : result.awayGoals;
    const teamGoalsAgainst = isHome ? result.awayGoals : result.homeGoals;
    const outcome = teamGoalsFor > teamGoalsAgainst ? 'W' : teamGoalsFor === teamGoalsAgainst ? 'D' : 'L';
    const cleanSheet = teamGoalsAgainst === 0;

    const isUserClub = c.id === state.userClubId;
    const medicalLevel = c.medicalLevel ?? 1;
    const injuryEvents: string[] = [];
    const banEvents: string[] = [];

    const updatedPlayers = c.players.map((p) => {
      const gCount = scorers.filter((s) => s.playerName === p.name).length;
      const aCount = scorers.filter((s) => s.assistName === p.name).length;
      const liveStat = result.playerMatchStats?.[p.id];

      const curInjuryHours = getPlayerInjuryHours(p);
      let nextInjuryHours = Math.max(0, curInjuryHours - INJURY_HOURS_PER_WEEK);
      let nextInjuryWeeks =
        nextInjuryHours > 0 ? Math.max(1, Math.ceil(nextInjuryHours / INJURY_HOURS_PER_WEEK)) : 0;
      // Decrement suspension after player sits out a match (if not out injured simultaneously)
      let nextSuspended =
        (p.suspendedMatches ?? 0) > 0 && curInjuryHours === 0
          ? Math.max(0, (p.suspendedMatches ?? 0) - 1)
          : p.suspendedMatches ?? 0;

      let nextYellowTotal = p.yellowCards ?? 0;
      let nextRedTotal = p.redCards ?? 0;

      const wasStarter = p.isStarter;
      const playedMatch = wasStarter && !isPlayerUnavailable(p);

      let nextFitness = p.fitness;
      if (playedMatch || Boolean(liveStat)) {
        // Official matches strictly drain 12%..18% fitness (friendly matches never enter here)
        const rawDrop = liveStat ? Math.round((p.fitness - liveStat.fitness) * 0.45) + 10 : randInt(12, 18);
        const drop = Math.max(12, Math.min(18, rawDrop));
        nextFitness = Math.max(25, Math.min(100, p.fitness - drop));
      } else {
        // Bench / resting players only recover lightly so rotation & recovery support matter
        nextFitness = Math.max(30, Math.min(100, p.fitness + randInt(1, 3)));
      }

      let nextMorale = p.morale;
      if (playedMatch || Boolean(liveStat)) {
        const moraleDelta =
          outcome === 'W' ? randInt(2, 5) : outcome === 'D' ? 0 : -randInt(4, 8);
        nextMorale = Math.max(25, Math.min(100, p.morale + moraleDelta));
      } else if (outcome === 'L') {
        nextMorale = Math.max(30, p.morale - randInt(1, 3));
      } else if (outcome === 'W') {
        nextMorale = Math.min(100, p.morale + randInt(1, 2));
      }

      if (playedMatch) {
        // Yellow / Red card persistence
        const matchYellows = liveStat ? liveStat.yellowCards : Math.random() < 0.1 ? 1 : 0;
        const matchRed = liveStat ? liveStat.sentOff : Math.random() < 0.015;
        if (matchYellows > 0) {
          nextYellowTotal += matchYellows;
          if (nextYellowTotal > 0 && nextYellowTotal % 4 === 0 && !matchRed) {
            nextSuspended = Math.max(nextSuspended, 1);
            if (isUserClub) banEvents.push(`${p.name} (4 sarı kart cezası · 1 maç)`);
          }
        }
        if (matchRed) {
          nextRedTotal += 1;
          const banLen = Math.random() < 0.35 ? 2 : 1;
          nextSuspended = Math.max(nextSuspended, banLen);
          if (isUserClub) banEvents.push(`${p.name} (Kırmızı kart · ${banLen} maç ceza)`);
        }

        // Injury risk scales higher on defeats and when player is fatigued
        const fatigueRisk =
          outcome === 'L'
            ? p.fitness < 65
              ? 0.14
              : 0.065
            : p.fitness < 65
              ? 0.06
              : 0.022;
        if (nextInjuryHours === 0 && Math.random() < fatigueRisk) {
          const rawWeeks = randInt(1, 4);
          const reduction = medicalLevel >= 5 ? 2 : medicalLevel >= 3 ? 1 : 0;
          nextInjuryWeeks = Math.max(1, rawWeeks - reduction);
          nextInjuryHours = nextInjuryWeeks * INJURY_HOURS_PER_WEEK;
          if (isUserClub) injuryEvents.push(`${p.name} (${nextInjuryWeeks} hafta · ${nextInjuryHours} saat)`);
        }
      }

      const formDelta =
        outcome === 'W' ? randInt(1, 4) : outcome === 'D' ? 0 : -randInt(1, 3);

      let recentRatings = Array.isArray(p.recentRatings) ? p.recentRatings : [];
      let lastRating = p.lastRating;
      let avgRating = p.avgRating;

      if (playedMatch) {
        let ratingVal: number;
        if (result.playerRatings && typeof result.playerRatings[p.id] === 'number') {
          ratingVal = Math.max(5.0, Math.min(10.0, Number(result.playerRatings[p.id].toFixed(1))));
        } else {
          const base = outcome === 'W' ? 6.55 : outcome === 'D' ? 6.15 : 5.75;
          const cleanBonus = cleanSheet && (p.group === 'GK' || p.group === 'DEF') ? 0.65 : 0;
          const concedePenalty =
            (p.group === 'GK' || p.group === 'DEF') && teamGoalsAgainst >= 2
              ? Math.min(1.0, (teamGoalsAgainst - 1) * 0.25)
              : 0;
          const qualityBonus = p.rating >= 78 ? 0.35 : p.rating >= 72 ? 0.15 : 0;
          const variance = (Math.random() - 0.38) * 1.1;
          ratingVal = Math.max(
            5.0,
            Math.min(10.0, Number((base + gCount * 0.95 + aCount * 0.55 + cleanBonus + qualityBonus - concedePenalty + variance).toFixed(1)))
          );
        }
        lastRating = ratingVal;
        recentRatings = [...recentRatings, ratingVal].slice(-5);
        avgRating = Number((recentRatings.reduce((sum, v) => sum + v, 0) / recentRatings.length).toFixed(1));
      }

      const prevStats = p.careerStats ?? {
        league: { matches: 0, goals: 0, assists: 0 },
        champions: { matches: 0, goals: 0, assists: 0 },
        cup: { matches: 0, goals: 0, assists: 0 },
        trophies: [],
      };
      const compEntry = prevStats[competition];
      const nextCareerStats = playedMatch
        ? {
            ...prevStats,
            [competition]: {
              matches: compEntry.matches + 1,
              goals: compEntry.goals + gCount,
              assists: compEntry.assists + aCount,
            },
          }
        : prevStats;

      return {
        ...p,
        goals: p.goals + gCount,
        assists: p.assists + aCount,
        fitness: nextFitness,
        morale: nextMorale,
        form: Math.max(45, Math.min(99, p.form + formDelta)),
        yellowCards: nextYellowTotal,
        redCards: nextRedTotal,
        injuryWeeks: nextInjuryWeeks,
        injuryHours: nextInjuryHours,
        suspendedMatches: nextSuspended,
        recentRatings,
        lastRating,
        avgRating,
        careerStats: nextCareerStats,
      };
    });

    const nextWinStreak = outcome === 'W' ? (c.winStreak ?? 0) + 1 : 0;
    const weeklyFinance = calculateWeeklyFinance(
      { ...c, winStreak: nextWinStreak },
      isHome,
      result.ticketIncome,
      state.currentWeek,
      Boolean(isUserClub && state.vipActive)
    );

    const updatedClubBase: Club = {
      ...c,
      budget: c.budget + weeklyFinance.net,
      winStreak: nextWinStreak,
      lastWeekFinance: weeklyFinance,
      players: updatedPlayers,
    };

    // For AI clubs, silently keep healthy starters active; for user club, also keep SquadView warning clear
    const finalizedClub = isUserClub ? updatedClubBase : autoFixUnavailableStarters(updatedClubBase).updatedClub;

    if (isUserClub && (injuryEvents.length || banEvents.length)) {
      const notes = [...injuryEvents, ...banEvents].join(', ');
      finalizedClub.lastWeekFinance = weeklyFinance;
      // Piggyback news via closure handled below
      (finalizedClub as Club & { __extraNews?: string }).__extraNews = notes;
    }

    return finalizedClub;
  });

  const fixtures = state.fixtures.map((f) =>
    f.id === result.fixtureId
      ? {
          ...f,
          played: true,
          homeGoals: result.homeGoals,
          awayGoals: result.awayGoals,
          attendance: result.attendance,
          ticketIncome: result.ticketIncome,
        }
      : f
  );

  const standings = updateStandingsWithResult(
    state.standings,
    result.homeClubId,
    result.awayClubId,
    result.homeGoals,
    result.awayGoals
  );

  const homeClub = clubs.find((c) => c.id === result.homeClubId);
  const awayClub = clubs.find((c) => c.id === result.awayClubId);
  const involveUser = result.homeClubId === state.userClubId || result.awayClubId === state.userClubId;

  const extraNewsItems: NewsItem[] = [];
  const cleanedClubs = clubs.map((cl) => {
    const withExtra = cl as Club & { __extraNews?: string };
    if (withExtra.__extraNews) {
      extraNewsItems.push(
        createNews(
          state.currentWeek,
          state.season,
          'match',
          `Sağlık & Disiplin Raporu (${cl.shortName}): ${withExtra.__extraNews}`
        )
      );
      const copy = { ...withExtra };
      delete copy.__extraNews;
      return copy as Club;
    }
    return cl;
  });

  const news = involveUser && homeClub && awayClub
    ? [
        ...extraNewsItems,
        createNews(
          state.currentWeek,
          state.season,
          'match',
          `${homeClub.shortName} ${result.homeGoals} - ${result.awayGoals} ${awayClub.shortName} (Seyirci: ${result.attendance.toLocaleString('tr-TR')}, Bilet: ${formatTRY(result.ticketIncome)})`
        ),
        ...state.news,
      ].slice(0, 15)
    : state.news;

  let addedWins = 0;
  let addedGoals = 0;
  const nextHeadlines = [...(state.pressHeadlines ?? [])];
  if (involveUser && homeClub && awayClub) {
    const isUserHome = result.homeClubId === state.userClubId;
    const ug = isUserHome ? result.homeGoals : result.awayGoals;
    const og = isUserHome ? result.awayGoals : result.homeGoals;
    const uClub = isUserHome ? homeClub : awayClub;
    const oClub = isUserHome ? awayClub : homeClub;
    addedGoals = ug;
    if (ug > og) addedWins = 1;
    const title =
      ug >= og + 2
        ? `${uClub.shortName} Farklı Kazandı!`
        : ug > og
          ? `${uClub.shortName} Kritik 3 Puanı Aldı`
          : ug === og
            ? `${uClub.shortName} - ${oClub.shortName} Maçında Puanlar Paylaşıldı`
            : `${oClub.shortName} Sahadan Galip Ayrıldı`;
    nextHeadlines.unshift(
      createPressHeadline(
        state.currentWeek,
        state.season,
        title,
        `${homeClub.shortName} ${result.homeGoals}-${result.awayGoals} ${awayClub.shortName} (${result.attendance.toLocaleString('tr-TR')} taraftar)`,
        competition === 'cup' ? 'KUPA' : competition === 'champions' ? 'AVRUPA' : 'LİG'
      )
    );
  }

  const nextStateBase: GameState = {
    ...state,
    clubs: cleanedClubs,
    fixtures,
    standings,
    news,
    totalWins: (state.totalWins ?? 0) + addedWins,
    totalGoalsScored: (state.totalGoalsScored ?? 0) + addedGoals,
    pressHeadlines: nextHeadlines.slice(0, 15),
  };
  const { prestigePoints, earnedBadges } = evaluatePrestigeAndBadges(nextStateBase);

  return {
    ...nextStateBase,
    prestigePoints,
    earnedBadges,
  };
}

export function buildJobOffers(state: GameState, excludedClubId: string): JobOffer[] {
  const sortedStandings = sortStandings(state.standings);
  const rankMap = new Map(sortedStandings.map((s, i) => [s.clubId, i + 1]));
  const candidates = state.clubs
    .filter((c) => c.id !== excludedClubId)
    .sort((a, b) => (rankMap.get(b.id) ?? 4) - (rankMap.get(a.id) ?? 4));
  // Prefer lower/mid-table clubs when fired so the rebuild feels authentic
  const selected = candidates.slice(0, 3);
  const messages = [
    'Alt/orta sıralardan kurtulup yeni bir çıkış yapmak istiyoruz. Size güveniyoruz.',
    'Kulübümüzde yeni bir sayfa açıyoruz. Ligde istikrar sağlamak için sizi bekliyoruz.',
    'Zorlu bir süreçten geçiyoruz ancak liderliğinizle toparlanacağımıza inanıyoruz.',
  ];
  return selected.map((club, idx) => ({
    clubId: club.id,
    clubName: club.name,
    budget: club.budget,
    reputation: club.reputation,
    stadiumName: club.stadiumName,
    message: messages[idx % messages.length],
  }));
}

export function checkFiredCondition(state: GameState): FiredState | null {
  if (!state.userClubId) return null;
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) return null;
  if (userClub.budget < -1_500_000) {
    return {
      reason: 'budget',
      message: `${userClub.name} kulübünün bütçesi kritik eşiğin altına (${formatTRY(userClub.budget)}) indiği için yönetim kurulu görevine son verdi!`,
      offers: buildJobOffers(state, userClub.id),
    };
  }
  return null;
}

/**
 * Evaluates board confidence (0-100), issues/updates "Son Şans Uyarısı" (3-week timer),
 * handles firing, generates managerial headhunting offers for high-performing managers,
 * and creates incoming transfer bids for starters averaging 7.3+ rating.
 */
export function evaluateBoardAndOffers(
  state: GameState,
  completedWeek: number,
  userMatchResult: LiveMatchResult | null
): GameState {
  if (!state.userClubId) return state;
  const userClub = state.clubs.find((c) => c.id === state.userClubId);
  if (!userClub) return state;

  const sorted = sortStandings(state.standings);
  const userRank = sorted.findIndex((s) => s.clubId === userClub.id) + 1;
  const targetRank = getClubTargetRank(userClub, state.clubs);
  const newsToAdd: NewsItem[] = [];

  // 1. Track recent results (W / D / L)
  let recentResults: Array<'W' | 'D' | 'L'> = Array.isArray(state.recentResults) ? [...state.recentResults] : [];
  let delta = 0;

  if (userMatchResult) {
    const isHome = userMatchResult.homeClubId === userClub.id;
    const gf = isHome ? userMatchResult.homeGoals : userMatchResult.awayGoals;
    const ga = isHome ? userMatchResult.awayGoals : userMatchResult.homeGoals;
    const oppId = isHome ? userMatchResult.awayClubId : userMatchResult.homeClubId;
    const oppClub = state.clubs.find((c) => c.id === oppId);
    const strongerOpp = oppClub ? getClubRating(oppClub) > getClubRating(userClub) + 1 : false;

    if (gf > ga) {
      recentResults = [...recentResults, 'W' as const].slice(-5);
      delta += strongerOpp ? 10 : 7;
    } else if (gf === ga) {
      recentResults = [...recentResults, 'D' as const].slice(-5);
      delta += strongerOpp ? 2 : -1;
    } else {
      recentResults = [...recentResults, 'L' as const].slice(-5);
      delta += strongerOpp ? -7 : -10;
    }
  }

  // 2. Standing vs Club target impact
  const rankGap = targetRank - userRank; // positive means beating target!
  if (rankGap >= 2) delta += 5;
  else if (rankGap >= 0) delta += 2;
  else if (rankGap === -1) delta -= 2;
  else delta -= 5;

  // 3. Budget balance impact
  if (userClub.budget < 0) delta -= 14;
  else if (userClub.budget < 1_000_000) delta -= 3;
  else delta += 1;

  const baseConf = typeof state.boardConfidence === 'number' ? state.boardConfidence : 65;
  const boardConfidence = Math.max(0, Math.min(100, Math.round(baseConf + delta)));

  // 4. Warning / Firing evaluation
  const threeStraightLosses =
    recentResults.length >= 3 && recentResults.slice(-3).every((r) => r === 'L');
  const budgetNegative = userClub.budget < 0;
  const crisisTriggered = budgetNegative || boardConfidence < 40 || threeStraightLosses;

  let boardWarning: BoardWarning | null = state.boardWarning ? { ...state.boardWarning } : null;
  let fired: FiredState | null = state.fired;

  if (boardWarning && boardWarning.active) {
    const recovered = !budgetNegative && boardConfidence >= 48 && !threeStraightLosses;
    if (recovered) {
      boardWarning = null;
      newsToAdd.push(
        createNews(
          completedWeek,
          state.season,
          'board',
          `${userClub.shortName} yönetimi güven tazeledi: Mali tablo ve sonuçlar toparlandığı için "Son Şans Uyarısı" kaldırıldı.`
        )
      );
    } else {
      const nextWeeksLeft = boardWarning.weeksLeft - 1;
      if (boardConfidence < 20 || nextWeeksLeft <= 0) {
        const fireReason = budgetNegative
          ? 'budget'
          : boardConfidence < 20
            ? 'confidence'
            : 'warning_expired';
        fired = {
          reason: fireReason,
          message: budgetNegative
            ? `Uyarıya rağmen ${userClub.name} bütçesi ekside (${formatTRY(userClub.budget)}) kaldığı için yönetim görevine son verdi!`
            : `Son Şans Uyarısı süresinde beklenen toparlanma sağlanamadığı için ${userClub.name} yönetimi sizi görevden aldı! (Güven: ${boardConfidence}/100)`,
          offers: buildJobOffers(state, userClub.id),
        };
        boardWarning = null;
        newsToAdd.push(
          createNews(completedWeek, state.season, 'board', fired.message)
        );
      } else {
        boardWarning = {
          ...boardWarning,
          weeksLeft: nextWeeksLeft,
          reason: budgetNegative && boardConfidence < 40 ? 'both' : budgetNegative ? 'budget' : 'results',
          message: budgetNegative
            ? `Bütçe ekside (${formatTRY(userClub.budget)}) ve yönetim güveni kritik (${boardConfidence}/100). Toparlanma için ${nextWeeksLeft} hafta kaldı.`
            : `Sonuçlar beklentinin altında (Güven: ${boardConfidence}/100). Toparlanma için ${nextWeeksLeft} hafta kaldı.`,
        };
      }
    }
  } else if (crisisTriggered && !fired) {
    const reason: BoardWarning['reason'] =
      budgetNegative && (boardConfidence < 40 || threeStraightLosses)
        ? 'both'
        : budgetNegative
          ? 'budget'
          : 'results';
    const message = budgetNegative
      ? `Bütçe eksiye düştü (${formatTRY(userClub.budget)})! Yönetim size 3 haftalık toparlanma süresi tanıdı.`
      : threeStraightLosses
        ? `Üst üste alınan kötü sonuçlar nedeniyle yönetim "Son Şans Uyarısı" verdi (3 hafta süre, Güven: ${boardConfidence}/100).`
        : `Yönetim güveni ${boardConfidence}/100 seviyesine geriledi. 3 hafta içinde toparlanmanız gerekiyor.`;
    boardWarning = {
      active: true,
      weeksLeft: 3,
      reason,
      message,
      triggeredWeek: completedWeek,
    };
    newsToAdd.push(
      createNews(completedWeek, state.season, 'board', `SON ŞANS UYARISI (${userClub.shortName}): ${message}`)
    );
  }

  // 5. Headhunting Managerial Offer for Successful Managers (Confidence >= 80 & Top 2)
  let pendingManagerOffer: ManagerJobOffer | null = state.pendingManagerOffer ?? null;
  const userStanding = sorted.find((s) => s.clubId === userClub.id);
  const winStreak2Plus =
    recentResults.length >= 2 && recentResults.slice(-2).every((r) => r === 'W');
  if (
    !fired &&
    !pendingManagerOffer &&
    boardConfidence >= 80 &&
    userRank > 0 &&
    userRank <= 2 &&
    (userStanding?.played ?? 0) >= 3 &&
    (Math.random() < 0.5 || (winStreak2Plus && userRank === 1))
  ) {
    const richerRivals = state.clubs
      .filter((c) => c.id !== userClub.id && (c.budget > userClub.budget || c.reputation > userClub.reputation))
      .sort((a, b) => b.budget + b.reputation * 100_000 - (a.budget + a.reputation * 100_000));
    if (richerRivals.length > 0) {
      const suitor = richerRivals[0];
      pendingManagerOffer = {
        clubId: suitor.id,
        clubName: suitor.name,
        shortName: suitor.shortName,
        budget: suitor.budget,
        reputation: suitor.reputation,
        stadiumName: suitor.stadiumName,
        targetText: getClubTargetText(suitor, state.clubs),
        message: `${userClub.shortName}'daki başarınız dikkatimizi çekti! Daha geniş bütçemizle takımın başına geçmenizi istiyoruz.`,
        offeredWeek: completedWeek,
      };
      newsToAdd.push(
        createNews(
          completedWeek,
          state.season,
          'board',
          `Teklif Var! ${suitor.name} (${formatTRY(suitor.budget)} bütçe) başarılı performansınız sonrası size teknik direktörlük teklif etti!`
        )
      );
    }
  }

  // 6. Incoming Transfer Offers (ALWAYS require explicit manager approval; expire after 24h)
  const nowTs = Date.now();
  const userListedIds = new Set(
    (state.transferListings ?? [])
      .filter((l) => l.sellerClubId === userClub.id && l.expiresAt > nowTs)
      .map((l) => l.player.id)
  );
  const existingOffers: IncomingTransferOffer[] = Array.isArray(state.incomingOffers)
    ? state.incomingOffers
        .filter((o) => userClub.players.some((p) => p.id === o.playerId) || userListedIds.has(o.playerId))
        .map((o) => ({
          ...o,
          createdAt: typeof o.createdAt === 'number' ? o.createdAt : nowTs,
          expiresAt:
            typeof o.expiresAt === 'number' ? o.expiresAt : (typeof o.createdAt === 'number' ? o.createdAt : nowTs) + INCOMING_OFFER_TTL_MS,
          sourceType: o.sourceType ?? 'ai',
        }))
        .filter((o) => (o.expiresAt ?? nowTs + 1) > nowTs)
    : [];
  const nextOffers = [...existingOffers];

  // Check if an AI club wants to make an offer for a player the user put on the 24h Transfer List
  if (!fired && nextOffers.length < 4) {
    const offeredIds = new Set(nextOffers.map((o) => o.playerId));
    const userListed = (state.transferListings ?? []).filter(
      (l) =>
        l.sellerClubId === userClub.id &&
        l.expiresAt > nowTs &&
        !offeredIds.has(l.player.id) &&
        l.askingPrice <= l.player.marketValue * 1.3
    );
    if (userListed.length > 0 && Math.random() < 0.75) {
      const targetListing = userListed[0];
      const buyerCandidates = state.clubs
        .filter((c) => c.id !== userClub.id && c.budget >= targetListing.askingPrice * 0.85)
        .sort((a, b) => b.budget - a.budget);
      const buyer = pick(buyerCandidates.slice(0, 5));
      if (buyer) {
        const fee =
          targetListing.askingPrice <= targetListing.player.marketValue * 1.08
            ? targetListing.askingPrice
            : Math.max(200_000, Math.round((targetListing.askingPrice * 0.92) / 50_000) * 50_000);
        nextOffers.unshift({
          id: nextId('inc_offer'),
          playerId: targetListing.player.id,
          playerName: targetListing.player.name,
          position: targetListing.player.position,
          group: targetListing.player.group,
          rating: targetListing.player.rating,
          avgRating: getPlayerAvgRating(targetListing.player),
          biddingClubId: buyer.id,
          biddingClubName: buyer.name,
          biddingClubShort: buyer.shortName,
          fee,
          negotiatedCount: 0,
          week: completedWeek,
          marketValue: targetListing.player.marketValue,
          purchasePrice: targetListing.player.purchasePrice,
          potential: targetListing.player.potential,
          createdAt: nowTs,
          expiresAt: nowTs + INCOMING_OFFER_TTL_MS,
          sourceType: 'ai',
          counterNote: '24 saatlik satış listenizdeki oyuncuya resmi teklif gönderildi.',
        });
        newsToAdd.push(
          createNews(
            completedWeek,
            state.season,
            'transfer',
            `Satış Listesi Teklifi: ${buyer.shortName}, listedeki ${targetListing.player.name} için ${formatTRY(fee)} teklif etti!`
          )
        );
      }
    }
  }

  if (!fired && nextOffers.length < 3) {
    const offeredIds = new Set(nextOffers.map((o) => o.playerId));
    const hotStarters = userClub.players
      .filter(
        (p) =>
          p.isStarter &&
          !offeredIds.has(p.id) &&
          Array.isArray(p.recentRatings) &&
          p.recentRatings.length >= 2 &&
          getPlayerAvgRating(p) >= 7.3
      )
      .sort((a, b) => getPlayerAvgRating(b) - getPlayerAvgRating(a));

    if (hotStarters.length > 0 && Math.random() < 0.65) {
      const star = hotStarters[0];
      const buyerCandidates = state.clubs
        .filter((c) => c.id !== userClub.id)
        .sort((a, b) => b.budget - a.budget);
      const buyer = pick(buyerCandidates.slice(0, 4));
      if (buyer) {
        const avgR = getPlayerAvgRating(star);
        const mult = 1.05 + Math.min(0.28, (avgR - 7.3) * 0.22);
        const rawFee = Math.round((star.marketValue * mult) / 50000) * 50000;
        const fee = Math.max(400_000, rawFee);
        nextOffers.unshift({
          id: nextId('inc_offer'),
          playerId: star.id,
          playerName: star.name,
          position: star.position,
          group: star.group,
          rating: star.rating,
          avgRating: avgR,
          biddingClubId: buyer.id,
          biddingClubName: buyer.name,
          biddingClubShort: buyer.shortName,
          fee,
          negotiatedCount: 0,
          week: completedWeek,
          marketValue: star.marketValue,
          purchasePrice: star.purchasePrice,
          potential: star.potential,
          createdAt: nowTs,
          expiresAt: nowTs + INCOMING_OFFER_TTL_MS,
          sourceType: 'ai',
        });
        newsToAdd.push(
          createNews(
            completedWeek,
            state.season,
            'transfer',
            `Resmi teklif! ${buyer.shortName}, ${star.name} (Ort ${avgR}) için ${formatTRY(fee)} bonservis teklif etti. (Onayınız olmadan satılmaz, 24 saat geçerli)`
          )
        );
      }
    }
  }

  return {
    ...state,
    boardConfidence,
    boardWarning,
    recentResults,
    pendingManagerOffer,
    incomingOffers: nextOffers.slice(0, 5),
    fired,
    news: newsToAdd.length ? [...newsToAdd, ...state.news].slice(0, 15) : state.news,
  };
}

export const TRAINING_FITNESS_COST = 10;
export const TRAINING_HEALTH_COST = 5;
export const TRAINING_MORALE_COST = 3;
export const TRAINING_MIN_FITNESS = 60;
export const TRAINING_DEV_GAIN = 4;

export function applyUnifiedTrainingToPlayer(player: Player): {
  eligible: boolean;
  player: Player;
  leveledUp: boolean;
} {
  // Players strictly below 60% fitness CANNOT participate in any team or individual training
  if (player.fitness < TRAINING_MIN_FITNESS) {
    return { eligible: false, player, leveledUp: false };
  }

  // Exact net deductions: -10 fitness, -5 health, -3 morale (never increases or clamps to 80)
  const nextFitness = Math.max(0, player.fitness - TRAINING_FITNESS_COST);
  const nextHealth = Math.max(0, (player.health ?? 100) - TRAINING_HEALTH_COST);
  const nextMorale = Math.max(0, player.morale - TRAINING_MORALE_COST);

  if (player.rating >= player.potential) {
    return {
      eligible: true,
      leveledUp: false,
      player: {
        ...player,
        devProgress: 100,
        fitness: nextFitness,
        health: nextHealth,
        morale: nextMorale,
      },
    };
  }

  let devProgress = player.devProgress + TRAINING_DEV_GAIN;
  let rating = player.rating;
  let leveledUp = false;
  if (devProgress >= 100 && rating < player.potential) {
    devProgress -= 100;
    rating += 1;
    leveledUp = true;
    if (rating >= player.potential) devProgress = 100;
  }

  return {
    eligible: true,
    leveledUp,
    player: {
      ...player,
      rating,
      devProgress,
      fitness: nextFitness,
      health: nextHealth,
      morale: nextMorale,
      marketValue: leveledUp ? calculateMarketValue(rating, player.age) : player.marketValue,
    },
  };
}

export function applyTrainingToClub(
  club: Club,
  focus: TrainingFocus,
  vipActive = false
): { updatedClub: Club; summary: string; trainedCount: number; skippedTired: number; youthUps: number } {
  let improved = 0;
  let trainedCount = 0;
  let skippedTired = 0;
  const updatedPlayers = club.players.map((p) => {
    const res = applyUnifiedTrainingToPlayer(p);
    if (!res.eligible) {
      skippedTired += 1;
      return p;
    }
    trainedCount += 1;
    if (res.leveledUp) improved += 1;
    return res.player;
  });

  const vipNote = vipActive ? ' (VIP)' : '';
  const summary =
    trainedCount === 0
      ? 'Kondisyonu %60 ve üzeri oyuncu bulunmadığı için antrenman başlatılamadı.'
      : improved > 0
        ? `${focus} antrenmanı tamamlandı${vipNote}! ${trainedCount} oyuncu +%4 gelişim aldı (${improved} oyuncu +1 güç!), -10 kondisyon / -5 sağlık / -3 moral.${skippedTired > 0 ? ` ${skippedTired} yorgun oyuncu (<%60) katılmadı.` : ''}`
        : `${focus} antrenmanı tamamlandı${vipNote}! ${trainedCount} oyuncu +%4 gelişim kazandı (-10 kondisyon / -5 sağlık / -3 moral).${skippedTired > 0 ? ` ${skippedTired} oyuncu (<%60) katılmadı.` : ''}`;

  return {
    updatedClub: { ...club, players: updatedPlayers },
    summary,
    trainedCount,
    skippedTired,
    youthUps: improved,
  };
}

export function applyIndividualTrainingToPlayer(
  club: Club,
  playerId: string,
  _vipActive = false
): { updatedClub: Club; summary: string; trained: boolean; leveledUp?: boolean } {
  const target = club.players.find((p) => p.id === playerId);
  if (!target) {
    return { updatedClub: club, summary: 'Oyuncu bulunamadı.', trained: false };
  }
  if (target.fitness < TRAINING_MIN_FITNESS) {
    return {
      updatedClub: club,
      summary: `${target.name} kondisyonu %${target.fitness} (<%60). Kondisyonu %60 altı oyuncular antrenmana katılamaz!`,
      trained: false,
    };
  }
  if (target.rating >= target.potential) {
    return {
      updatedClub: club,
      summary: `${target.name} maksimum potansiyeline (${target.potential}) ulaştı, daha fazla gelişemez.`,
      trained: false,
    };
  }

  const res = applyUnifiedTrainingToPlayer(target);
  if (!res.eligible) {
    return {
      updatedClub: club,
      summary: `${target.name} kondisyonu %${target.fitness} (<%60). Kondisyonu %60 altı oyuncular antrenmana katılamaz!`,
      trained: false,
    };
  }

  const updatedClub: Club = {
    ...club,
    players: club.players.map((p) => (p.id === playerId ? res.player : p)),
  };

  const summary = res.leveledUp
    ? `Özel çalışma: ${target.name} +%4 ile gücünü +1 yükseltti (${res.player.rating})! (-10 kondisyon / -5 sağlık / -3 moral)`
    : `Özel çalışma: ${target.name} +%4 gelişim puanı kazandı (-10 kondisyon / -5 sağlık / -3 moral).`;

  return { updatedClub, summary, trained: true, leveledUp: res.leveledUp };
}

export function buildSeasonEndSummary(state: GameState): SeasonSummary {
  const sorted = sortStandings(state.standings);
  const userRank = sorted.findIndex((s) => s.clubId === state.userClubId) + 1;
  const championClub = state.clubs.find((c) => c.id === sorted[0]?.clubId);
  const prizeMoney = SEASON_PRIZES[userRank] ?? 800_000;
  const userClub = state.clubs.find((c) => c.id === state.userClubId);

  const expiringPlayers: ExpiringPlayerDecision[] = (userClub?.players ?? [])
    .filter((p) => p.contractYears <= 1 && p.age < 34)
    .map((p) => ({
      playerId: p.id,
      name: p.name,
      age: p.age,
      position: p.position,
      rating: p.rating,
      renewalFee: getContractRenewalFee(p),
      newWage: calculateWage(p.rating),
      decision: 'renew',
    }));

  const retiredPlayers: SeasonSummary['retiredPlayers'] = [];
  const newRegens: SeasonSummary['newRegens'] = [];

  state.clubs.forEach((c) => {
    c.players.forEach((p) => {
      if (p.age + 1 >= 34 && (p.age + 1 >= 36 || Math.random() < 0.6)) {
        retiredPlayers.push({ clubName: c.shortName, playerName: p.name, age: p.age + 1 });
      }
    });
    if (c.id === state.userClubId) {
      newRegens.push({
        clubName: c.shortName,
        playerName: '17 Yaş Altyapı Yeteneği (Yeni Sezon)',
        position: 'MOO',
        rating: 63,
        potential: 89,
      });
    }
  });

  return {
    season: state.season,
    finalRank: userRank || state.clubs.length,
    championName: championClub?.name ?? 'Bilinmiyor',
    prizeMoney,
    retiredPlayers,
    newRegens,
    expiringPlayers,
    isLastPlace: userRank === state.clubs.length,
    qualifiedForCL: userRank > 0 && userRank <= 2,
  };
}

export function advanceToNextSeason(
  state: GameState,
  decisions: ExpiringPlayerDecision[]
): GameState {
  const summary = state.seasonSummary;
  if (!summary) return state;

  const usedNames = new Set<string>();
  state.clubs.forEach((c) => c.players.forEach((p) => usedNames.add(p.name)));
  state.marketPlayers.forEach((m) => usedNames.add(m.name));

  const decisionMap = new Map(decisions.map((d) => [d.playerId, d]));
  const retiredLog: string[] = [];
  const regenLog: string[] = [];
  const positions: Player['position'][] = ['KL', 'STP', 'SLB', 'SĞB', 'MDO', 'MO', 'MOO', 'SLK', 'SĞK', 'SNT'];

  const freeAgentsReleased: MarketPlayer[] = [];
  const returningLoans = new Map<string, Player[]>();
  let totalRenewalCost = 0;

  const updatedClubs = state.clubs.map((club) => {
    const isUser = club.id === state.userClubId;
    const rank = sortStandings(state.standings).findIndex((s) => s.clubId === club.id) + 1;
    const prize = SEASON_PRIZES[rank] ?? 800_000;
    const retiredPositions: Player['position'][] = [];

    const availableSeasonFunds = club.budget + prize;
    const players: Player[] = [];
    club.players.forEach((p) => {
      // Return 1-season loaned players to their parent club automatically
      if (p.isLoaned && p.loanFromClubId) {
        const returnedPlayer: Player = {
          ...p,
          isLoaned: false,
          loanFromClubId: undefined,
          loanFromClubName: undefined,
          loanExpiresSeason: undefined,
          isStarter: false,
          slotIndex: null,
          fitness: 100,
          health: 100,
          morale: 80,
          goals: 0,
          assists: 0,
          yellowCards: 0,
          redCards: 0,
          injuryWeeks: 0,
          injuryHours: 0,
          suspendedMatches: 0,
        };
        const arr = returningLoans.get(p.loanFromClubId) ?? [];
        arr.push(returnedPlayer);
        returningLoans.set(p.loanFromClubId, arr);
        retiredPositions.push(p.position);
        return;
      }

      const nextAge = p.age + 1;
      const shouldRetire =
        summary.retiredPlayers.some((r) => r.clubName === club.shortName && r.playerName === p.name) ||
        nextAge >= 36;

      if (shouldRetire) {
        retiredPositions.push(p.position);
        retiredLog.push(`${p.name} (${club.shortName}, ${nextAge})`);
        return;
      }

      let nextContract = p.contractYears - 1;
      if (isUser) {
        const dec = decisionMap.get(p.id);
        if (dec) {
          const authoritativeFee = getContractRenewalFee(p);
          if (dec.decision === 'renew' && totalRenewalCost + authoritativeFee <= availableSeasonFunds) {
            totalRenewalCost += authoritativeFee;
            nextContract = 3;
          } else {
            // Contract expired without renewal -> released FREE into transfer market
            retiredPositions.push(p.position);
            freeAgentsReleased.push({
              id: nextId('free'),
              name: p.name,
              age: nextAge,
              nationality: p.nationality,
              position: p.position,
              group: p.group,
              rating: p.rating,
              potential: p.potential,
              askingPrice: 0,
              wage: calculateWage(p.rating),
              contractYears: 0,
              originClub: 'Serbest Oyuncu',
              isFreeAgent: true,
              attributes: p.attributes,
              bid: null,
            });
            return;
          }
        } else if (nextContract <= 0) {
          // Unrenewed expiring contract leaves free!
          retiredPositions.push(p.position);
          freeAgentsReleased.push({
            id: nextId('free'),
            name: p.name,
            age: nextAge,
            nationality: p.nationality,
            position: p.position,
            group: p.group,
            rating: p.rating,
            potential: p.potential,
            askingPrice: 0,
            wage: calculateWage(p.rating),
            contractYears: 0,
            originClub: 'Serbest Oyuncu',
            isFreeAgent: true,
            attributes: p.attributes,
            bid: null,
          });
          return;
        }
      } else if (nextContract <= 0) {
        // AI clubs renew core players or release occasional free agent
        if (p.rating < 72 && Math.random() < 0.35) {
          retiredPositions.push(p.position);
          freeAgentsReleased.push({
            id: nextId('free'),
            name: p.name,
            age: nextAge,
            nationality: p.nationality,
            position: p.position,
            group: p.group,
            rating: p.rating,
            potential: p.potential,
            askingPrice: 0,
            wage: calculateWage(p.rating),
            contractYears: 0,
            originClub: 'Serbest Oyuncu',
            isFreeAgent: true,
            attributes: p.attributes,
            bid: null,
          });
          return;
        }
        nextContract = randInt(2, 4);
      }

      let nextRating = p.rating;
      if (nextAge <= 23 && nextRating < p.potential) {
        nextRating += randInt(1, 2);
      } else if (nextAge >= 31) {
        nextRating = Math.max(55, nextRating - randInt(0, 2));
      }

      const prevStats = p.careerStats ?? {
        league: { matches: 0, goals: 0, assists: 0 },
        champions: { matches: 0, goals: 0, assists: 0 },
        cup: { matches: 0, goals: 0, assists: 0 },
        trophies: [],
      };
      const seasonTrophies =
        rank === 1 ? [...prevStats.trophies, `${state.season}. Sezon Lig Şampiyonluğu`] : prevStats.trophies;

      players.push({
        ...p,
        age: nextAge,
        rating: nextRating,
        contractYears: nextContract,
        fitness: 100,
        health: 100,
        form: 75,
        morale: 80,
        goals: 0,
        assists: 0,
        yellowCards: 0,
        redCards: 0,
        injuryWeeks: 0,
        injuryHours: 0,
        suspendedMatches: 0,
        marketValue: calculateMarketValue(nextRating, nextAge),
        wage: calculateWage(nextRating),
        careerStats: { ...prevStats, trophies: seasonTrophies.slice(-10) },
      });
    });

    // Ensure minimum 18 players (auto-promote academy youth if squad drops < 18!) and >= 1 regen per season
    const acadLevel = club.academyLevel ?? 1;
    const regenMin = Math.min(72, 60 + Math.floor((acadLevel - 1) * 1.6));
    const regenMax = Math.min(76, 68 + Math.floor((acadLevel - 1) * 1.4));
    const neededRegens = Math.max(1, 18 - players.length);
    for (let i = 0; i < neededRegens; i++) {
      const pos = retiredPositions[i] ?? pick(positions);
      const regen = createRegenPlayer(pos, usedNames, regenMin, regenMax, 30 + i);
      players.push(regen);
      if (isUser) {
        regenLog.push(`${regen.name} (${regen.position}, ${regen.rating}/${regen.potential})`);
      }
    }

    const newBudget = Math.max(0, club.budget + prize - (isUser ? totalRenewalCost : 0));
    return {
      ...club,
      budget: newBudget,
      players,
    };
  });

  // Merge returned loaned players back into their parent clubs (deduplicated) and finalize 11 starters
  const finalizedClubs = updatedClubs.map((club) => {
    const incomingLoans = (returningLoans.get(club.id) ?? []).filter(
      (loaned) => !club.players.some((existing) => existing.id === loaned.id)
    );
    let players = [...club.players, ...incomingLoans];
    const starters = players.filter((p) => p.isStarter).slice(0, 11);
    const starterIds = new Set(starters.map((s) => s.id));
    let starterGuard = 0;
    while (starters.length < 11 && starterGuard < 30) {
      starterGuard += 1;
      const candidate = players.find((p) => !starterIds.has(p.id));
      if (!candidate) break;
      starterIds.add(candidate.id);
      starters.push(candidate);
    }
    let slotCursor = 0;
    players = players.map((p) => {
      if (starterIds.has(p.id)) {
        const slotIndex = slotCursor;
        slotCursor += 1;
        return { ...p, isStarter: true, slotIndex };
      }
      return { ...p, isStarter: false, slotIndex: null };
    });
    return { ...club, players };
  });

  // Inject released free agents & wonderkid regen into transfer market
  const updatedMarket = [
    ...freeAgentsReleased.slice(0, 6),
    ...state.marketPlayers.slice(0, 14),
    createMarketRegen(usedNames),
  ].slice(0, 20);

  const nextSeason = state.season + 1;
  const newFixtures = generateFixtures(finalizedClubs);
  const newStandings = createInitialStandings(finalizedClubs);

  let fired: FiredState | null = null;
  if (summary.isLastPlace && state.userClubId) {
    const oldClub = finalizedClubs.find((c) => c.id === state.userClubId);
    fired = {
      reason: 'relegation',
      message: `${oldClub?.name ?? 'Takımınız'} sezonu son sırada (${finalizedClubs.length}.) tamamladığı için yönetim sizi görevden aldı!`,
      offers: buildJobOffers({ ...state, clubs: finalizedClubs }, state.userClubId),
    };
  }

  const wonTrophy = summary.finalRank === 1 ? 1 : 0;
  const userRowPrev = state.standings.find((s) => s.clubId === state.userClubId);
  const unbeatenChampion = wonTrophy === 1 && (userRowPrev?.lost ?? 1) === 0;
  const nextBadges = new Set<string>(state.earnedBadges ?? []);
  if (unbeatenChampion) nextBadges.add('Namağlup Şampiyon');

  let nextChampionsLeague = null;
  if (!fired && summary.qualifiedForCL && state.userClubId) {
    const userClubNext = finalizedClubs.find((c) => c.id === state.userClubId);
    const prevSorted = sortStandings(state.standings);
    const allyId = prevSorted.find((s) => s.clubId !== state.userClubId)?.clubId;
    const allyClub = allyId ? finalizedClubs.find((c) => c.id === allyId) : undefined;
    if (userClubNext) {
      nextChampionsLeague = buildChampionsLeagueTournament(userClubNext, nextSeason, [], allyClub);
    }
  }

  const nextNationalCup = buildNationalCupBracket(
    finalizedClubs,
    state.userClubId ?? finalizedClubs[0].id,
    nextSeason
  );

  const nextBase: GameState = {
    ...state,
    season: nextSeason,
    currentWeek: 1,
    clubs: finalizedClubs,
    fixtures: newFixtures,
    standings: newStandings,
    marketPlayers: updatedMarket,
    trainingDoneWeek: null,
    lastTrainingFocus: null,
    seasonSummary: null,
    fired,
    boardConfidence: fired ? 18 : 68,
    boardWarning: null,
    recentResults: [],
    pendingManagerOffer: null,
    incomingOffers: [],
    trophies: state.trophies + wonTrophy,
    championsLeague: nextChampionsLeague,
    nationalCup: nextNationalCup,
    lastOnlineReplay: null,
    earnedBadges: Array.from(nextBadges),
    news: [
      ...(freeAgentsReleased.length
        ? [createNews(1, nextSeason, 'transfer', `Sözleşmesi biten ${freeAgentsReleased.length} oyuncu serbest statüye geçti.`)]
        : []),
      ...(nextChampionsLeague
        ? [createNews(1, nextSeason, 'season', `Şampiyonlar Ligi'ne katıldınız! 32 takımlı "${nextChampionsLeague.tierLabel}" havuzunda kura çekildi.`)]
        : []),
      createNews(
        1,
        nextSeason,
        'season',
        `${nextSeason}. sezon başladı! Önceki sezon ödülü: ${formatTRY(summary.prizeMoney)}. Altyapıdan katılan: ${regenLog[0] ?? 'Yeni genç yetenek'}.`
      ),
      ...(retiredLog.length
        ? [createNews(1, nextSeason, 'season', `Emekli olan oyuncular: ${retiredLog.slice(0, 4).join(', ')}`)]
        : []),
      ...state.news,
    ].slice(0, 15),
  };
  const { prestigePoints, earnedBadges } = evaluatePrestigeAndBadges(nextBase);
  return { ...nextBase, prestigePoints, earnedBadges };
}

/**
 * Migrates older saves cleanly to copyright-free Anadolu Ligi names,
 * 5 tactic presets, and saved free-drag custom player coordinates.
 */
export function migrateGameState(raw: GameState): GameState {
  const hasLegacyIds = raw.clubs.some((c) => Boolean(LEGACY_CLUB_ID_MAP[c.id]));
  const mapId = (id: string | null): string | null => {
    if (!id) return null;
    return LEGACY_CLUB_ID_MAP[id] ?? id;
  };

  const usedNames = new Set<string>();
  const clubs: Club[] = raw.clubs.map((club, idx) => {
    const newId = LEGACY_CLUB_ID_MAP[club.id] ?? club.id;
    const seed = CLUB_SEEDS.find((s) => s.id === newId) ?? CLUB_SEEDS[idx];
    const isLegacyClub = Boolean(LEGACY_CLUB_ID_MAP[club.id]);

    const players: Player[] = club.players.map((p) => {
      if (isLegacyClub) {
        const fresh = generateFictionalName(usedNames, p.nationality === 'Türkiye');
        return { ...p, name: fresh.name, nationality: fresh.nationality };
      }
      usedNames.add(p.name);
      return p;
    });

    const tacticPreset = club.tacticPreset && TACTIC_PRESET_MAP[club.tacticPreset]
      ? club.tacticPreset
      : seed?.defaultTactic ?? 'dengeli';

    const presetFormation = FORMATIONS[club.formation] ? club.formation : TACTIC_PRESET_MAP[tacticPreset].formation;

    return {
      ...club,
      id: newId,
      name: isLegacyClub && seed ? seed.name : sanitizeCopyrightText(club.name),
      shortName: isLegacyClub && seed ? seed.shortName : sanitizeCopyrightText(club.shortName),
      shortCode: isLegacyClub && seed ? seed.shortCode : club.shortCode,
      city: isLegacyClub && seed ? seed.city : club.city,
      stadiumName: isLegacyClub && seed ? seed.stadiumName : sanitizeCopyrightText(club.stadiumName),
      primaryColor: isLegacyClub && seed ? seed.primaryColor : club.primaryColor,
      secondaryColor: isLegacyClub && seed ? seed.secondaryColor : club.secondaryColor,
      accentColor: isLegacyClub && seed ? seed.accentColor : club.accentColor,
      crestStyle: isLegacyClub && seed ? seed.crestStyle : club.crestStyle,
      formation: presetFormation,
      tacticPreset,
      customPositions: club.customPositions && typeof club.customPositions === 'object' ? club.customPositions : {},
      players: players.map((p) => {
        const iw = p.injuryWeeks ?? 0;
        const ih = typeof p.injuryHours === 'number' ? p.injuryHours : iw * INJURY_HOURS_PER_WEEK;
        return {
          ...p,
          injuryWeeks: ih > 0 ? Math.max(1, Math.ceil(ih / INJURY_HOURS_PER_WEEK)) : 0,
          injuryHours: ih,
          suspendedMatches: p.suspendedMatches ?? 0,
          redCards: p.redCards ?? 0,
          attributes: computePlayerAttributes(`${p.name}_${p.position}`, p.rating, p.group, p.age, p.attributes),
        };
      }),
      academyLevel: club.academyLevel ?? (club.reputation >= 85 ? 3 : club.reputation >= 74 ? 2 : 1),
      medicalLevel: club.medicalLevel ?? (club.reputation >= 85 ? 3 : club.reputation >= 74 ? 2 : 1),
      trainingLevel: club.trainingLevel ?? (club.reputation >= 85 ? 3 : club.reputation >= 74 ? 2 : 1),
      sponsorName: club.sponsorName ?? 'Anadolu Enerji',
      sponsorWeekly: club.sponsorWeekly ?? Math.round((club.reputation * 5200) / 10000) * 10000,
      winStreak: club.winStreak ?? 0,
    };
  });

  // Expand legacy 8-team saves seamlessly to 18 clubs
  const existingIds = new Set(clubs.map((c) => c.id));
  const wasExpandedFromSmallerLeague = clubs.length < CLUB_SEEDS.length;
  CLUB_SEEDS.forEach((seed, idx) => {
    if (!existingIds.has(seed.id)) {
      clubs.push(createClubFromSeed(seed, idx, usedNames));
      existingIds.add(seed.id);
    }
  });

  let fixtures = raw.fixtures.map((f) => ({
    ...f,
    homeClubId: mapId(f.homeClubId) ?? f.homeClubId,
    awayClubId: mapId(f.awayClubId) ?? f.awayClubId,
    weather:
      f.weather === 'day' || f.weather === 'night' || f.weather === 'rain'
        ? f.weather
        : rollFixtureWeather(),
  }));

  let standings = raw.standings.map((s) => ({
    ...s,
    clubId: mapId(s.clubId) ?? s.clubId,
  }));

  if (wasExpandedFromSmallerLeague) {
    // Ensure all 18 clubs appear in standings and regenerate full 34-week schedule cleanly
    const standingIds = new Set(standings.map((s) => s.clubId));
    clubs.forEach((c) => {
      if (!standingIds.has(c.id)) {
        standings.push({
          clubId: c.id,
          played: 0,
          won: 0,
          drawn: 0,
          lost: 0,
          goalsFor: 0,
          goalsAgainst: 0,
          points: 0,
        });
      }
    });
    fixtures = generateFixtures(clubs);
  }

  const marketPlayers = Array.isArray(raw.marketPlayers)
    ? raw.marketPlayers.map((mp) => {
        const base = !hasLegacyIds
          ? { ...mp, originClub: sanitizeCopyrightText(mp.originClub) }
          : (() => {
              const fresh = generateFictionalName(usedNames, mp.nationality === 'Türkiye');
              return {
                ...mp,
                name: fresh.name,
                nationality: fresh.nationality,
                originClub: getRandomExternalClub(),
              };
            })();
        return {
          ...base,
          attributes: computePlayerAttributes(`${base.name}_${base.position}`, base.rating, base.group, base.age, base.attributes),
        };
      })
    : generateMarketPlayers(15, clubs);

  const news = Array.isArray(raw.news)
    ? raw.news.map((n) => ({
        ...n,
        text: sanitizeCopyrightText(n.text),
      }))
    : [];

  const fired = raw.fired
    ? {
        ...raw.fired,
        message: sanitizeCopyrightText(raw.fired.message),
        offers: raw.fired.offers.map((o) => {
          const nid = mapId(o.clubId) ?? o.clubId;
          const seed = CLUB_SEEDS.find((s) => s.id === nid);
          return {
            ...o,
            clubId: nid,
            clubName: seed ? seed.name : sanitizeCopyrightText(o.clubName),
            stadiumName: seed ? seed.stadiumName : sanitizeCopyrightText(o.stadiumName),
            message: sanitizeCopyrightText(o.message),
          };
        }),
      }
    : null;

  const rawMigrated: GameState = {
    ...raw,
    userClubId: mapId(raw.userClubId),
    currentWeek: wasExpandedFromSmallerLeague ? 1 : raw.currentWeek,
    clubs,
    fixtures,
    standings,
    marketPlayers,
    news,
    fired,
    boardConfidence: typeof raw.boardConfidence === 'number' ? raw.boardConfidence : 65,
    boardWarning: raw.boardWarning ?? null,
    recentResults: Array.isArray(raw.recentResults) ? raw.recentResults.slice(-5) : [],
    pendingManagerOffer: raw.pendingManagerOffer ?? null,
    incomingOffers: Array.isArray(raw.incomingOffers)
      ? (() => {
          const nowTs = Date.now();
          return raw.incomingOffers
            .map((o) => {
              const createdAt = typeof o.createdAt === 'number' ? o.createdAt : nowTs;
              const expiresAt = typeof o.expiresAt === 'number' ? o.expiresAt : createdAt + INCOMING_OFFER_TTL_MS;
              return { ...o, createdAt, expiresAt, sourceType: o.sourceType ?? 'ai' };
            })
            .filter((o) => o.expiresAt > nowTs);
        })()
      : [],
    transferListings: Array.isArray(raw.transferListings) ? raw.transferListings : [],
    clTrophies: typeof raw.clTrophies === 'number' ? raw.clTrophies : 0,
    cupTrophies: typeof raw.cupTrophies === 'number' ? raw.cupTrophies : 0,
    leagueRoomCode: raw.leagueRoomCode,
    leagueRoomName: raw.leagueRoomName,
    claimedClubs: raw.claimedClubs,
    championsLeague: raw.championsLeague ?? null,
    nationalCup:
      raw.nationalCup ??
      buildNationalCupBracket(clubs, mapId(raw.userClubId) ?? clubs[0].id, raw.season || 1),
    vipActive: Boolean(raw.vipActive),
    vipExpiresAt: raw.vipExpiresAt ?? null,
    diamonds: typeof raw.diamonds === 'number' ? raw.diamonds : 0,
    adCooldownUntil: typeof raw.adCooldownUntil === 'number' ? raw.adCooldownUntil : 0,
    lastScoutNote: raw.lastScoutNote ?? null,
    gameMode: raw.gameMode ?? 'career',
    onlineNextMatchAt:
      typeof raw.onlineNextMatchAt === 'number'
        ? raw.onlineNextMatchAt
        : getNextDailyMatchTimestamp(),
    onlineCupDay: getDaytimeCompetitionForDate() === 'cup',
    onlineDaytimeCompetition: getDaytimeCompetitionForDate(),
    onlineLastPlayedDate: raw.onlineLastPlayedDate ?? null,
    onlineLastDaytimeDate: raw.onlineLastDaytimeDate ?? null,
    onlineBonusActive: Boolean(raw.onlineBonusActive),
    lastOnlineReplay: raw.lastOnlineReplay ?? null,
    lastNaturalRegenAt:
      typeof raw.lastNaturalRegenAt === 'number' && raw.lastNaturalRegenAt > 0
        ? raw.lastNaturalRegenAt
        : Date.now(),
    hourlyRegenCarry: raw.hourlyRegenCarry ?? { fitness: 0, morale: 0, injury: 0 },
    healthKits: typeof raw.healthKits === 'number' ? raw.healthKits : 0,
    moraleKits: typeof raw.moraleKits === 'number' ? raw.moraleKits : 0,
    teamTrainingFreeDate: raw.teamTrainingFreeDate ?? null,
    indivTrainingFreeDate: raw.indivTrainingFreeDate ?? null,
    dailyLoginStreak: typeof raw.dailyLoginStreak === 'number' ? raw.dailyLoginStreak : 0,
    lastDailyClaimDate: raw.lastDailyClaimDate ?? null,
    inviteCode: raw.inviteCode || generateInviteCode(raw.manager?.name || 'MK'),
    inviteRewardCount: typeof raw.inviteRewardCount === 'number' ? raw.inviteRewardCount : 0,
    redeemedInviteCode: raw.redeemedInviteCode ?? null,
    winBonusActive: Boolean(raw.winBonusActive),
    secretCampActive: Boolean(raw.secretCampActive),
    prestigePoints: typeof raw.prestigePoints === 'number' ? raw.prestigePoints : 0,
    earnedBadges: Array.isArray(raw.earnedBadges) ? raw.earnedBadges : [],
    totalWins: typeof raw.totalWins === 'number' ? raw.totalWins : 0,
    totalGoalsScored: typeof raw.totalGoalsScored === 'number' ? raw.totalGoalsScored : 0,
    youthDevelopedCount: typeof raw.youthDevelopedCount === 'number' ? raw.youthDevelopedCount : 0,
    pressHeadlines: Array.isArray(raw.pressHeadlines) ? raw.pressHeadlines.slice(0, 15) : [],
  };

  const { nextState: afterExpire } = expireTransferListings(rawMigrated, Date.now());
  const seeded = seedAiTransferListings(
    afterExpire.clubs,
    afterExpire.transferListings ?? [],
    afterExpire.userClubId,
    Date.now(),
    4
  );
  return {
    ...afterExpire,
    clubs: seeded.clubs,
    transferListings: seeded.listings,
  };
}

/**
 * Lightweight sanitizer applied before EVERY LocalStorage and Cloud save:
 * - Strictly stores only the LAST 1 match replay (capped events)
 * - Drops oversized stale arrays & expired offers
 * - Prevents negative club budgets / diamonds from persisting
 */
export function pruneStateForStorage(state: GameState): GameState {
  const nowTs = Date.now();
  const prunedReplay = state.lastOnlineReplay
    ? {
        ...state.lastOnlineReplay,
        events: Array.isArray(state.lastOnlineReplay.events)
          ? state.lastOnlineReplay.events.slice(-30)
          : [],
      }
    : null;
  const prunedOffers = Array.isArray(state.incomingOffers)
    ? state.incomingOffers
        .filter((o) => {
          const exp = o.expiresAt ?? (o.createdAt ?? nowTs) + INCOMING_OFFER_TTL_MS;
          return exp > nowTs;
        })
        .slice(0, 5)
    : [];
  const prunedListings = Array.isArray(state.transferListings)
    ? state.transferListings.slice(0, 24)
    : [];
  const prunedClubs = Array.isArray(state.clubs)
    ? state.clubs.map((c) => ({
        ...c,
        budget: Math.max(0, Number.isFinite(c.budget) ? c.budget : 0),
      }))
    : state.clubs;
  return {
    ...state,
    clubs: prunedClubs,
    diamonds: Math.max(0, Math.round(Number.isFinite(state.diamonds ?? 0) ? (state.diamonds ?? 0) : 0)),
    news: Array.isArray(state.news) ? state.news.slice(0, 15) : [],
    recentResults: Array.isArray(state.recentResults) ? state.recentResults.slice(-5) : [],
    incomingOffers: prunedOffers,
    transferListings: prunedListings,
    lastOnlineReplay: prunedReplay,
  };
}

export function saveGameToStorage(state: GameState, mode?: GameMode): number {
  const savedAt = Date.now();
  const resolvedMode: GameMode = mode ?? state.gameMode ?? 'career';
  const pruned = pruneStateForStorage(state);
  const payload: GameState = { ...pruned, gameMode: resolvedMode, lastSavedAt: savedAt };
  localStorage.setItem(getStorageKeyForMode(resolvedMode), JSON.stringify(payload));
  return savedAt;
}

export function loadGameFromStorage(mode: GameMode = 'career'): GameState | null {
  try {
    const raw = localStorage.getItem(getStorageKeyForMode(mode));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GameState;
    if (!parsed || !Array.isArray(parsed.clubs) || parsed.clubs.length < 8) {
      return null;
    }
    return migrateGameState({ ...parsed, gameMode: mode });
  } catch {
    return null;
  }
}

export function validateImportedSave(rawJson: string): { ok: true; state: GameState } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(rawJson) as GameState;
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'Geçersiz JSON dosya yapısı.' };
    }
    if (!Array.isArray(parsed.clubs) || parsed.clubs.length < 8) {
      return { ok: false, error: 'Yedek dosyasında geçerli Anadolu Ligi kulüpleri bulunamadı.' };
    }
    if (!Array.isArray(parsed.fixtures) || !Array.isArray(parsed.standings)) {
      return { ok: false, error: 'Fikstür veya puan durumu verisi eksik.' };
    }
    const migrated = migrateGameState(parsed);
    return {
      ok: true,
      state: {
        ...migrated,
        marketResetAt: typeof migrated.marketResetAt === 'number' ? migrated.marketResetAt : Date.now() + MARKET_REFRESH_MS,
        lastSavedAt: Date.now(),
      },
    };
  } catch {
    return { ok: false, error: 'JSON dosyası okunamadı. Dosya bozuk olabilir.' };
  }
}
