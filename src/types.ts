export type PositionCode =
  | 'KL'
  | 'SLB'
  | 'STP'
  | 'SĞB'
  | 'MDO'
  | 'MO'
  | 'MOO'
  | 'SLK'
  | 'SĞK'
  | 'SNT';

export type PositionGroup = 'GK' | 'DEF' | 'MID' | 'FWD';

export type Formation = '4-2-4' | '4-3-3' | '4-4-2' | '4-2-3-1' | '5-3-2';

export type TacticPresetId =
  | 'asiri_hucum'
  | 'hucum'
  | 'dengeli'
  | 'kontra_atak'
  | 'kati_savunma';

export interface TacticPreset {
  id: TacticPresetId;
  name: string;
  shortName: string;
  formation: Formation;
  description: string;
  /** 0.35 (deep) to 0.85 (high press) */
  pressDistance: number;
  /** horizontal forward push when attacking (-0.08 to +0.16) */
  attackPush: number;
  /** defensive block shift (-0.12 to +0.08) */
  defendLine: number;
  /** shot likelihood multiplier (0.7 to 1.4) */
  shootTendency: number;
  /** passing chain target length before trying breakthrough */
  passTendency: number;
}

export interface CustomCoord {
  /** normalized horizontal own-goal->opponent-goal coordinate (0.04..0.94) */
  x: number;
  /** normalized vertical top->bottom coordinate (0.06..0.94) */
  y: number;
}

export type MatchTactic = TacticPresetId;

export type TrainingFocus = 'Kondisyon' | 'Hücum' | 'Savunma' | 'Genç Gelişim';

export type NavSection =
  | 'hub'
  | 'dashboard'
  | 'squad'
  | 'stadium'
  | 'match'
  | 'league'
  | 'champions'
  | 'cup'
  | 'transfer'
  | 'training'
  | 'season'
  | 'leaderboard'
  | 'account';

export type GameMode = 'online' | 'career';

export interface FriendlyMatchReport {
  id: string;
  homeName: string;
  awayName: string;
  homeCode: string;
  awayCode: string;
  homeColor: string;
  awayColor: string;
  homeGoals: number;
  awayGoals: number;
  homeShots: number;
  awayShots: number;
  homePoss: number;
  awayPoss: number;
  events: Array<{
    minute: number;
    text: string;
    team: 'home' | 'away';
    kind: 'goal' | 'chance' | 'save' | 'post';
  }>;
  playedAt: number;
}

export interface MatchSummaryStats {
  homeShots: number;
  awayShots: number;
  homeOnTarget: number;
  awayOnTarget: number;
  homeCorners: number;
  awayCorners: number;
  homePossession: number;
  awayPossession: number;
  homeYellows: number;
  awayYellows: number;
  homeReds: number;
  awayReds: number;
}

export interface LiveMatchSyncState {
  matchKey: string;
  roomCode: string;
  competition: 'league' | 'cup' | 'champions';
  homeClubId: string;
  awayClubId: string;
  status: 'live' | 'finished';
  kickoffAtMs: number;
  homeTactic: TacticPresetId;
  awayTactic: TacticPresetId;
  homeSubs: string[]; // "outId|inId|minute"
  awaySubs: string[]; // "outId|inId|minute"
  homeGoals: number;
  awayGoals: number;
  ownerId: string;
  updatedBy: string;
}

export interface OnlineMatchReplay {
  fixtureId: string;
  competition: 'league' | 'champions' | 'cup';
  dateKey: string;
  homeClubId: string;
  awayClubId: string;
  homeName: string;
  awayName: string;
  homeCode: string;
  awayCode: string;
  homeColor: string;
  awayColor: string;
  homeGoals: number;
  awayGoals: number;
  bonusApplied: boolean;
  events: MatchEvent[];
  goalScorers: Array<{ clubId: string; playerName: string; assistName?: string }>;
  attendance: number;
  ticketIncome: number;
  playedAt: number;
  stats?: MatchSummaryStats;
}

export interface PlayerAttributes {
  pace: number;       // Hız
  shooting: number;   // Şut
  passing: number;    // Pas
  dribbling: number;  // Top Sürme
  defending: number;  // Defans
  physical: number;   // Fizik
}

