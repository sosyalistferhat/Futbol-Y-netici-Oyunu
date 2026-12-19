import { Club, CupMatch, CupStage, NationalCupState } from '../types';
import { getClubRating } from './engine';

export const CUP_STAGE_LABELS: Record<CupStage, string> = {
  r16: 'Son 16 Turu',
  qf: 'Çeyrek Final',
  sf: 'Yarı Final',
  final: 'Kupa Finali',
  finished: 'Kupa Tamamlandı',
};

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function simulateCupScore(homeRating: number, awayRating: number): { hg: number; ag: number } {
  const diff = (homeRating + 1.0 - awayRating) / 7.5;
  const lambdaH = Math.max(0.45, 1.45 + diff);
  const lambdaA = Math.max(0.4, 1.25 - diff);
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
 * Builds a 16-team single-elimination National Cup (Ulusal Kupa) bracket.
 * Always includes userClubId among the 16 clubs drawn from the 18-club league.
 */
export function buildNationalCupBracket(
  clubs: Club[],
  userClubId: string,
  season: number
): NationalCupState {
  const userClub = clubs.find((c) => c.id === userClubId) ?? clubs[0];
  const others = shuffle(clubs.filter((c) => c.id !== userClub.id)).slice(0, 15);
  const pool = shuffle([userClub, ...others]);

  const matches: CupMatch[] = [];
  for (let i = 0; i < 16; i += 2) {
    const home = pool[i];
    const away = pool[i + 1];
    if (!home || !away) continue;
    matches.push({
      id: `cup_s${season}_r16_${i / 2}`,
      stage: 'r16',
      round: 1,
      homeClubId: home.id,
      awayClubId: away.id,
      homeName: home.shortName,
      awayName: away.shortName,
      homeCode: home.shortCode,
      awayCode: away.shortCode,
      homeColor: home.primaryColor,
      awayColor: away.primaryColor,
      played: false,
      homeGoals: 0,
      awayGoals: 0,
    });
  }

  return {
    season,
    stage: 'r16',
    round: 1,
    matches,
    eliminated: false,
    earnedCash: 0,
    lastResultNote: 'Ulusal Kupa Son 16 kuraları çekildi!',
  };
}

/**
 * Plays one full round of the National Cup. Zero free diamonds are awarded;
 * clubs earn match broadcast revenue and cup prize cash only.
 */
export function advanceNationalCupRound(
  cup: NationalCupState,
  clubs: Club[],
  userClubId: string,
  userOverride?: { homeGoals: number; awayGoals: number }
): {
  next: NationalCupState;
  cashReward: number;
  wonTrophy: boolean;
  note: string;
} {
  if (cup.stage === 'finished') {
    return { next: cup, cashReward: 0, wonTrophy: false, note: 'Ulusal Kupa bu sezon tamamlandı.' };
  }

  const clubMap = new Map(clubs.map((c) => [c.id, c]));
  const currentRound = cup.round;
  let cashReward = 0;
  let wonTrophy = false;
  let userNote = '';

  const updatedMatches = cup.matches.map((m) => {
    if (m.played || m.round !== currentRound) return m;
    const home = clubMap.get(m.homeClubId);
    const away = clubMap.get(m.awayClubId);
    const hr = home ? getClubRating(home) : 72;
    const ar = away ? getClubRating(away) : 72;
    const isUserMatch = m.homeClubId === userClubId || m.awayClubId === userClubId;
    const { hg, ag } =
      isUserMatch && userOverride
        ? { hg: userOverride.homeGoals, ag: userOverride.awayGoals }
        : simulateCupScore(hr, ar);

    let winnerClubId: string;
    let penalties: string | undefined;
    if (hg > ag) winnerClubId = m.homeClubId;
    else if (ag > hg) winnerClubId = m.awayClubId;
    else {
      const penH = 4 + Math.floor(Math.random() * 3);
      const penA = penH + (Math.random() < 0.5 ? 1 : -1);
      winnerClubId = penH > penA ? m.homeClubId : m.awayClubId;
      penalties = `Pen ${penH}-${penA}`;
    }

    if (m.homeClubId === userClubId || m.awayClubId === userClubId) {
      const wonMatch = winnerClubId === userClubId;
      const stagePrize =
        m.stage === 'r16'
          ? 450_000
          : m.stage === 'qf'
            ? 850_000
            : m.stage === 'sf'
              ? 1_500_000
              : wonMatch
                ? 4_200_000
                : 1_800_000;
      cashReward += stagePrize;
      if (m.stage === 'final' && wonMatch) {
        wonTrophy = true;
      }
      userNote = `${m.homeName} ${hg} - ${ag} ${m.awayName}${penalties ? ` (${penalties})` : ''} · Kupa Geliri: +₺${stagePrize.toLocaleString('tr-TR')}${wonTrophy ? ' · ULUSAL KUPA ŞAMPİYONU!' : ''}`;
    }

    return {
      ...m,
      played: true,
      homeGoals: hg,
      awayGoals: ag,
      winnerClubId,
      penalties,
    };
  });

  const roundWinners = updatedMatches
    .filter((m) => m.round === currentRound)
    .map((m) => m.winnerClubId!)
    .filter(Boolean);

  let nextStage: CupStage = cup.stage;
  let nextRound = currentRound + 1;
  let eliminated = cup.eliminated || !roundWinners.includes(userClubId);
  let championClubId = cup.championClubId;
  let championName = cup.championName;
  const generated: CupMatch[] = [];

  const pushPairs = (stage: Exclude<CupStage, 'finished'>, round: number) => {
    for (let i = 0; i < roundWinners.length; i += 2) {
      const hid = roundWinners[i];
      const aid = roundWinners[i + 1];
      if (!hid || !aid) continue;
      const h = clubMap.get(hid);
      const a = clubMap.get(aid);
      generated.push({
        id: `cup_s${cup.season}_r${round}_${i / 2}`,
        stage,
        round,
        homeClubId: hid,
        awayClubId: aid,
        homeName: h?.shortName ?? hid,
        awayName: a?.shortName ?? aid,
        homeCode: h?.shortCode ?? 'EV',
        awayCode: a?.shortCode ?? 'DEP',
        homeColor: h?.primaryColor ?? '#10B981',
        awayColor: a?.primaryColor ?? '#F59E0B',
        played: false,
        homeGoals: 0,
        awayGoals: 0,
      });
    }
  };

  if (cup.stage === 'r16') {
    pushPairs('qf', 2);
    nextStage = 'qf';
    nextRound = 2;
  } else if (cup.stage === 'qf') {
    pushPairs('sf', 3);
    nextStage = 'sf';
    nextRound = 3;
  } else if (cup.stage === 'sf') {
    pushPairs('final', 4);
    nextStage = 'final';
    nextRound = 4;
  } else if (cup.stage === 'final') {
    const fin = updatedMatches.find((m) => m.stage === 'final');
    championClubId = fin?.winnerClubId;
    championName = championClubId ? (clubMap.get(championClubId)?.name ?? 'Şampiyon') : undefined;
    nextStage = 'finished';
    nextRound = 5;
    eliminated = championClubId !== userClubId;
  }

  return {
    next: {
      ...cup,
      stage: nextStage,
      round: nextRound,
      matches: [...updatedMatches, ...generated],
      championClubId,
      championName,
      eliminated,
      earnedCash: cup.earnedCash + cashReward,
      lastResultNote: userNote || `${CUP_STAGE_LABELS[cup.stage]} turu tamamlandı.`,
    },
    cashReward,
    wonTrophy,
    note: userNote || `${CUP_STAGE_LABELS[cup.stage]} oynandı.`,
  };
}
