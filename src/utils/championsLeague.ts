import {
  ChampionsLeagueState,
  CLGroup,
  CLMatch,
  CLStandingRow,
  CLTeam,
  Club,
} from '../types';
import { getClubRating } from './engine';

export interface CLPoolEntry {
  id: string;
  name: string;
  shortName: string;
  shortCode: string;
  leagueLabel: string;
  primaryColor: string;
  secondaryColor: string;
  rating: number;
  season: number;
  ownerId: string;
}

const INTERNATIONAL_BOT_CHAMPIONS: Array<Omit<CLTeam, 'id' | 'isUser' | 'isHuman' | 'groupId'>> = [
  { name: 'Kuzey Işıkları FC', shortName: 'Kuzey Işıkları', shortCode: 'KZI', leagueLabel: 'Nordik Ligi', primaryColor: '#1E40AF', secondaryColor: '#E0F2FE', rating: 81 },
  { name: 'İberia Altın SK', shortName: 'İberia Altın', shortCode: 'IBA', leagueLabel: 'İberia Ligi', primaryColor: '#B91C1C', secondaryColor: '#FDE047', rating: 84 },
  { name: 'Alp Zirve United', shortName: 'Alp Zirve', shortCode: 'ALZ', leagueLabel: 'Alp Ligi', primaryColor: '#0F172A', secondaryColor: '#FFFFFF', rating: 80 },
  { name: 'Ren Vadi FK', shortName: 'Ren Vadi', shortCode: 'RNV', leagueLabel: 'Orta Avrupa', primaryColor: '#C2410C', secondaryColor: '#FEF3C7', rating: 82 },
  { name: 'Lombardia Gücü', shortName: 'Lombardia', shortCode: 'LMB', leagueLabel: 'Akdeniz Ligi', primaryColor: '#1D4ED8', secondaryColor: '#0F172A', rating: 83 },
  { name: 'Seine Şahinleri', shortName: 'Seine', shortCode: 'SEN', leagueLabel: 'Batı Ligi', primaryColor: '#312E81', secondaryColor: '#F87171', rating: 82 },
  { name: 'Thames Liman FC', shortName: 'Thames', shortCode: 'THM', leagueLabel: 'Ada Ligi', primaryColor: '#991B1B', secondaryColor: '#F8FAFC', rating: 85 },
  { name: 'Lizbon Rüzgarı', shortName: 'Lizbon', shortCode: 'LZB', leagueLabel: 'Atlas Ligi', primaryColor: '#047857', secondaryColor: '#FFFFFF', rating: 79 },
  { name: 'Hollanda Lale SC', shortName: 'Lale SC', shortCode: 'LAL', leagueLabel: 'Kıyı Ligi', primaryColor: '#EA580C', secondaryColor: '#0F172A', rating: 78 },
  { name: 'Tuna Yıldızı FK', shortName: 'Tuna Yıldızı', shortCode: 'TNY', leagueLabel: 'Balkan Ligi', primaryColor: '#6D28D9', secondaryColor: '#FDE68A', rating: 77 },
  { name: 'Vistül Kartalları', shortName: 'Vistül', shortCode: 'VST', leagueLabel: 'Doğu Ligi', primaryColor: '#DC2626', secondaryColor: '#F1F5F9', rating: 75 },
  { name: 'Ege Ada SK', shortName: 'Ege Ada', shortCode: 'EGA', leagueLabel: 'Güney Ligi', primaryColor: '#0284C7', secondaryColor: '#FFFFFF', rating: 76 },
  { name: 'Pireneler FK', shortName: 'Pireneler', shortCode: 'PRN', leagueLabel: 'İberia Ligi', primaryColor: '#7C2D12', secondaryColor: '#FACC15', rating: 78 },
  { name: 'Brüksel Şovalye', shortName: 'Brüksel', shortCode: 'BRX', leagueLabel: 'Benelüks', primaryColor: '#4338CA', secondaryColor: '#E2E8F0', rating: 77 },
  { name: 'Kelt Yeşil United', shortName: 'Kelt Yeşil', shortCode: 'KLT', leagueLabel: 'Ada Ligi', primaryColor: '#15803D', secondaryColor: '#FFFFFF', rating: 76 },
  { name: 'Bohemya Çelik SK', shortName: 'Bohemya', shortCode: 'BHM', leagueLabel: 'Orta Avrupa', primaryColor: '#9F1239', secondaryColor: '#F1F5F9', rating: 75 },
  { name: 'Fjord Fırtına', shortName: 'Fjord', shortCode: 'FJR', leagueLabel: 'Nordik Ligi', primaryColor: '#0369A1', secondaryColor: '#FDE047', rating: 74 },
  { name: 'Sava Gücü FK', shortName: 'Sava Gücü', shortCode: 'SVG', leagueLabel: 'Balkan Ligi', primaryColor: '#1E293B', secondaryColor: '#38BDF8', rating: 74 },
  { name: 'Sicilya Ateşi', shortName: 'Sicilya', shortCode: 'SCL', leagueLabel: 'Akdeniz Ligi', primaryColor: '#BE123C', secondaryColor: '#0F172A', rating: 76 },
  { name: 'Lyon Gümüş SK', shortName: 'Lyon Gümüş', shortCode: 'LYG', leagueLabel: 'Batı Ligi', primaryColor: '#2563EB', secondaryColor: '#F8FAFC', rating: 78 },
  { name: 'Rheinland FK', shortName: 'Rheinland', shortCode: 'RHL', leagueLabel: 'Orta Avrupa', primaryColor: '#B45309', secondaryColor: '#FFFFFF', rating: 79 },
  { name: 'Porto Mavi SC', shortName: 'Porto Mavi', shortCode: 'PRM', leagueLabel: 'Atlas Ligi', primaryColor: '#1D4ED8', secondaryColor: '#BAE6FD', rating: 80 },
  { name: 'Yorkshire Rovers', shortName: 'Yorkshire', shortCode: 'YRK', leagueLabel: 'Ada Ligi', primaryColor: '#4F46E5', secondaryColor: '#FDE047', rating: 80 },
  { name: 'Andaluz Güneş', shortName: 'Andaluz', shortCode: 'AND', leagueLabel: 'İberia Ligi', primaryColor: '#059669', secondaryColor: '#FFFFFF', rating: 78 },
  { name: 'Piemonte Siyah', shortName: 'Piemonte', shortCode: 'PMT', leagueLabel: 'Akdeniz Ligi', primaryColor: '#111827', secondaryColor: '#E5E7EB', rating: 82 },
  { name: 'Krakow Beyaz', shortName: 'Krakow', shortCode: 'KRK', leagueLabel: 'Doğu Ligi', primaryColor: '#E11D48', secondaryColor: '#F8FAFC', rating: 74 },
  { name: 'Malmö Buzul SK', shortName: 'Malmö Buzul', shortCode: 'MLB', leagueLabel: 'Nordik Ligi', primaryColor: '#0EA5E9', secondaryColor: '#FFFFFF', rating: 75 },
  { name: 'Karpat Ayısı FK', shortName: 'Karpat', shortCode: 'KRP', leagueLabel: 'Doğu Ligi', primaryColor: '#92400E', secondaryColor: '#FEF3C7', rating: 73 },
  { name: 'Atina Liman', shortName: 'Atina Liman', shortCode: 'ATL', leagueLabel: 'Güney Ligi', primaryColor: '#1E3A8A', secondaryColor: '#FBBF24', rating: 76 },
  { name: 'Zürih Kronos', shortName: 'Zürih', shortCode: 'ZRH', leagueLabel: 'Alp Ligi', primaryColor: '#0F766E', secondaryColor: '#F8FAFC', rating: 75 },
  { name: 'Valencia Turuncu', shortName: 'Turuncu SC', shortCode: 'TRN', leagueLabel: 'İberia Ligi', primaryColor: '#F97316', secondaryColor: '#0F172A', rating: 79 },
  { name: 'İskoç Kırağı FC', shortName: 'Kırağı FC', shortCode: 'KRG', leagueLabel: 'Ada Ligi', primaryColor: '#0E7490', secondaryColor: '#E2E8F0', rating: 74 },
];