export interface CompetitionCareerStat {
  matches: number;
  goals: number;
  assists: number;
}

export interface PlayerCareerStats {
  league: CompetitionCareerStat;
  champions: CompetitionCareerStat;
  cup: CompetitionCareerStat;
  trophies: string[];
}

export interface Player {
  id: string;
  name: string;
  age: number;
  nationality: string;
  position: PositionCode;
  group: PositionGroup;
  shirtNumber: number;
  rating: number;
  potential: number;
  fitness: number;
  /** Physical health condition 0..100 (drains -5 on training, recovers +1/hr or with Sağlık Kiti) */
  health?: number;
  form: number;
  morale: number;
  marketValue: number;
  wage: number;
  contractYears: number;
  isStarter: boolean;
  slotIndex: number | null; // 0..10 for starters, null for bench
  goals: number;
  assists: number;
  yellowCards: number;
  devProgress: number; // 0..100 toward next +1 rating
  isRegen?: boolean;
  /** Last up to 5 match performance ratings (5.0..10.0) */
  recentRatings?: number[];
  lastRating?: number;
  avgRating?: number;
  /** Original purchase fee (undefined for initial squad players) */
  purchasePrice?: number;
  /** Remaining weeks out injured (0 or undefined = healthy) */
  injuryWeeks?: number;
  /** Remaining real-time injury hours (synced with injuryWeeks; 24h per week) */
  injuryHours?: number;
  /** Remaining matches suspended due to red card or yellow accumulation */
  suspendedMatches?: number;
  /** Season red card count */
  redCards?: number;
  /** Detailed 6 core attributes */
  attributes?: PlayerAttributes;
  /** Historical competition appearance/goal/assist records & honors */
  careerStats?: PlayerCareerStats;
  /** 1-season loan flags */
  isLoaned?: boolean;
  loanFromClubId?: string;
  loanFromClubName?: string;
  loanExpiresSeason?: number;
}

export interface WeeklyFinanceBreakdown {
  week: number;
  ticketIncome: number;
  sponsorIncome: number;
  jerseyIncome: number;
  vipBonus: number;
  totalIncome: number;
  wageExpense: number;
  maintenanceExpense: number;
  travelExpense: number;
  totalExpense: number;
  net: number;
}

export interface Club {
  id: string;
  name: string;
  shortName: string;
  shortCode: string;
  city: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  crestStyle: 'shield' | 'stripes' | 'diamond' | 'halves' | 'cross' | 'chevron';
  budget: number;
  reputation: number; // 1..100
  stadiumName: string;
  stadiumCapacity: number;
  stadiumLevel: number;
  ticketPrice: number;
  formation: Formation;
  tacticPreset: TacticPresetId;
  /** Saved free-dragged coordinates keyed by player.id */
  customPositions: Record<string, CustomCoord>;
  players: Player[];
  /** Campus facility levels (1..10) */
  academyLevel?: number;
  medicalLevel?: number;
  trainingLevel?: number;
  /** Active weekly sponsor deal */
  sponsorName?: string;
  sponsorWeekly?: number;
  /** Consecutive wins counter for jersey sales */
  winStreak?: number;
  /** Last processed weekly income/expense report */
  lastWeekFinance?: WeeklyFinanceBreakdown;
  /** Cosmetic customization */
  crestShape?: 'shield' | 'circle' | 'diamond' | 'hex' | 'crown';
  kitPattern?: 'solid' | 'stripes' | 'sash' | 'half' | 'chevron' | 'hoops';
  unlockedCrests?: string[];
  unlockedKits?: string[];
}

export interface ActiveBid {
  offerAmount: number;
  askingPrice: number;
  lastCounterAmount: number | null;
  rounds: number;
  patience: number; // 0..100
  status: 'negotiating' | 'accepted' | 'rejected';
  message: string;
  createdAt: number;
}

export interface MarketPlayer {
  id: string;
  name: string;
  age: number;
  nationality: string;
  position: PositionCode;
  group: PositionGroup;
  rating: number;
  potential: number;
  askingPrice: number;
  wage: number;
  contractYears: number;
  originClub: string;
  originClubId?: string; // Set when listed from one of the league clubs
  isRegen?: boolean;
  isFreeAgent?: boolean;
  attributes?: PlayerAttributes;
  bid: ActiveBid | null;
}

export interface CLTeam {
  id: string;
  name: string;
  shortName: string;
  shortCode: string;
  leagueLabel: string;
  primaryColor: string;
  secondaryColor: string;
  rating: number;
  isUser?: boolean;
  isHuman?: boolean;
  groupId?: string;
}

export interface CLStandingRow {
  teamId: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
}

export interface CLMatch {
  id: string;
  stage: 'group' | 'r16' | 'qf' | 'sf' | 'final';
  round: number; // group: 1..3, knockout: 4=r16, 5=qf, 6=sf, 7=final
  groupId?: string;
  homeTeamId: string;
  awayTeamId: string;
  played: boolean;
  homeGoals: number;
  awayGoals: number;
  winnerTeamId?: string;
  penalties?: string;
}

export interface CLGroup {
  id: string; // 'A'..'H'
  teamIds: string[];
  standings: CLStandingRow[];
}

export interface ChampionsLeagueState {
  season: number;
  poolId: string;
  tierLabel: string;
  qualified: boolean;
  stage: 'group' | 'r16' | 'qf' | 'sf' | 'final' | 'finished';
  round: number; // 1..3 group, 4=r16, 5=qf, 6=sf, 7=final, 8=done
  teams: CLTeam[];
  groups: CLGroup[];
  matches: CLMatch[];
  userTeamId: string;
  championTeamId?: string;
  eliminated: boolean;
  earnedCash: number;
  earnedDiamonds: number;
  lastResultNote?: string;
}

export type CupStage = 'r16' | 'qf' | 'sf' | 'final' | 'finished';

export interface CupMatch {
  id: string;
  stage: Exclude<CupStage, 'finished'>;
  round: number; // 1=r16, 2=qf, 3=sf, 4=final
  homeClubId: string;
  awayClubId: string;
  homeName: string;
  awayName: string;
  homeCode: string;
  awayCode: string;
  homeColor: string;
  awayColor: string;
  played: boolean;
  homeGoals: number;
  awayGoals: number;
  winnerClubId?: string;
  penalties?: string;
}

export interface NationalCupState {
  season: number;
  stage: CupStage;
  round: number; // 1..4, 5=finished
  matches: CupMatch[];
  championClubId?: string;
  championName?: string;
  eliminated: boolean;
  earnedCash: number;
  lastResultNote?: string;
}

export interface LeagueRoomInfo {
  code: string;
  name: string;
  claimedClubs: Record<string, { managerName: string; ownerId: string }>;
}

export interface LeagueChatMessage {
  id: string;
  ownerId: string;
  roomCode: string;
  senderName: string;
  clubShort: string;
  text: string;
  createdAt: number;
}

export interface GlobalChatMessage {
  id: string;
  ownerId: string;
  scope: 'global';
  senderName: string;
  clubShort: string;
  text: string;
  createdAt: number;
}

export interface DirectThreadSummary {
  threadId: string;
  participants: string[];
  participantNames: Record<string, string>;
  participantClubs: Record<string, string>;
  lastMessage: string;
  lastSenderId: string;
  updatedAt: number;
}

export interface DirectMessage {
  id: string;
  threadId: string;
  senderId: string;
  senderName: string;
  clubShort: string;
  participants: string[];
  text: string;
  createdAt: number;
}

export interface DirectChatTarget {
  uid: string;
  name: string;
  clubShort: string;
}

export interface PressHeadline {
  id: string;
  week: number;
  season: number;
  headline: string;
  subline: string;
  tag: 'LİG' | 'KUPA' | 'AVRUPA' | 'TRANSFER';
  createdAt: number;
}

export interface LeaderboardEntry {
  ownerId: string;
  managerName: string;
  clubName: string;
  clubCode: string;
  primaryColor: string;
  prestigePoints: number;
  trophies: number;
  clTrophies: number;
  cupTrophies: number;
  badges: string[];
  season: number;
  updatedAt?: number;
}