export const CL_STAGE_LABELS: Record<ChampionsLeagueState['stage'], string> = {
  group: 'Grup Aşaması',
  r16: 'Son 16 Turu',
  qf: 'Çeyrek Final',
  sf: 'Yarı Final',
  final: 'Büyük Final',
  finished: 'Turnuva Tamamlandı',
};

export function getTierLabel(rating: number): string {
  if (rating >= 80) return 'Elit Havuz (80+ Güç)';
  if (rating >= 74) return 'Şampiyonlar Havuzu (74–79)';
  return 'Yükselen Yıldızlar Havuzu (<74)';
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function sortCLStandings(rows: CLStandingRow[]): CLStandingRow[] {
  return [...rows].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    const gdA = a.goalsFor - a.goalsAgainst;
    const gdB = b.goalsFor - b.goalsAgainst;
    if (gdB !== gdA) return gdB - gdA;
    if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
    return a.teamId.localeCompare(b.teamId);
  });
}

function simulateScore(homeRating: number, awayRating: number): { hg: number; ag: number } {
  const diff = (homeRating + 1.2 - awayRating) / 7.5;
  const lambdaH = Math.max(0.4, 1.48 + diff);
  const lambdaA = Math.max(0.35, 1.22 - diff);
  const poisson = (lam: number) => {
    const L = Math.exp(-lam);
    let k = 0;
    let p = 1;
    do {
      k += 1;
      p *= Math.random();
    } while (p > L && k < 7);
    return Math.min(6, Math.max(0, k - 1));
  };
  return { hg: poisson(lambdaH), ag: poisson(lambdaA) };
}