export interface Fixture {
  id: string;
  week: number; // 1..34 (18-team double round-robin)
  homeClubId: string;
  awayClubId: string;
  played: boolean;
  homeGoals: number;
  awayGoals: number;
  attendance: number;
  ticketIncome: number;
  weather: WeatherMode;
}

export interface Standing {
  clubId: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
}

export type WeatherMode = 'day' | 'night' | 'rain';

export interface ReactionBubble {
  id: string;
  playerId: string;
  text: string;
  variant: 'pass' | 'tackle' | 'save' | 'dribble' | 'post' | 'goal' | 'card';
  expiresAt: number; // ms epoch or sim clock seconds
  duration: number;
}

export interface MatchEvent {
  minute: number;
  type:
    | 'goal'
    | 'chance'
    | 'save'
    | 'yellow'
    | 'red'
    | 'post'
    | 'sub'
    | 'whistle'
    | 'pass'
    | 'throw_in'
    | 'corner'
    | 'goal_kick'
    | 'free_kick';
  clubId: string;
  playerName?: string;
  assistName?: string;
  text: string;
}

export interface LiveMatchResult {
  fixtureId: string;
  homeClubId: string;
  awayClubId: string;
  homeGoals: number;
  awayGoals: number;
  attendance: number;
  ticketIncome: number;
  events: MatchEvent[];
  goalScorers: Array<{ clubId: string; playerName: string; assistName?: string }>;
  /** Optional playerId -> match rating (5.0..10.0) computed from live match events */
  playerRatings?: Record<string, number>;
  /** Optional per-player live match end fitness & disciplinary state */
  playerMatchStats?: Record<string, { fitness: number; yellowCards: number; sentOff: boolean }>;
  /** Optional match summary stats for post-match summary screen */
  stats?: MatchSummaryStats;
}

export interface NewsItem {
  id: string;
  week: number;
  season: number;
  category: 'transfer' | 'match' | 'stadium' | 'training' | 'season' | 'board';
  text: string;
  timestamp: number;
}

export interface JobOffer {
  clubId: string;
  clubName: string;
  budget: number;
  reputation: number;
  stadiumName: string;
  message: string;
}

export interface ExpiringPlayerDecision {
  playerId: string;
  name: string;
  age: number;
  position: PositionCode;
  rating: number;
  renewalFee: number;
  newWage: number;
  decision: 'pending' | 'renew' | 'release';
}

export interface SeasonSummary {
  season: number;
  finalRank: number;
  championName: string;
  prizeMoney: number;
  retiredPlayers: Array<{ clubName: string; playerName: string; age: number }>;
  newRegens: Array<{ clubName: string; playerName: string; position: PositionCode; rating: number; potential: number }>;
  expiringPlayers: ExpiringPlayerDecision[];
  isLastPlace: boolean;
  qualifiedForCL?: boolean;
}

export interface ManagerProfile {
  name: string;
  email: string;
  phone?: string;
  authMethod?: 'google' | 'email' | 'phone' | 'local';
}

export interface FiredState {
  reason: 'budget' | 'relegation' | 'confidence' | 'warning_expired';
  message: string;
  offers: JobOffer[];
}

export interface BoardWarning {
  active: boolean;
  weeksLeft: number;
  reason: 'budget' | 'results' | 'both';
  message: string;
  triggeredWeek: number;
}

export interface ManagerJobOffer {
  clubId: string;
  clubName: string;
  shortName: string;
  budget: number;
  reputation: number;
  stadiumName: string;
  targetText: string;
  message: string;
  offeredWeek: number;
}

export interface IncomingTransferOffer {
  id: string;
  playerId: string;
  playerName: string;
  position: PositionCode;
  group: PositionGroup;
  rating: number;
  avgRating: number;
  biddingClubId: string;
  biddingClubName: string;
  biddingClubShort: string;
  fee: number;
  negotiatedCount: number;
  week: number;
  marketValue?: number;
  purchasePrice?: number;
  potential?: number;
  createdAt?: number;
  expiresAt?: number;
  sourceType?: 'ai' | 'player';
  lastCounterFee?: number;
  counterNote?: string;
}

export interface TransferListing {
  id: string;
  player: Player;
  sellerClubId: string;
  sellerClubName: string;
  sellerClubShort: string;
  sellerPrimaryColor?: string;
  sellerSecondaryColor?: string;
  askingPrice: number;
  listedAt: number;
  expiresAt: number;
}

export interface GameState {
  version: number;
  started: boolean;
  userClubId: string | null;
  season: number;
  currentWeek: number; // 1..34, 35 means season finished
  clubs: Club[];
  fixtures: Fixture[];
  standings: Standing[];
  marketPlayers: MarketPlayer[];
  marketResetAt: number; // epoch ms for 1-hour countdown
  trainingDoneWeek: number | null;
  lastTrainingFocus: TrainingFocus | null;
  news: NewsItem[];
  manager: ManagerProfile;
  fired: FiredState | null;
  boardConfidence: number; // 0..100
  boardWarning: BoardWarning | null;
  recentResults: Array<'W' | 'D' | 'L'>;
  pendingManagerOffer: ManagerJobOffer | null;
  incomingOffers: IncomingTransferOffer[];
  transferListings?: TransferListing[];
  seasonSummary: SeasonSummary | null;
  soundMuted: boolean;
  lastSavedAt: number | null;
  trophies: number;
  clTrophies?: number;
  cupTrophies?: number;
  leagueRoomCode?: string;
  leagueRoomName?: string;
  claimedClubs?: Record<string, { managerName: string; ownerId: string }>;
  championsLeague?: ChampionsLeagueState | null;
  nationalCup?: NationalCupState | null;
  vipActive?: boolean;
  vipExpiresAt?: number | null;
  vipBonusClaimed?: boolean;
  diamonds?: number;
  adCooldownUntil?: number;
  lastScoutNote?: string | null;
  gameMode?: GameMode;
  onlineNextMatchAt?: number;
  onlineCupDay?: boolean;
  onlineDaytimeCompetition?: 'champions' | 'cup';
  onlineLastPlayedDate?: string | null;
  onlineLastDaytimeDate?: string | null;
  onlineBonusActive?: boolean;
  lastOnlineReplay?: OnlineMatchReplay | null;
  lastStandardScoutWeek?: number | null;
  lastVipScoutWeek?: number | null;
  /** System clock epoch ms of last hourly natural regeneration tick */
  lastNaturalRegenAt?: number;
  /** Fractional carry accumulator so VIP +20% regen speed stays exact every hour */
  hourlyRegenCarry?: { fitness: number; morale: number; injury: number };
  /** Consumable recovery kits (earned from invites / 7-day calendar, ZERO free diamonds) */
  healthKits?: number;
  moraleKits?: number;
  /** Free 1/day training trackers (YYYY-MM-DD) */
  teamTrainingFreeDate?: string | null;
  indivTrainingFreeDate?: string | null;
  /** 7-day consecutive login calendar */
  dailyLoginStreak?: number;
  lastDailyClaimDate?: string | null;
  /** Friend referral invite code & redemption tracking */
  inviteCode?: string;
  inviteRewardCount?: number;
  redeemedInviteCode?: string | null;
  /** Tactical match-day edge modifiers */
  winBonusActive?: boolean;
  secretCampActive?: boolean;
  /** Global Top 100 leaderboard prestige & earned badges */
  prestigePoints?: number;
  earnedBadges?: string[];
  totalWins?: number;
  totalGoalsScored?: number;
  youthDevelopedCount?: number;
  /** Auto-generated weekly press headlines */
  pressHeadlines?: PressHeadline[];
}

export interface FormationSlot {
  label: PositionCode;
  group: PositionGroup;
  /** normalized pitch coords for home side attacking left -> right (x in 0..1, y in 0..1) */
  x: number;
  y: number;
  /** tactical pitch vertical coords (tx in 0..1 left-right, ty in 0..1 top-bottom) */
  tx: number;
  ty: number;
}