/**
 * Builds a balanced 32-team Champions League bracket (8 groups A-H × 4 teams)
 * pulling real qualified managers from the cross-league pool matched by rating tier,
 * and auto-filling remaining spots with strong fictional bot champions.
 */
export function buildChampionsLeagueTournament(
  userClub: Club,
  season: number,
  remotePool: CLPoolEntry[] = [],
  leagueRunnerUp?: Club
): ChampionsLeagueState {
  const userRating = getClubRating(userClub);
  const tierLabel = getTierLabel(userRating);
  const poolId = `cl_s${season}_${userRating >= 80 ? 'elit' : userRating >= 74 ? 'champ' : 'rising'}`;

  const userTeam: CLTeam = {
    id: `cl_user_${userClub.id}`,
    name: userClub.name,
    shortName: userClub.shortName,
    shortCode: userClub.shortCode,
    leagueLabel: 'Anadolu Ligi',
    primaryColor: userClub.primaryColor,
    secondaryColor: userClub.secondaryColor,
    rating: userRating,
    isUser: true,
    isHuman: true,
  };

  const teams: CLTeam[] = [userTeam];

  if (leagueRunnerUp && leagueRunnerUp.id !== userClub.id) {
    teams.push({
      id: `cl_ally_${leagueRunnerUp.id}`,
      name: leagueRunnerUp.name,
      shortName: leagueRunnerUp.shortName,
      shortCode: leagueRunnerUp.shortCode,
      leagueLabel: 'Anadolu Ligi',
      primaryColor: leagueRunnerUp.primaryColor,
      secondaryColor: leagueRunnerUp.secondaryColor,
      rating: getClubRating(leagueRunnerUp),
      isHuman: false,
    });
  }

  // Match real remote entrants closest in team strength first
  const sortedRemote = remotePool
    .filter((r) => r.name !== userClub.name)
    .sort((a, b) => Math.abs(a.rating - userRating) - Math.abs(b.rating - userRating));

  for (const r of sortedRemote) {
    if (teams.length >= 32) break;
    teams.push({
      id: `cl_rem_${r.id}`,
      name: r.name,
      shortName: r.shortName,
      shortCode: r.shortCode,
      leagueLabel: r.leagueLabel || 'Diğer Lig',
      primaryColor: r.primaryColor,
      secondaryColor: r.secondaryColor,
      rating: r.rating,
      isHuman: true,
    });
  }

  // Auto-fill up to 32 with scaled bot champions matched near user's tier (with hard loop guard)
  const botCandidates = shuffle(INTERNATIONAL_BOT_CHAMPIONS);
  let botIdx = 0;
  const maxBotFill = 64;
  while (teams.length < 32 && botCandidates.length > 0 && botIdx < maxBotFill) {
    const bot = botCandidates[botIdx % botCandidates.length];
    botIdx += 1;
    // Slight adjustment around tier so matchups stay competitive
    const adjRating = Math.max(66, Math.min(89, Math.round(bot.rating * 0.65 + userRating * 0.35 + ((botIdx % 5) - 2))));
    teams.push({
      ...bot,
      id: `cl_bot_${botIdx}`,
      rating: adjRating,
      isHuman: false,
    });
  }

  // Seed into 4 pots by strength and distribute into 8 groups A..H
  const groupLetters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  const orderedByPower = [...teams].sort((a, b) => b.rating - a.rating);
  const pots = [
    shuffle(orderedByPower.slice(0, 8)),
    shuffle(orderedByPower.slice(8, 16)),
    shuffle(orderedByPower.slice(16, 24)),
    shuffle(orderedByPower.slice(24, 32)),
  ];

  const groups: CLGroup[] = groupLetters.map((gId, gi) => {
    const memberTeams = [pots[0][gi], pots[1][gi], pots[2][gi], pots[3][gi]];
    memberTeams.forEach((t) => {
      t.groupId = gId;
    });
    return {
      id: gId,
      teamIds: memberTeams.map((t) => t.id),
      standings: memberTeams.map((t) => ({
        teamId: t.id,
        played: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        goalsFor: 0,
        goalsAgainst: 0,
        points: 0,
      })),
    };
  });

  // Single round-robin 3 group matchdays per group (fast & thrilling!)
  const matches: CLMatch[] = [];
  groups.forEach((g) => {
    const [t0, t1, t2, t3] = g.teamIds;
    const schedule: Array<[number, string, string]> = [
      [1, t0, t1],
      [1, t2, t3],
      [2, t0, t2],
      [2, t3, t1],
      [3, t0, t3],
      [3, t1, t2],
    ];
    schedule.forEach(([round, home, away], idx) => {
      matches.push({
        id: `cl_g_${g.id}_r${round}_${idx}`,
        stage: 'group',
        round,
        groupId: g.id,
        homeTeamId: home,
        awayTeamId: away,
        played: false,
        homeGoals: 0,
        awayGoals: 0,
      });
    });
  });

  return {
    season,
    poolId,
    tierLabel,
    qualified: true,
    stage: 'group',
    round: 1,
    teams,
    groups,
    matches,
    userTeamId: userTeam.id,
    eliminated: false,
    earnedCash: 0,
    earnedDiamonds: 0,
  };
}

export function advanceChampionsLeagueRound(
  cl: ChampionsLeagueState,
  userOverride?: { homeGoals: number; awayGoals: number }
): {
  next: ChampionsLeagueState;
  cashReward: number;
  diamondReward: number;
  wonTrophy: boolean;
  note: string;
} {
  if (cl.stage === 'finished') {
    return { next: cl, cashReward: 0, diamondReward: 0, wonTrophy: false, note: 'Turnuva tamamlandı.' };
  }

  const teamMap = new Map(cl.teams.map((t) => [t.id, t]));
  const currentRound = cl.round;
  let cashReward = 0;
  let diamondReward = 0;
  let wonTrophy = false;
  let userNote = '';

  const updatedMatches = cl.matches.map((m) => {
    if (m.played || m.round !== currentRound) return m;
    const h = teamMap.get(m.homeTeamId);
    const a = teamMap.get(m.awayTeamId);
    if (!h || !a) return m;
    const isUserMatch = m.homeTeamId === cl.userTeamId || m.awayTeamId === cl.userTeamId;
    const { hg, ag } =
      isUserMatch && userOverride
        ? { hg: userOverride.homeGoals, ag: userOverride.awayGoals }
        : simulateScore(h.rating, a.rating);
    let winnerTeamId: string | undefined;
    let penalties: string | undefined;

    if (m.stage !== 'group') {
      if (hg > ag) winnerTeamId = h.id;
      else if (ag > hg) winnerTeamId = a.id;
      else {
        const penH = 4 + Math.floor(Math.random() * 3);
        const penA = penH + (Math.random() < 0.5 ? 1 : -1);
        winnerTeamId = penH > penA ? h.id : a.id;
        penalties = `Pen ${penH}-${penA}`;
      }
    }

    if (m.homeTeamId === cl.userTeamId || m.awayTeamId === cl.userTeamId) {
      const isHome = m.homeTeamId === cl.userTeamId;
      const myG = isHome ? hg : ag;
      const oppG = isHome ? ag : hg;
      const opp = isHome ? a : h;
      const wonMatch = m.stage === 'group' ? myG > oppG : winnerTeamId === cl.userTeamId;

      const broadcastCash =
        m.stage === 'group'
          ? 950_000
          : m.stage === 'r16'
            ? 1_750_000
            : m.stage === 'qf'
              ? 2_800_000
              : m.stage === 'sf'
                ? 4_500_000
                : wonMatch
                  ? 12_000_000
                  : 5_500_000;

      cashReward += broadcastCash;
      if (m.stage === 'final' && wonMatch) {
        wonTrophy = true;
      }

      userNote = `${h.shortName} ${hg} - ${ag} ${a.shortName}${penalties ? ` (${penalties})` : ''} · Yayın Geliri: +₺${broadcastCash.toLocaleString('tr-TR')}${wonTrophy ? ' · ŞAMPİYON!' : opp ? '' : ''}`;
    }

    return {
      ...m,
      played: true,
      homeGoals: hg,
      awayGoals: ag,
      winnerTeamId,
      penalties,
    };
  });

  // Update group standings if group stage
  const updatedGroups = cl.groups.map((g) => {
    if (cl.stage !== 'group') return g;
    const rows = g.standings.map((row) => ({ ...row }));
    const rowMap = new Map(rows.map((r) => [r.teamId, r]));
    updatedMatches
      .filter((m) => m.stage === 'group' && m.round === currentRound && m.groupId === g.id)
      .forEach((m) => {
        const rh = rowMap.get(m.homeTeamId);
        const ra = rowMap.get(m.awayTeamId);
        if (!rh || !ra) return;
        rh.played += 1;
        ra.played += 1;
        rh.goalsFor += m.homeGoals;
        rh.goalsAgainst += m.awayGoals;
        ra.goalsFor += m.awayGoals;
        ra.goalsAgainst += m.homeGoals;
        if (m.homeGoals > m.awayGoals) {
          rh.won += 1;
          rh.points += 3;
          ra.lost += 1;
        } else if (m.homeGoals < m.awayGoals) {
          ra.won += 1;
          ra.points += 3;
          rh.lost += 1;
        } else {
          rh.drawn += 1;
          ra.drawn += 1;
          rh.points += 1;
          ra.points += 1;
        }
      });
    return { ...g, standings: sortCLStandings(rows) };
  });

  let nextStage: ChampionsLeagueState['stage'] = cl.stage;
  let nextRound = currentRound + 1;
  let eliminated = cl.eliminated;
  let championTeamId = cl.championTeamId;
  const generatedKnockout: CLMatch[] = [];

  if (cl.stage === 'group' && currentRound === 3) {
    // Advance top 2 from each of the 8 groups -> 16 teams
    const pairs: Array<[number, number]> = [
      [0, 1],
      [2, 3],
      [4, 5],
      [6, 7],
    ];
    const qualifiedIds = new Set<string>();
    pairs.forEach(([ai, bi], pi) => {
      const gA = sortCLStandings(updatedGroups[ai].standings);
      const gB = sortCLStandings(updatedGroups[bi].standings);
      qualifiedIds.add(gA[0].teamId);
      qualifiedIds.add(gA[1].teamId);
      qualifiedIds.add(gB[0].teamId);
      qualifiedIds.add(gB[1].teamId);
      generatedKnockout.push(
        { id: `cl_r16_${pi * 2}`, stage: 'r16', round: 4, homeTeamId: gA[0].teamId, awayTeamId: gB[1].teamId, played: false, homeGoals: 0, awayGoals: 0 },
        { id: `cl_r16_${pi * 2 + 1}`, stage: 'r16', round: 4, homeTeamId: gB[0].teamId, awayTeamId: gA[1].teamId, played: false, homeGoals: 0, awayGoals: 0 }
      );
    });
    if (!qualifiedIds.has(cl.userTeamId)) eliminated = true;
    nextStage = 'r16';
    nextRound = 4;
  } else if (cl.stage === 'r16') {
    const winners = updatedMatches.filter((m) => m.round === 4).map((m) => m.winnerTeamId!).filter(Boolean);
    if (!winners.includes(cl.userTeamId)) eliminated = true;
    for (let i = 0; i < winners.length; i += 2) {
      if (winners[i] && winners[i + 1]) {
        generatedKnockout.push({
          id: `cl_qf_${i / 2}`,
          stage: 'qf',
          round: 5,
          homeTeamId: winners[i],
          awayTeamId: winners[i + 1],
          played: false,
          homeGoals: 0,
          awayGoals: 0,
        });
      }
    }
    nextStage = 'qf';
    nextRound = 5;
  } else if (cl.stage === 'qf') {
    const winners = updatedMatches.filter((m) => m.round === 5).map((m) => m.winnerTeamId!).filter(Boolean);
    if (!winners.includes(cl.userTeamId)) eliminated = true;
    for (let i = 0; i < winners.length; i += 2) {
      if (winners[i] && winners[i + 1]) {
        generatedKnockout.push({
          id: `cl_sf_${i / 2}`,
          stage: 'sf',
          round: 6,
          homeTeamId: winners[i],
          awayTeamId: winners[i + 1],
          played: false,
          homeGoals: 0,
          awayGoals: 0,
        });
      }
    }
    nextStage = 'sf';
    nextRound = 6;
  } else if (cl.stage === 'sf') {
    const winners = updatedMatches.filter((m) => m.round === 6).map((m) => m.winnerTeamId!).filter(Boolean);
    if (!winners.includes(cl.userTeamId)) eliminated = true;
    if (winners[0] && winners[1]) {
      generatedKnockout.push({
        id: 'cl_final',
        stage: 'final',
        round: 7,
        homeTeamId: winners[0],
        awayTeamId: winners[1],
        played: false,
        homeGoals: 0,
        awayGoals: 0,
      });
    }
    nextStage = 'final';
    nextRound = 7;
  } else if (cl.stage === 'final') {
    const fin = updatedMatches.find((m) => m.stage === 'final');
    championTeamId = fin?.winnerTeamId;
    nextStage = 'finished';
    nextRound = 8;
  }

  return {
    next: {
      ...cl,
      stage: nextStage,
      round: nextRound,
      groups: updatedGroups,
      matches: [...updatedMatches, ...generatedKnockout],
      eliminated,
      championTeamId,
      earnedCash: cl.earnedCash + cashReward,
      earnedDiamonds: cl.earnedDiamonds + diamondReward,
      lastResultNote: userNote || `${CL_STAGE_LABELS[cl.stage]} turu tamamlandı.`,
    },
    cashReward,
    diamondReward,
    wonTrophy,
    note: userNote || `${CL_STAGE_LABELS[cl.stage]} turu oynandı!`,
  };
}
