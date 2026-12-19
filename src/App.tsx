import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Bell,
  BellRing,
  CalendarDays,
  CheckCheck,
  Crown,
  Gem,
  HeartPulse,
  Medal,
  MessageSquare,
  Play,
  Radio,
  Sparkles,
  Store,
  Trophy,
  UserCircle2,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  CLTeam,
  Club,
  DirectChatTarget,
  ExpiringPlayerDecision,
  Fixture,
  FriendlyMatchReport,
  GameMode,
  GameState,
  LeaderboardEntry,
  LiveMatchResult,
  ManagerProfile,
  MatchEvent,
  NavSection,
  OnlineMatchReplay,
  TacticPresetId,
  TrainingFocus,
} from './types';
import {
  calculateMarketValue,
  createRegenPlayer,
  generateClubSquad,
  refreshMarketPreservingBids,
  nextId,
  POSITION_GROUP_MAP,
  TACTIC_PRESET_MAP,
} from './data/clubs';
import {
  advanceToNextSeason,
  applyCLRoundFatigue,
  applyHourlyNaturalRegen,
  applyIndividualTrainingToPlayer,
  applyMatchResultToState,
  applyTrainingToClub,
  autoFixUnavailableStarters,
  buildSeasonEndSummary,
  checkFiredCondition,
  createInitialGameState,
  createNews,
  createPressHeadline,
  evaluateBoardAndOffers,
  evaluatePrestigeAndBadges,
  expireTransferListings,
  formatTRY,
  getDaytimeCompetitionForDate,
  getContractRenewalFee,
  getFacilityUpgradeCost,
  getNextDailyMatchTimestamp,
  getNextDaytimeMatchTimestamp,
  getReleaseSeveranceFee,
  getSavedActiveMode,
  getStadiumExpandCost,
  getStorageKeyForMode,
  getTodayDateKey,
  getTotalLeagueWeeks,
  INCOMING_OFFER_TTL_MS,
  isWithinOnlineBonusWindow,
  loadGameFromStorage,
  MARKET_REFRESH_MS,
  migrateGameState,
  saveActiveMode,
  SAVE_STORAGE_KEY,
  saveGameToStorage,
  seedAiTransferListings,
  simulateMatchQuick,
  sortStandings,
  TRANSFER_LISTING_TTL_MS,
} from './utils/engine';
import {
  advanceChampionsLeagueRound,
  buildChampionsLeagueTournament,
  CLPoolEntry,
} from './utils/championsLeague';
import {
  advanceNationalCupRound,
  buildNationalCupBracket,
} from './utils/nationalCup';
import {
  buildLiveMatchKey,
  claimClubInRoom,
  ensureInviteCodeDoc,
  fetchCLPoolEntries,
  fetchInviteRewardCount,
  getOrCreateLiveMatchDoc,
  joinOrCreateLeagueRoom,
  loadCareerFromCloud,
  redeemInviteCodeDoc,
  registerCLPoolEntry,
  saveCareerToCloud,
  signOutUser,
  subscribeAuth,
  syncLeaderboardEntry,
} from './firebase';
import { ClubCrest, CREST_SHOP_ITEMS, CrestShapeId } from './components/ClubCrest';
import { KIT_SHOP_ITEMS, KitPatternId } from './components/KitPreview';
import { AuthScreen } from './components/AuthScreen';
import { ClubSelectScreen } from './components/ClubSelectScreen';
import { ClubHubView } from './components/ClubHubView';
import { DashboardView } from './components/DashboardView';
import { SquadView } from './components/SquadView';
import { StadiumView } from './components/StadiumView';
import { LiveMatchCanvas } from './components/LiveMatchCanvas';
import { LeagueView } from './components/LeagueView';
import { ChampionsLeagueView } from './components/ChampionsLeagueView';
import { NationalCupView } from './components/NationalCupView';
import { TransferMarketView } from './components/TransferMarketView';
import { TrainingView } from './components/TrainingView';
import { SeasonView } from './components/SeasonView';
import { LeaderboardView } from './components/LeaderboardView';
import { AccountView } from './components/AccountView';
import { ChatRoomPanel } from './components/ChatRoomPanel';
import { ShopModal } from './components/ShopModal';
import { DailyStreakModal } from './components/DailyStreakModal';
import { FiredModal } from './components/FiredModal';
import { SeasonEndModal } from './components/SeasonEndModal';
import { OnlineLeagueBanner } from './components/OnlineLeagueBanner';
import { FriendlyMatchPanel } from './components/FriendlyMatchPanel';
import { Live2DMatchViewer } from './components/Live2DMatchViewer';
import { LiveMarketCountdown, LiveMatchCountdown, LiveOfferCountdown } from './components/LiveClock';
import { PWAInstallButton } from './components/PWAInstallButton';
import { disposeAudioEngine, playMatchAlertSound } from './utils/audio';
import { cancelCommentary } from './utils/commentator';
import {
  getNotificationPermission,
  MatchNotificationPermission,
  registerNotificationServiceWorker,
  requestMatchNotificationPermission,
  sendMatchNotification,
} from './utils/notifications';

interface ToastMessage {
  id: string;
  text: string;
  tone: 'emerald' | 'amber' | 'rose';
}

const LOGGED_OUT_KEY = 'menajerlik_logged_out_v1';
const ACCOUNT_REGISTRY_KEY = 'menajerlik_account_registry_v1';
const DUPLICATE_ACCOUNT_WARNING =
  'Bu hesapla zaten kayıtlı bir menajer profiliniz bulunuyor, mevcut kariyerinize yönlendirildiniz';

interface AccountRegistryEntry {
  mode: GameMode;
  clubId: string;
  updatedAt: number;
}

function getAccountRegistryKey(authMethod?: string, email?: string, phone?: string): string | null {
  const cleanEmail = (email || '').trim().toLowerCase();
  const cleanPhone = (phone || '').replace(/[^\d]/g, '');
  if ((authMethod === 'google' || authMethod === 'email' || (!authMethod && cleanEmail)) && cleanEmail) {
    return `email:${cleanEmail}`;
  }
  if ((authMethod === 'phone' || (!authMethod && cleanPhone)) && cleanPhone.length >= 10) {
    return `phone:${cleanPhone}`;
  }
  return null;
}

function readAccountRegistry(): Record<string, AccountRegistryEntry> {
  try {
    const raw = localStorage.getItem(ACCOUNT_REGISTRY_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, AccountRegistryEntry>) : {};
  } catch {
    return {};
  }
}

function registerAccountInLocalRegistry(
  key: string | null,
  mode: GameMode,
  clubId: string
): void {
  if (!key || !clubId) return;
  try {
    const reg = readAccountRegistry();
    reg[key] = { mode, clubId, updatedAt: Date.now() };
    localStorage.setItem(ACCOUNT_REGISTRY_KEY, JSON.stringify(reg));
  } catch {
    // ignore storage errors
  }
}

function buildClubFromCLTeam(team: CLTeam): Club {
  const rep = Math.max(60, Math.min(96, Math.round(team.rating * 1.05)));
  const usedNames = new Set<string>();
  return {
    id: team.id,
    name: team.name,
    shortName: team.shortName,
    shortCode: team.shortCode,
    city: team.leagueLabel || 'Avrupa',
    primaryColor: team.primaryColor,
    secondaryColor: team.secondaryColor,
    accentColor: '#FBBF24',
    crestStyle: 'shield',
    budget: 25_000_000,
    reputation: rep,
    stadiumName: `${team.shortName} Arena`,
    stadiumCapacity: 42000,
    stadiumLevel: 4,
    ticketPrice: 160,
    formation: '4-3-3',
    tacticPreset: 'hucum',
    customPositions: {},
    players: generateClubSquad(rep, '4-3-3', usedNames),
    academyLevel: 3,
    medicalLevel: 3,
    trainingLevel: 3,
    sponsorName: 'Avrupa Spor',
    sponsorWeekly: 450_000,
    winStreak: 0,
  };
}

export default function App() {
  const [activeMode, setActiveMode] = useState<GameMode>(() => getSavedActiveMode());
  const [statesByMode, setStatesByMode] = useState<Record<GameMode, GameState>>(() => {
    const careerSaved = loadGameFromStorage('career');
    const onlineSaved = loadGameFromStorage('online');
    return {
      career:
        careerSaved && careerSaved.started && careerSaved.userClubId
          ? careerSaved
          : createInitialGameState('career'),
      online:
        onlineSaved && onlineSaved.started && onlineSaved.userClubId
          ? onlineSaved
          : createInitialGameState('online'),
    };
  });

  const state = statesByMode[activeMode];
  const setState: React.Dispatch<React.SetStateAction<GameState>> = (updater) => {
    setStatesByMode((prevAll) => {
      const current = prevAll[activeMode];
      const next = typeof updater === 'function' ? (updater as (p: GameState) => GameState)(current) : updater;
      if (next === current) return prevAll;
      return { ...prevAll, [activeMode]: next };
    });
  };

  const [section, setSection] = useState<NavSection>('hub');
  const [explicitLoggedOut, setExplicitLoggedOut] = useState<boolean>(() => {
    try {
      return localStorage.getItem(LOGGED_OUT_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [authPassed, setAuthPassed] = useState<boolean>(() => {
    try {
      if (localStorage.getItem(LOGGED_OUT_KEY) === '1') return false;
      const careerSaved = loadGameFromStorage('career');
      const onlineSaved = loadGameFromStorage('online');
      return Boolean(
        (careerSaved && careerSaved.started && careerSaved.userClubId) ||
          (onlineSaved && onlineSaved.started && onlineSaved.userClubId)
      );
    } catch {
      return false;
    }
  });
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [shopOpen, setShopOpen] = useState(false);
  const [dailyStreakOpen, setDailyStreakOpen] = useState(false);
  const [liveMatchActive, setLiveMatchActive] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [friendlyOpponent, setFriendlyOpponent] = useState<Club | null>(null);
  const [friendlyReport, setFriendlyReport] = useState<FriendlyMatchReport | null>(null);
  const [notifPerm, setNotifPerm] = useState<MatchNotificationPermission>(() =>
    getNotificationPermission()
  );
  const [notifOpen, setNotifOpen] = useState(false);
  const notifMenuRef = useRef<HTMLDivElement | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatTab, setChatTab] = useState<'global' | 'dm'>('global');
  const [dmTarget, setDmTarget] = useState<DirectChatTarget | null>(null);
  const chatMenuRef = useRef<HTMLDivElement | null>(null);
  const [readNotifMap, setReadNotifMap] = useState<Record<string, number>>(() => {
    try {
      const raw = localStorage.getItem('mk_read_notifs_v1');
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      const now = Date.now();
      const ttl = 24 * 60 * 60 * 1000;
      if (Array.isArray(parsed)) {
        const migrated: Record<string, number> = {};
        for (const id of parsed.slice(-60)) {
          if (typeof id === 'string') migrated[id] = now;
        }
        return migrated;
      }
      if (parsed && typeof parsed === 'object') {
        const cleaned: Record<string, number> = {};
        for (const [k, v] of Object.entries(parsed)) {
          if (typeof v === 'number' && Number.isFinite(v) && now - v < ttl) {
            cleaned[k] = v;
          }
        }
        return cleaned;
      }
      return {};
    } catch {
      return {};
    }
  });
  const [openIncomingSignal, setOpenIncomingSignal] = useState(0);
  const seenOfferIdsRef = useRef<Set<string>>(new Set());
  const offersInitializedRef = useRef(false);
  const [viewer2D, setViewer2D] = useState<{
    replay: OnlineMatchReplay;
    mode: 'live' | 'highlights' | 'summary';
    pendingResult?: LiveMatchResult | null;
  } | null>(null);
  const [onlineLiveBroadcast, setOnlineLiveBroadcast] = useState<{
    kind: 'league' | 'cup' | 'champions';
    fixture: Fixture;
    homeClub: Club;
    awayClub: Club;
    matchId: string;
    liveMatchKey: string;
    kickoffAtMs: number;
  } | null>(null);
  const lastAlertSentDateRef = useRef<string | null>(null);
  const viewerCommittedRef = useRef<boolean>(false);
  const lastUiClockSyncRef = useRef<number>(Date.now());
  const lastMinuteCheckedRef = useRef<number>(new Date().getMinutes());
  const actionLockRef = useRef<Record<string, number>>({});
  const guardAction = (key: string, cooldownMs = 450): boolean => {
    const now = Date.now();
    if ((actionLockRef.current[key] ?? 0) > now) return false;
    actionLockRef.current[key] = now + cooldownMs;
    return true;
  };
  const sectionRef = useRef(section);
  const liveMatchActiveRef = useRef(liveMatchActive);
  const onlineLiveBroadcastRef = useRef(onlineLiveBroadcast);
  const marketResetAtRef = useRef(state.marketResetAt);
  const startedRef = useRef(state.started);
  const explicitLoggedOutRef = useRef(explicitLoggedOut);
  useEffect(() => { sectionRef.current = section; }, [section]);
  useEffect(() => { liveMatchActiveRef.current = liveMatchActive; }, [liveMatchActive]);
  useEffect(() => { onlineLiveBroadcastRef.current = onlineLiveBroadcast; }, [onlineLiveBroadcast]);
  useEffect(() => { marketResetAtRef.current = state.marketResetAt; }, [state.marketResetAt]);
  useEffect(() => { startedRef.current = state.started; }, [state.started]);
  useEffect(() => { explicitLoggedOutRef.current = explicitLoggedOut; }, [explicitLoggedOut]);
  useEffect(() => {
    void registerNotificationServiceWorker();
    const cleanupOnExit = () => {
      cancelCommentary();
      disposeAudioEngine();
    };
    window.addEventListener('pagehide', cleanupOnExit);
    window.addEventListener('beforeunload', cleanupOnExit);
    return () => {
      window.removeEventListener('pagehide', cleanupOnExit);
      window.removeEventListener('beforeunload', cleanupOnExit);
      cleanupOnExit();
    };
  }, []);

  const [cloudHydrated, setCloudHydrated] = useState(false);
  const cloudHydratedRef = useRef(false);
  const lastCloudSyncSigRef = useRef<string>('');
  const lastCloudSyncAtRef = useRef<number>(0);

  useEffect(() => {
    return subscribeAuth(async (u) => {
      setAuthUser(u);
      if (!u) {
        cloudHydratedRef.current = false;
        setCloudHydrated(false);
        lastCloudSyncSigRef.current = '';
        return;
      }
      if (explicitLoggedOutRef.current) return;
      // Auto-login returning Firebase user directly into the game
      setAuthPassed(true);
      try {
        const cloud = await loadCareerFromCloud();
        if (cloud && cloud.started && cloud.userClubId) {
          const targetMode: GameMode = cloud.gameMode ?? activeMode;
          const localSaved = loadGameFromStorage(targetMode);
          const cloudSavedAt = cloud.lastSavedAt ?? 0;
          const localSavedAt = localSaved?.lastSavedAt ?? 0;
          const shouldApplyCloud =
            !startedRef.current ||
            !localSaved?.started ||
            cloud.season > (localSaved?.season ?? 0) ||
            (cloud.season === (localSaved?.season ?? 0) &&
              cloud.currentWeek > (localSaved?.currentWeek ?? 0)) ||
            cloudSavedAt > localSavedAt;
          if (shouldApplyCloud) {
            const migrated = migrateGameState({ ...cloud, gameMode: targetMode });
            setStatesByMode((prev) => ({ ...prev, [targetMode]: migrated }));
            saveGameToStorage(migrated, targetMode);
            const accKey = getAccountRegistryKey(
              u.phoneNumber && !u.email ? 'phone' : 'google',
              u.email || '',
              u.phoneNumber || ''
            );
            registerAccountInLocalRegistry(accKey, targetMode, migrated.userClubId!);
            if (targetMode !== activeMode) {
              setActiveMode(targetMode);
              saveActiveMode(targetMode);
            }
            setSection('hub');
          }
        }
      } catch {
        // stay gracefully on current state if offline
      } finally {
        cloudHydratedRef.current = true;
        setCloudHydrated(true);
      }
    });
  }, []);

  // Check if a saved career exists for the club select screen button
  const savedPreview = useMemo(() => {
    const saved = loadGameFromStorage(activeMode) ?? loadGameFromStorage('career');
    if (!saved || !saved.started || !saved.userClubId) return null;
    const c = saved.clubs.find((cl) => cl.id === saved.userClubId);
    return { clubName: c?.shortName ?? 'Kulüp', week: saved.currentWeek, season: saved.season };
  }, [activeMode, state.started]);

  const lastToastRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });
  const pushToast = (text: string, tone: ToastMessage['tone'] = 'emerald') => {
    const now = Date.now();
    if (lastToastRef.current.text === text && now - lastToastRef.current.at < 400) return;
    lastToastRef.current = { text, at: now };
    queueMicrotask(() => {
      const id = nextId('toast');
      setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    });
  };

  const handleSwitchMode = (nextMode: GameMode) => {
    if (nextMode === activeMode) return;
    // Save current mode before switching
    if (state.started) {
      try {
        saveGameToStorage(state, activeMode);
      } catch {
        // ignore quota errors
      }
    }
    setFriendlyOpponent(null);
    setLiveMatchActive(false);
    setActiveMode(nextMode);
    saveActiveMode(nextMode);
    setSection('hub');
    pushToast(
      nextMode === 'online'
        ? 'Online Çok Oyunculu Lig moduna geçildi (21:00 Lig · 14:00 Avrupa/Kupa).'
        : 'Kariyer Modu\'na geçildi (beklemeden art arda oyna!).',
      'emerald'
    );
  };

  // Auto-save active mode independently to localStorage whenever meaningful state changes
  useEffect(() => {
    if (!state.started) return;
    try {
      saveGameToStorage(state, activeMode);
    } catch {
      // ignore quota errors
    }
  }, [
    activeMode,
    state.started,
    state.userClubId,
    state.season,
    state.currentWeek,
    state.clubs,
    state.fixtures,
    state.standings,
    state.marketPlayers,
    state.marketResetAt,
    state.trainingDoneWeek,
    state.manager,
    state.trophies,
    state.clTrophies,
    state.cupTrophies,
    state.leagueRoomCode,
    state.championsLeague,
    state.nationalCup,
    state.onlineNextMatchAt,
    state.onlineCupDay,
    state.onlineLastPlayedDate,
    state.onlineLastDaytimeDate,
    state.fired,
    state.seasonSummary,
    state.soundMuted,
    state.boardConfidence,
    state.boardWarning,
    state.recentResults,
    state.pendingManagerOffer,
    state.incomingOffers,
    state.vipActive,
    state.vipBonusClaimed,
    state.diamonds,
    state.adCooldownUntil,
    state.healthKits,
    state.moraleKits,
    state.teamTrainingFreeDate,
    state.indivTrainingFreeDate,
    state.dailyLoginStreak,
    state.lastDailyClaimDate,
    state.inviteCode,
    state.inviteRewardCount,
    state.redeemedInviteCode,
    state.winBonusActive,
    state.secretCampActive,
    state.prestigePoints,
    state.earnedBadges,
    state.pressHeadlines,
  ]);

  // Silent background Firebase Firestore auto-sync tied to authenticated Google/Email UID
  useEffect(() => {
    if (!authUser || !state.started || !state.userClubId || !cloudHydratedRef.current) return;
    const club = state.clubs.find((c) => c.id === state.userClubId);
    if (!club) return;
    const playedCount = state.fixtures.reduce((acc, f) => acc + (f.played ? 1 : 0), 0);
    const sig = JSON.stringify([
      activeMode,
      state.userClubId,
      state.season,
      state.currentWeek,
      playedCount,
      club.name,
      club.stadiumName,
      club.stadiumLevel,
      Math.round(club.budget),
      state.diamonds ?? 0,
      Boolean(state.vipActive),
      state.trophies,
      state.clTrophies ?? 0,
      state.cupTrophies ?? 0,
      state.trainingDoneWeek,
      state.marketResetAt,
      state.manager.name,
      state.prestigePoints ?? 0,
      state.healthKits ?? 0,
      state.moraleKits ?? 0,
      club.players.length,
      state.incomingOffers.length,
      state.lastDailyClaimDate ?? '',
      club.formation,
      club.players
        .filter((p) => p.isStarter)
        .sort((a, b) => (a.slotIndex ?? 99) - (b.slotIndex ?? 99))
        .map((p) => `${p.id}:${p.slotIndex ?? ''}:${p.rating}`)
        .join(','),
      club.players.reduce((acc, p) => acc + p.rating + (p.injuryWeeks ?? 0), 0),
      club.tacticPreset ?? '',
      club.trainingLevel ?? 0,
      club.academyLevel ?? 0,
      club.medicalLevel ?? 0,
    ]);
    if (sig === lastCloudSyncSigRef.current) return;

    const timer = window.setTimeout(() => {
      const now = Date.now();
      if (now - lastCloudSyncAtRef.current < 2500) return;
      lastCloudSyncAtRef.current = now;
      lastCloudSyncSigRef.current = sig;
      saveCareerToCloud({ ...state, lastSavedAt: now }).catch(() => {
        // Silent background retry on next meaningful change
        lastCloudSyncSigRef.current = '';
      });
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [authUser, activeMode, state]);

  // Real-time 1-second timer for the 1-hour (60:00) Transfer Market countdown
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      const now = Date.now();
      const dNow = new Date(now);
      const curMin = dNow.getMinutes();
      const minuteChanged = curMin !== lastMinuteCheckedRef.current;
      if (minuteChanged) lastMinuteCheckedRef.current = curMin;

      // Only refresh root App nowMs every 15s or on a minute change (visible clocks tick inside isolated LiveClock components!)
      if (
        !liveMatchActiveRef.current &&
        (minuteChanged || now - lastUiClockSyncRef.current >= 15_000 || now >= marketResetAtRef.current)
      ) {
        lastUiClockSyncRef.current = now;
        setNowMs(now);
      }
      if (!startedRef.current) return;
      // Auto-expire incoming transfer offers older than 24 hours & tick hourly natural regen
      setState((prev) => {
        if (!prev.started) return prev;
        let working = prev;
        let changed = false;

        if (prev.incomingOffers.length > 0) {
          const active = prev.incomingOffers.filter((o) => {
            const exp = o.expiresAt ?? (o.createdAt ?? now) + INCOMING_OFFER_TTL_MS;
            return exp > now;
          });
          if (active.length !== prev.incomingOffers.length) {
            const expiredOffers = prev.incomingOffers.filter((o) => !active.includes(o));
            const expiredNews = expiredOffers.map((o) =>
              createNews(
                Math.min(getTotalLeagueWeeks(prev.clubs.length), prev.currentWeek),
                prev.season,
                'transfer',
                `Süresi Doldu: ${o.biddingClubName}'ın ${o.playerName} için yaptığı ${formatTRY(o.fee)} teklif 24 saat içinde yanıtlanmadığı için geçersiz sayıldı.`
              )
            );
            working = {
              ...working,
              incomingOffers: active,
              news: [...expiredNews, ...working.news].slice(0, 15),
            };
            changed = true;
          }
        }

        const { nextState: afterListings, expiredCount } = expireTransferListings(working, now);
        if (expiredCount > 0) {
          working = afterListings;
          changed = true;
        }

        const { nextState: afterRegen, hoursApplied } = applyHourlyNaturalRegen(working, now);
        if (hoursApplied > 0 || afterRegen.lastNaturalRegenAt !== working.lastNaturalRegenAt) {
          working = afterRegen;
          changed = true;
        }

        return changed ? working : prev;
      });
      if (now < marketResetAtRef.current) return;
      setState((prev) => {
        if (!prev.started || now < prev.marketResetAt) return prev;
        const { updated, keptCount, refreshedCount } = refreshMarketPreservingBids(
          prev.marketPlayers,
          prev.clubs,
          15
        );
        const seeded = seedAiTransferListings(
          prev.clubs,
          prev.transferListings ?? [],
          prev.userClubId,
          now,
          4
        );
        const refreshMsg = `Transfer pazarı yenilendi: ${refreshedCount} yeni oyuncu eklendi, aktif teklifli ${keptCount} oyuncu korundu.`;
        const shouldAddNews = refreshedCount > 0;
        const filteredNews = shouldAddNews
          ? prev.news.filter((n, i) => !(i === 0 && n.text.startsWith('Transfer pazarı yenilendi:')))
          : prev.news;
        const nextNews = shouldAddNews
          ? [createNews(Math.min(getTotalLeagueWeeks(prev.clubs.length), prev.currentWeek), prev.season, 'transfer', refreshMsg), ...filteredNews].slice(0, 15)
          : prev.news;
        return {
          ...prev,
          clubs: seeded.clubs,
          transferListings: seeded.listings,
          marketPlayers: updated,
          marketResetAt: now + MARKET_REFRESH_MS,
          news: nextNews,
        };
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Notify immediately when a brand-new incoming transfer offer arrives
  useEffect(() => {
    if (!offersInitializedRef.current) {
      offersInitializedRef.current = true;
      state.incomingOffers.forEach((o) => seenOfferIdsRef.current.add(o.id));
      return;
    }
    const freshOffers = state.incomingOffers.filter((o) => !seenOfferIdsRef.current.has(o.id));
    if (freshOffers.length === 0) return;
    freshOffers.forEach((o) => seenOfferIdsRef.current.add(o.id));
    const latest = freshOffers[0];
    playMatchAlertSound(state.soundMuted);
    pushToast(
      `Yeni Teklif! ${latest.biddingClubShort}, ${latest.playerName} için ${formatTRY(latest.fee)} teklif etti. Onayınız olmadan satılmaz.`,
      'amber'
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.incomingOffers, state.soundMuted]);

  const userClub = useMemo(
    () => state.clubs.find((c) => c.id === state.userClubId) ?? null,
    [state.clubs, state.userClubId]
  );

  // Sync user invite code & global Top 100 leaderboard entry whenever authenticated
  useEffect(() => {
    if (!authUser || !state.started || !userClub) return;
    const myCode = state.inviteCode;
    if (myCode) {
      void ensureInviteCodeDoc(myCode, state.manager.name);
      void fetchInviteRewardCount(myCode).then((remoteCount) => {
        if (remoteCount === null) return;
        const cappedRemote = Math.min(5, Math.max(0, remoteCount));
        setState((prev) => {
          const prevCount = prev.inviteRewardCount ?? 0;
          if (cappedRemote <= prevCount) return prev;
          const diff = cappedRemote - prevCount;
          const cashBonus = diff * 250_000;
          const kitBonus = diff * 5;
          pushToast(
            `${diff} arkadaş davetiniz onaylandı! +${formatTRY(cashBonus)}, +${kitBonus} Sağlık & +${kitBonus} Moral Kiti kazandınız.`,
            'emerald'
          );
          return {
            ...prev,
            inviteRewardCount: cappedRemote,
            healthKits: (prev.healthKits ?? 0) + kitBonus,
            moraleKits: (prev.moraleKits ?? 0) + kitBonus,
            clubs: prev.clubs.map((c) =>
              c.id === prev.userClubId ? { ...c, budget: c.budget + cashBonus } : c
            ),
          };
        });
      });
    }

    const lbEntry: LeaderboardEntry = {
      ownerId: authUser.uid,
      managerName: state.manager.name,
      clubName: userClub.name,
      clubCode: userClub.shortCode,
      primaryColor: userClub.primaryColor,
      prestigePoints: state.prestigePoints ?? 0,
      trophies: state.trophies,
      clTrophies: state.clTrophies ?? 0,
      cupTrophies: state.cupTrophies ?? 0,
      badges: state.earnedBadges ?? [],
      season: state.season,
    };
    void syncLeaderboardEntry(lbEntry);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    authUser?.uid,
    state.started,
    state.inviteCode,
    state.prestigePoints,
    state.trophies,
    state.clTrophies,
    state.cupTrophies,
    state.season,
    userClub?.name,
  ]);

  const totalWeeks = useMemo(
    () => getTotalLeagueWeeks(state.clubs.length),
    [state.clubs.length]
  );

  const remainingMarketMs = Math.max(0, state.marketResetAt - nowMs);

  const currentUserFixture = useMemo(() => {
    if (!state.userClubId || state.currentWeek > totalWeeks) return null;
    return (
      state.fixtures.find(
        (f) =>
          f.week === state.currentWeek &&
          !f.played &&
          (f.homeClubId === state.userClubId || f.awayClubId === state.userClubId)
      ) ?? null
    );
  }, [state.fixtures, state.currentWeek, state.userClubId, totalWeeks]);

  const isImmersiveMatch =
    Boolean(onlineLiveBroadcast) ||
    (section === 'match' &&
      (Boolean(friendlyOpponent) || (activeMode === 'career' && Boolean(currentUserFixture))) &&
      liveMatchActive);

  const isOnlineMode = activeMode === 'online';
  const onlineNextMatchAt = state.onlineNextMatchAt ?? getNextDailyMatchTimestamp(nowMs);
  const onlineCountdownMs = Math.max(0, onlineNextMatchAt - nowMs);
  const todayKey = getTodayDateKey(nowMs);
  const onlinePlayedToday = isOnlineMode && state.onlineLastPlayedDate === todayKey;
  const daytimeCompToday = getDaytimeCompetitionForDate(nowMs);
  const onlineIsCupDay =
    isOnlineMode &&
    daytimeCompToday === 'cup' &&
    Boolean(state.nationalCup && state.nationalCup.stage !== 'finished');
  // Manager being active during 13:55-14:35 or 20:55-21:35 awards +1.5% sideline bonus
  const onlineBonusActive = isOnlineMode && isWithinOnlineBonusWindow(nowMs);

  // Global Online League schedule (active even when user is in Kariyer Modu or another tab)
  const onlineState = statesByMode.online;
  const onlineHasClub = Boolean(onlineState.started && onlineState.userClubId);
  const onlinePlayedTodayGlobal = onlineHasClub && onlineState.onlineLastPlayedDate === todayKey;
  const onlinePlayedDaytimeGlobal = onlineHasClub && onlineState.onlineLastDaytimeDate === todayKey;
  const onlineDaytimeComp: 'champions' | 'cup' = daytimeCompToday;
  const onlineDaytimeAvailable =
    onlineHasClub &&
    (onlineDaytimeComp === 'champions'
      ? Boolean(onlineState.championsLeague && onlineState.championsLeague.stage !== 'finished')
      : Boolean(onlineState.nationalCup && onlineState.nationalCup.stage !== 'finished'));
  const onlineTotalWeeksGlobal = getTotalLeagueWeeks(onlineState.clubs.length);
  const onlineCurrentFixtureGlobal =
    onlineHasClub && onlineState.currentWeek <= onlineTotalWeeksGlobal
      ? onlineState.fixtures.find(
          (f) =>
            f.week === onlineState.currentWeek &&
            !f.played &&
            (f.homeClubId === onlineState.userClubId || f.awayClubId === onlineState.userClubId)
        ) ?? null
      : null;
  const nowDate = new Date(nowMs);
  const nowMins = nowDate.getHours() * 60 + nowDate.getMinutes();

  const isDaytimeFiveMinWarning =
    onlineDaytimeAvailable &&
    !onlinePlayedDaytimeGlobal &&
    nowMins >= 13 * 60 + 55 &&
    nowMins < 14 * 60;
  const isEveningFiveMinWarning =
    onlineHasClub &&
    !onlinePlayedTodayGlobal &&
    Boolean(onlineCurrentFixtureGlobal) &&
    nowMins >= 20 * 60 + 55 &&
    nowMins < 21 * 60;
  const isFiveMinWarning = isDaytimeFiveMinWarning || isEveningFiveMinWarning;
  const fiveMinCompetitionLabel: 'Lig' | 'Şampiyonlar Ligi' | 'Ulusal Kupa' = isDaytimeFiveMinWarning
    ? onlineDaytimeComp === 'champions'
      ? 'Şampiyonlar Ligi'
      : 'Ulusal Kupa'
    : 'Lig';
  const fiveMinAlertSlotKey = `${isDaytimeFiveMinWarning ? 'day' : 'eve'}_${todayKey}`;
  const fiveMinTargetMs = new Date(
    nowDate.getFullYear(),
    nowDate.getMonth(),
    nowDate.getDate(),
    isDaytimeFiveMinWarning ? 14 : 21,
    0,
    0
  ).getTime();

  const isCupLiveWindow =
    onlineDaytimeAvailable &&
    !onlinePlayedDaytimeGlobal &&
    nowMins >= 14 * 60 &&
    nowMins < 14 * 60 + 5;
  const isAfterDaytimeWindow =
    onlineDaytimeAvailable &&
    !onlinePlayedDaytimeGlobal &&
    nowMins >= 14 * 60 + 5;

  const isLiveWindowOpenGlobal =
    onlineHasClub &&
    !onlinePlayedTodayGlobal &&
    Boolean(onlineCurrentFixtureGlobal) &&
    nowMins >= 21 * 60 &&
    nowMins < 21 * 60 + 5;
  const isAfterLiveWindowGlobal =
    onlineHasClub &&
    !onlinePlayedTodayGlobal &&
    Boolean(onlineCurrentFixtureGlobal) &&
    nowMins >= 21 * 60 + 5;

  const friendlyFixture: Fixture | null = useMemo(() => {
    if (!friendlyOpponent || !userClub) return null;
    return {
      id: `friendly_${userClub.id}_${friendlyOpponent.id}`,
      week: state.currentWeek,
      homeClubId: userClub.id,
      awayClubId: friendlyOpponent.id,
      played: false,
      homeGoals: 0,
      awayGoals: 0,
      attendance: 0,
      ticketIncome: 0,
      weather: 'day',
    };
  }, [friendlyOpponent, userClub, state.currentWeek]);

  const activeLiveBannerInfo = useMemo<{
    kind: 'friendly' | 'league' | 'cup' | 'champions';
    label: string;
    matchup: string;
  } | null>(() => {
    if (friendlyOpponent && friendlyFixture && userClub) {
      return {
        kind: 'friendly',
        label: 'HAZIRLIK MAÇI',
        matchup: `${userClub.shortName} vs ${friendlyOpponent.shortName}`,
      };
    }
    if (isLiveWindowOpenGlobal && onlineCurrentFixtureGlobal) {
      const h = onlineState.clubs.find((c) => c.id === onlineCurrentFixtureGlobal.homeClubId);
      const a = onlineState.clubs.find((c) => c.id === onlineCurrentFixtureGlobal.awayClubId);
      if (h && a) {
        return {
          kind: 'league',
          label: '21:00 ONLİNE LİG',
          matchup: `${h.shortName} vs ${a.shortName}`,
        };
      }
    }
    if (isCupLiveWindow) {
      if (onlineDaytimeComp === 'cup' && onlineState.nationalCup) {
        const cm = onlineState.nationalCup.matches.find(
          (m) =>
            m.round === onlineState.nationalCup!.round &&
            !m.played &&
            (m.homeClubId === onlineState.userClubId || m.awayClubId === onlineState.userClubId)
        );
        if (cm) {
          return {
            kind: 'cup',
            label: '14:00 ULUSAL KUPA',
            matchup: `${cm.homeName} vs ${cm.awayName}`,
          };
        }
      }
      if (onlineDaytimeComp === 'champions' && onlineState.championsLeague) {
        const clm = onlineState.championsLeague.matches.find(
          (m) =>
            m.round === onlineState.championsLeague!.round &&
            !m.played &&
            (m.homeTeamId === onlineState.championsLeague!.userTeamId ||
              m.awayTeamId === onlineState.championsLeague!.userTeamId)
        );
        if (clm) {
          const ht = onlineState.championsLeague.teams.find((t) => t.id === clm.homeTeamId);
          const at = onlineState.championsLeague.teams.find((t) => t.id === clm.awayTeamId);
          if (ht && at) {
            return {
              kind: 'champions',
              label: '14:00 ŞAMPİYONLAR LİGİ',
              matchup: `${ht.shortName} vs ${at.shortName}`,
            };
          }
        }
      }
    }
    return null;
  }, [
    friendlyOpponent,
    friendlyFixture,
    userClub,
    isLiveWindowOpenGlobal,
    onlineCurrentFixtureGlobal,
    onlineState.clubs,
    onlineState.nationalCup,
    onlineState.championsLeague,
    onlineState.userClubId,
    isCupLiveWindow,
    onlineDaytimeComp,
  ]);

  // Close Notification Bell & Chat Room popovers on outside click or Escape
  useEffect(() => {
    if (!notifOpen && !chatOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (notifOpen && notifMenuRef.current && !notifMenuRef.current.contains(target)) {
        setNotifOpen(false);
      }
      if (chatOpen && chatMenuRef.current && !chatMenuRef.current.contains(target)) {
        setChatOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNotifOpen(false);
        setChatOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [notifOpen, chatOpen]);

  const handleOpenDirectMessage = (target: DirectChatTarget) => {
    if (!target.uid || target.uid === authUser?.uid) return;
    setNotifOpen(false);
    setDmTarget(target);
    setChatTab('dm');
    setChatOpen(true);
  };

  const READ_NOTIF_TTL_MS = 24 * 60 * 60 * 1000;
  const MAX_NOTIFICATIONS = 15;

  const markNotifsRead = (ids: string[]) => {
    if (ids.length === 0) return;
    const now = Date.now();
    setReadNotifMap((prev) => {
      const next: Record<string, number> = {};
      let changed = false;
      for (const [k, v] of Object.entries(prev)) {
        if (now - v < READ_NOTIF_TTL_MS) {
          next[k] = v;
        } else {
          changed = true;
        }
      }
      for (const id of ids) {
        if (next[id] === undefined) {
          next[id] = now;
          changed = true;
        }
      }
      if (!changed) return prev;
      const entries = Object.entries(next)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 120);
      const bounded = Object.fromEntries(entries);
      try {
        localStorage.setItem('mk_read_notifs_v1', JSON.stringify(bounded));
      } catch {
        // ignore storage quota errors
      }
      return bounded;
    });
  };

  // Auto-prune expired (>24h) read notification records on mount
  useEffect(() => {
    const now = Date.now();
    setReadNotifMap((prev) => {
      const next: Record<string, number> = {};
      let removed = false;
      for (const [k, v] of Object.entries(prev)) {
        if (now - v < READ_NOTIF_TTL_MS) {
          next[k] = v;
        } else {
          removed = true;
        }
      }
      if (!removed) return prev;
      try {
        localStorage.setItem('mk_read_notifs_v1', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const clubNotifications = useMemo(() => {
    type BellNotifItem = {
      id: string;
      kind: 'live' | 'prematch' | 'offer' | 'job' | 'injury' | 'news';
      title: string;
      subtitle: string;
      badge?: string;
      countdownMs?: number;
      countdownKind?: 'match' | 'offer';
      actionLabel: string;
      targetSection?: NavSection;
      liveKind?: 'league' | 'cup' | 'champions' | 'friendly';
      newsCategory?: string;
    };
    const items: BellNotifItem[] = [];

    if (activeLiveBannerInfo && viewer2D?.mode !== 'live') {
      items.push({
        id: `live-${activeLiveBannerInfo.kind}-${activeLiveBannerInfo.matchup}`,
        kind: 'live',
        title: `CANLI: ${activeLiveBannerInfo.matchup}`,
        subtitle: `${activeLiveBannerInfo.label} şu an canlı oynanıyor.`,
        badge: 'CANLI',
        actionLabel: 'Maçı İzle',
        liveKind: activeLiveBannerInfo.kind,
      });
    }

    if (isFiveMinWarning) {
      items.push({
        id: `5m-${fiveMinAlertSlotKey}`,
        kind: 'prematch',
        title: `${fiveMinCompetitionLabel} Maçına 5 Dakika Kaldı!`,
        subtitle: 'Başlamadan önce ilk 11 ve taktiklerini kontrol et.',
        countdownMs: fiveMinTargetMs,
        countdownKind: 'match',
        actionLabel: 'Kadroya Git',
        targetSection: 'squad',
      });
    }

    for (const offer of state.incomingOffers) {
      items.push({
        id: `offer-${offer.id}-${offer.fee}`,
        kind: 'offer',
        title: `Transfer Teklifi: ${offer.playerName}`,
        subtitle: `${offer.biddingClubShort} kulübü ${formatTRY(offer.fee)} teklif etti.`,
        countdownMs: offer.expiresAt ?? (offer.createdAt ?? nowMs) + INCOMING_OFFER_TTL_MS,
        countdownKind: 'offer',
        actionLabel: 'Teklifleri Gör',
        targetSection: 'transfer',
      });
    }

    if (state.pendingManagerOffer) {
      items.push({
        id: `job-${state.pendingManagerOffer.clubId}-${state.pendingManagerOffer.offeredWeek}`,
        kind: 'job',
        title: `Menajerlik Teklifi: ${state.pendingManagerOffer.shortName}`,
        subtitle: `${state.pendingManagerOffer.clubName} seninle sözleşme imzalamak istiyor.`,
        actionLabel: 'Teklifi İncele',
        targetSection: 'dashboard',
      });
    }

    if (userClub) {
      const injured = userClub.players.filter((p) => (p.injuryWeeks ?? 0) > 0);
      for (const p of injured) {
        items.push({
          id: `injury-${p.id}-${p.injuryWeeks}`,
          kind: 'injury',
          title: `Sakatlık Uyarısı: ${p.name}`,
          subtitle: `${p.position} · ${p.injuryWeeks} hafta sahalardan uzak. Sağlık merkezinde tedavi edebilirsin.`,
          actionLabel: 'Sağlık Merkezine Git',
          targetSection: 'training',
        });
      }
    }

    for (const n of state.news.slice(0, 8)) {
      const target: NavSection =
        n.category === 'transfer'
          ? 'transfer'
          : n.category === 'training'
            ? 'training'
            : n.category === 'stadium'
              ? 'stadium'
              : n.category === 'match'
                ? 'league'
                : n.category === 'season'
                  ? 'season'
                  : 'dashboard';
      items.push({
        id: `news-${n.id}`,
        kind: 'news',
        title: `Hafta ${n.week} · Kulüp Bilgilendirme`,
        subtitle: n.text,
        actionLabel: n.category === 'match' ? 'Maç Özeti' : 'Detayı Gör',
        targetSection: target,
        newsCategory: n.category,
      });
    }

    const filtered = items.filter((item) => {
      const readAt = readNotifMap[item.id];
      if (readAt === undefined) return true;
      return nowMs - readAt < READ_NOTIF_TTL_MS;
    });

    const sorted = filtered.sort((a, b) => {
      const aRead = readNotifMap[a.id] !== undefined ? 1 : 0;
      const bRead = readNotifMap[b.id] !== undefined ? 1 : 0;
      return aRead - bRead;
    });

    return sorted.slice(0, MAX_NOTIFICATIONS);
  }, [
    activeLiveBannerInfo,
    viewer2D?.mode,
    isFiveMinWarning,
    fiveMinAlertSlotKey,
    fiveMinCompetitionLabel,
    fiveMinTargetMs,
    state.incomingOffers,
    state.pendingManagerOffer,
    state.news,
    userClub,
    readNotifMap,
    nowMs,
  ]);

  const unreadNotifCount = useMemo(
    () => clubNotifications.filter((item) => readNotifMap[item.id] === undefined).length,
    [clubNotifications, readNotifMap]
  );

  useEffect(() => {
    if (section !== 'match' || (!currentUserFixture && !friendlyOpponent)) {
      setLiveMatchActive(false);
    }
  }, [section, currentUserFixture, friendlyOpponent]);

  const handleJoinLeagueRoom = async (rawCode: string) => {
    const cleanCode = rawCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16) || 'ANADOLU1';
    const room = await joinOrCreateLeagueRoom(cleanCode);
    setState((prev) => ({
      ...prev,
      leagueRoomCode: room.code,
      leagueRoomName: room.name,
      claimedClubs: room.claimedClubs,
    }));
    pushToast(`Lig odasına bağlanıldı: #${room.code}`, 'emerald');
  };

  const handleSelectClub = (clubId: string) => {
    const selected = state.clubs.find((c) => c.id === clubId);
    if (!selected) return;

    // Single-account rule: prevent creating a second club/career for an already-registered Google or Phone account
    const accKey = getAccountRegistryKey(
      state.manager.authMethod,
      state.manager.email,
      state.manager.phone
    );
    if (accKey) {
      const reg = readAccountRegistry()[accKey];
      if (reg) {
        const existingSaved = loadGameFromStorage(reg.mode);
        if (existingSaved && existingSaved.started && existingSaved.userClubId) {
          setStatesByMode((prev) => ({ ...prev, [reg.mode]: existingSaved }));
          setActiveMode(reg.mode);
          saveActiveMode(reg.mode);
          setSection('hub');
          pushToast(DUPLICATE_ACCOUNT_WARNING, 'amber');
          return;
        }
      }
    }

    const roomCode = state.leagueRoomCode || 'ANADOLU1';
    const managerName = state.manager.name || 'Teknik Direktör';
    const ownerId = authUser?.uid || 'local';
    if (state.leagueRoomCode && authUser) {
      void claimClubInRoom(roomCode, clubId, managerName);
    }
    const nextState: GameState = {
      ...state,
      started: true,
      userClubId: clubId,
      leagueRoomCode: roomCode,
      leagueRoomName: state.leagueRoomName || `Anadolu Ligi #${roomCode}`,
      claimedClubs: {
        ...(state.claimedClubs ?? {}),
        [clubId]: { managerName, ownerId },
      },
      nationalCup: buildNationalCupBracket(state.clubs, clubId, state.season),
      marketResetAt: Date.now() + MARKET_REFRESH_MS,
      lastSavedAt: Date.now(),
      news: [
        createNews(1, state.season, 'board', `${selected.name} ile yeni bir dönem başladı! Başarılar.`),
        ...state.news,
      ].slice(0, 15),
    };
    setState(nextState);
    saveGameToStorage(nextState, activeMode);
    registerAccountInLocalRegistry(accKey, activeMode, clubId);
    try {
      localStorage.removeItem(LOGGED_OUT_KEY);
    } catch {
      // ignore storage errors
    }
    setExplicitLoggedOut(false);
    setSection('hub');
    pushToast(`${selected.name} başına geçtiniz!`, 'emerald');
  };

  const handleResumeSaved = () => {
    const saved = loadGameFromStorage(activeMode) ?? loadGameFromStorage('career');
    if (!saved) {
      pushToast('Kayıtlı kariyer bulunamadı.', 'rose');
      return;
    }
    const targetMode: GameMode = saved.gameMode ?? activeMode;
    if (targetMode !== activeMode) {
      setActiveMode(targetMode);
      saveActiveMode(targetMode);
    }
    setStatesByMode((prev) => ({ ...prev, [targetMode]: saved }));
    setSection('hub');
    pushToast('Kayıtlı kariyer yüklendi.', 'emerald');
  };

  const handleSelectTacticPreset = (clubId: string, presetId: TacticPresetId, resetCustom = true) => {
    const preset = TACTIC_PRESET_MAP[presetId];
    if (!preset) return;
    setState((prev) => ({
      ...prev,
      clubs: prev.clubs.map((c) =>
        c.id === clubId
          ? {
              ...c,
              tacticPreset: presetId,
              formation: preset.formation,
              customPositions: resetCustom ? {} : c.customPositions,
            }
          : c
      ),
    }));
    pushToast(`Taktik "${preset.name}" olarak güncellendi.`, 'emerald');
  };

  const handleUpdatePlayerPosition = (clubId: string, playerId: string, x: number, y: number) => {
    setState((prev) => ({
      ...prev,
      clubs: prev.clubs.map((c) =>
        c.id === clubId
          ? {
              ...c,
              customPositions: {
                ...(c.customPositions ?? {}),
                [playerId]: { x, y },
              },
            }
          : c
      ),
    }));
  };

  const handleResetCustomPositions = () => {
    if (!state.userClubId) return;
    setState((prev) => ({
      ...prev,
      clubs: prev.clubs.map((c) =>
        c.id === prev.userClubId ? { ...c, customPositions: {} } : c
      ),
    }));
    pushToast('Oyuncu pozisyonları taktik şablonuna sıfırlandı.', 'amber');
  };

  const handleSwapPlayers = (playerAId: string, playerBId: string) => {
    if (!state.userClubId) return;
    setState((prev) => ({
      ...prev,
      clubs: prev.clubs.map((c) => {
        if (c.id !== prev.userClubId) return c;
        const pA = c.players.find((p) => p.id === playerAId);
        const pB = c.players.find((p) => p.id === playerBId);
        if (!pA || !pB) return c;
        return {
          ...c,
          players: c.players.map((p) => {
            if (p.id === pA.id) return { ...p, isStarter: pB.isStarter, slotIndex: pB.slotIndex };
            if (p.id === pB.id) return { ...p, isStarter: pA.isStarter, slotIndex: pA.slotIndex };
            return p;
          }),
        };
      }),
    }));
    pushToast('Oyuncuların kadrodaki yerleri değiştirildi.', 'emerald');
  };

  const handleLiveSub = (clubId: string, outPlayerId: string, inPlayerId: string) => {
    setState((prev) => ({
      ...prev,
      clubs: prev.clubs.map((c) => {
        if (c.id !== clubId) return c;
        const outP = c.players.find((p) => p.id === outPlayerId);
        const inP = c.players.find((p) => p.id === inPlayerId);
        if (!outP || !inP) return c;
        return {
          ...c,
          players: c.players.map((p) => {
            if (p.id === outP.id) return { ...p, isStarter: false, slotIndex: null };
            if (p.id === inP.id) return { ...p, isStarter: true, slotIndex: outP.slotIndex };
            return p;
          }),
        };
      }),
    }));
    pushToast('Canlı oyuncu değişikliği yapıldı.', 'emerald');
  };

  const handleExpandStadium = () => {
    if (!userClub || !guardAction('expand_stadium')) return;
    const cost = getStadiumExpandCost(userClub.stadiumLevel);
    if (userClub.stadiumLevel >= 10) {
      pushToast('Stadyum zaten maksimum seviyede.', 'amber');
      return;
    }
    if (userClub.budget < cost) {
      pushToast('Tribün büyütmek için bütçeniz yetersiz.', 'rose');
      return;
    }
    setState((prev) => {
      const target = prev.clubs.find((c) => c.id === prev.userClubId);
      if (!target || target.stadiumLevel >= 10 || target.budget < getStadiumExpandCost(target.stadiumLevel)) {
        return prev;
      }
      const actualCost = getStadiumExpandCost(target.stadiumLevel);
      const clubs = prev.clubs.map((c) =>
        c.id === prev.userClubId
          ? {
              ...c,
              budget: Math.max(0, c.budget - actualCost),
              stadiumCapacity: c.stadiumCapacity + 5000,
              stadiumLevel: c.stadiumLevel + 1,
            }
          : c
      );
      const next: GameState = {
        ...prev,
        clubs,
        news: [
          createNews(
            Math.min(getTotalLeagueWeeks(prev.clubs.length), prev.currentWeek),
            prev.season,
            'stadium',
            `${userClub.stadiumName} genişletildi! +5.000 yeni koltuk eklendi (Maliyet: ${formatTRY(cost)}).`
          ),
          ...prev.news,
        ].slice(0, 15),
      };
      return { ...next, fired: checkFiredCondition(next) };
    });
    pushToast(`Tribün büyütüldü! +5.000 koltuk (${formatTRY(cost)})`, 'emerald');
  };

  const handleChangeTicketPrice = (price: number) => {
    setState((prev) => ({
      ...prev,
      clubs: prev.clubs.map((c) =>
        c.id === prev.userClubId ? { ...c, ticketPrice: price } : c
      ),
    }));
  };

  const handleUpgradeFacility = (key: 'academy' | 'medical' | 'training') => {
    if (!userClub || !guardAction(`upgrade_${key}`)) return;
    const fieldMap = {
      academy: { prop: 'academyLevel' as const, label: 'Altyapı Akademisi' },
      medical: { prop: 'medicalLevel' as const, label: 'Sağlık Merkezi' },
      training: { prop: 'trainingLevel' as const, label: 'Antrenman Tesisleri' },
    };
    const meta = fieldMap[key];
    const currentLv = userClub[meta.prop] ?? 1;
    if (currentLv >= 8) {
      pushToast(`${meta.label} maksimum seviyede.`, 'amber');
      return;
    }
    const cost = getFacilityUpgradeCost(currentLv);
    if (userClub.budget < cost) {
      pushToast(`${meta.label} yükseltmesi için bütçe yetersiz.`, 'rose');
      return;
    }
    setState((prev) => {
      const target = prev.clubs.find((c) => c.id === prev.userClubId);
      const curLv = target ? (target[meta.prop] ?? 1) : 8;
      const actualCost = getFacilityUpgradeCost(curLv);
      if (!target || curLv >= 8 || target.budget < actualCost) return prev;
      const clubs = prev.clubs.map((c) =>
        c.id === prev.userClubId
          ? { ...c, budget: Math.max(0, c.budget - actualCost), [meta.prop]: curLv + 1 }
          : c
      );
      const next: GameState = {
        ...prev,
        clubs,
        news: [
          createNews(
            Math.min(getTotalLeagueWeeks(prev.clubs.length), prev.currentWeek),
            prev.season,
            'stadium',
            `${meta.label} Seviye ${currentLv + 1} oldu! (Maliyet: ${formatTRY(cost)})`
          ),
          ...prev.news,
        ].slice(0, 15),
      };
      return { ...next, fired: checkFiredCondition(next) };
    });
    pushToast(`${meta.label} Seviye ${currentLv + 1} olarak yükseltildi!`, 'emerald');
  };

  const handleAutoFixLineup = () => {
    if (!userClub) return;
    const { updatedClub, swappedCount } = autoFixUnavailableStarters(userClub);
    if (swappedCount === 0) return;
    setState((prev) => ({
      ...prev,
      clubs: prev.clubs.map((c) => (c.id === updatedClub.id ? updatedClub : c)),
    }));
    pushToast(`${swappedCount} sakat/cezalı oyuncu yedeklerle değiştirildi.`, 'emerald');
  };

  const handleToggleVip = () => {
    setState((prev) => {
      const nextVip = !prev.vipActive;
      const grantBonus = nextVip && !prev.vipBonusClaimed;
      pushToast(
        nextVip
          ? grantBonus
            ? 'VIP Menajer aktif! +100 Elmas hoş geldin hediyesi, +%20 gelişim ve haftalık sponsor bonusu açıldı.'
            : 'VIP Menajer aktif! +%20 gelişim ve haftalık sponsor bonusu açıldı.'
          : 'VIP Menajer üyeliği duraklatıldı.',
        nextVip ? 'emerald' : 'amber'
      );
      return {
        ...prev,
        vipActive: nextVip,
        vipExpiresAt: nextVip ? Date.now() + 30 * 24 * 60 * 60 * 1000 : null,
        vipBonusClaimed: prev.vipBonusClaimed || grantBonus,
        diamonds: (prev.diamonds ?? 0) + (grantBonus ? 100 : 0),
      };
    });
  };

  const handleBuyDiamonds = (amount: number, priceLabel: string) => {
    setState((prev) => ({ ...prev, diamonds: (prev.diamonds ?? 0) + amount }));
    pushToast(`Test paketi eklendi: +${amount} Elmas (${priceLabel})`, 'emerald');
  };

  const handleSpendCashInjection = () => {
    if (!guardAction('shop_cash') || (state.diamonds ?? 0) < 25) return;
    setState((prev) => {
      if ((prev.diamonds ?? 0) < 25) return prev;
      return {
        ...prev,
        diamonds: Math.max(0, (prev.diamonds ?? 0) - 25),
        clubs: prev.clubs.map((c) =>
          c.id === prev.userClubId ? { ...c, budget: c.budget + 1_500_000 } : c
        ),
      };
    });
    pushToast('Acil nakit desteği eklendi: +₺1.500.000', 'emerald');
  };

  const handleSpendFullEnergy = () => {
    if (!guardAction('shop_energy', 500) || !userClub) return;
    if ((state.diamonds ?? 0) < 15) {
      pushToast('Tam enerji desteği için 15 Elmas gerekiyor.', 'rose');
      return;
    }
    setState((prev) => {
      if ((prev.diamonds ?? 0) < 15) return prev;
      return {
        ...prev,
        diamonds: Math.max(0, (prev.diamonds ?? 0) - 15),
        clubs: prev.clubs.map((c) =>
          c.id === prev.userClubId
            ? {
                ...c,
                players: c.players.map((p) => ({
                  ...p,
                  fitness: 100,
                  morale: Math.min(100, p.morale + 10),
                })),
              }
            : c
        ),
      };
    });
    pushToast('Tüm kadro %100 enerjiye ve +10 morale ulaştı!', 'emerald');
  };

  const handleSpendHealInjuries = () => {
    if (!guardAction('shop_heal') || (state.diamonds ?? 0) < 20 || !userClub) return;
    setState((prev) => {
      if ((prev.diamonds ?? 0) < 20) return prev;
      return {
        ...prev,
        diamonds: Math.max(0, (prev.diamonds ?? 0) - 20),
        clubs: prev.clubs.map((c) =>
          c.id === prev.userClubId
            ? {
                ...c,
                players: c.players.map((p) => ({
                  ...p,
                  injuryWeeks: 0,
                  injuryHours: 0,
                  fitness: Math.max(p.fitness, 88),
                })),
              }
            : c
        ),
      };
    });
    pushToast('Tüm sakat oyuncular tedavi edildi!', 'emerald');
  };

  const handleSpendYouthScout = () => {
    if (!guardAction('shop_scout') || (state.diamonds ?? 0) < 30 || !userClub) return;
    const maxSquad = state.vipActive ? 30 : 26;
    if (userClub.players.length >= maxSquad) {
      pushToast(
        state.vipActive
          ? `Maksimum kadro limitine (${maxSquad}) ulaştınız.`
          : `Maksimum kadro limitine (${maxSquad}) ulaştınız. VIP üyelikle limit 30'a çıkar!`,
        'amber'
      );
      return;
    }
    const used = new Set<string>();
    state.clubs.forEach((c) => c.players.forEach((p) => used.add(p.name)));
    const usedNums = new Set(userClub.players.map((p) => p.shirtNumber));
    let shirtNumber = 77;
    for (let n = 12; n <= 99; n++) {
      if (!usedNums.has(n)) {
        shirtNumber = n;
        break;
      }
    }
    const positions = ['KL', 'STP', 'SLB', 'SĞB', 'MDO', 'MO', 'MOO', 'SLK', 'SĞK', 'SNT'] as const;
    const pos = positions[Math.floor(Math.random() * positions.length)];
    const wonderkid = createRegenPlayer(pos, used, 66, 72, shirtNumber);
    wonderkid.potential = Math.max(88, Math.min(96, wonderkid.potential + 4));
    setState((prev) => {
      if ((prev.diamonds ?? 0) < 30) return prev;
      const club = prev.clubs.find((c) => c.id === prev.userClubId);
      const limit = prev.vipActive ? 30 : 26;
      if (!club || club.players.length >= limit) return prev;
      return {
        ...prev,
        diamonds: Math.max(0, (prev.diamonds ?? 0) - 30),
        clubs: prev.clubs.map((c) =>
          c.id === prev.userClubId ? { ...c, players: [...c.players, wonderkid] } : c
        ),
        news: [
          createNews(
            Math.min(getTotalLeagueWeeks(prev.clubs.length), prev.currentWeek),
            prev.season,
            'transfer',
            `Özel Genç Taraması: ${wonderkid.name} (${wonderkid.position}, ${wonderkid.rating}/${wonderkid.potential}) kadroya katıldı!`
          ),
          ...prev.news,
        ].slice(0, 15),
      };
    });
    pushToast(`${wonderkid.name} (${wonderkid.rating}/${wonderkid.potential}) kadroya katıldı!`, 'emerald');
  };

  const handleRenameClub = (
    payload: { name: string; shortName: string; shortCode: string; stadiumName: string },
    payment: 'diamonds' | 'ad' | 'vip'
  ) => {
    if (!guardAction('rename_club', 600) || !userClub) return;
    if (payment === 'diamonds' && (state.diamonds ?? 0) < 25) {
      pushToast('Kulüp & stadyum adını değiştirmek için 25 Elmas gerekiyor.', 'rose');
      return;
    }
    if (payment === 'vip' && !state.vipActive) {
      pushToast('Bu seçenek sadece aktif VIP üyeler içindir.', 'amber');
      return;
    }

    const nextName = payload.name.trim() || userClub.name;
    const nextShort = payload.shortName.trim() || nextName.slice(0, 14);
    const nextCode =
      payload.shortCode
        .trim()
        .toUpperCase()
        .replace(/[^A-ZÇĞİÖŞÜ0-9]/g, '')
        .slice(0, 3) || userClub.shortCode;
    const nextStadium = payload.stadiumName.trim() || userClub.stadiumName;

    setState((prev) => {
      if (payment === 'diamonds' && (prev.diamonds ?? 0) < 25) return prev;
      if (payment === 'vip' && !prev.vipActive) return prev;
      const diamondCost = payment === 'diamonds' ? 25 : 0;
      return {
        ...prev,
        diamonds: Math.max(0, (prev.diamonds ?? 0) - diamondCost),
        clubs: prev.clubs.map((c) =>
          c.id === prev.userClubId
            ? {
                ...c,
                name: nextName,
                shortName: nextShort,
                shortCode: nextCode,
                stadiumName: nextStadium,
              }
            : c
        ),
        news: [
          createNews(
            Math.min(getTotalLeagueWeeks(prev.clubs.length), prev.currentWeek),
            prev.season,
            'stadium',
            `Kulüp kimliği yenilendi! Yeni ad: ${nextName} (${nextCode}) · Stadyum: ${nextStadium}.`
          ),
          ...prev.news,
        ].slice(0, 15),
      };
    });
    pushToast(`Kulüp adı "${nextName}" ve stadyum "${nextStadium}" olarak güncellendi!`, 'emerald');
  };

  const handleSelectOrUnlockCrest = (
    shape: CrestShapeId,
    payment: 'free' | 'diamonds' | 'ad' | 'vip'
  ) => {
    if (!guardAction(`crest_${shape}`, 400) || !userClub) return;
    const item = CREST_SHOP_ITEMS.find((i) => i.id === shape);
    if (!item) return;
    const unlocked = new Set(userClub.unlockedCrests ?? []);
    const alreadyOwned = item.isFree || unlocked.has(shape);

    if (!alreadyOwned) {
      if (payment === 'diamonds' && (state.diamonds ?? 0) < item.diamondCost) {
        pushToast(`Bu armayı açmak için ${item.diamondCost} Elmas gerekiyor.`, 'rose');
        return;
      }
      if (payment === 'vip' && !state.vipActive) {
        pushToast('VIP ile ücretsiz açmak için VIP üyelik gerekiyor.', 'amber');
        return;
      }
      if (payment === 'free') {
        pushToast('Önce bu özel armayı Elmas, reklam veya VIP ile açın.', 'amber');
        return;
      }
    }

    setState((prev) => {
      const club = prev.clubs.find((c) => c.id === prev.userClubId);
      if (!club) return prev;
      const ownedSet = new Set(club.unlockedCrests ?? []);
      const isOwnedNow = item.isFree || ownedSet.has(shape);
      const cost = !isOwnedNow && payment === 'diamonds' ? item.diamondCost : 0;
      if (cost > 0 && (prev.diamonds ?? 0) < cost) return prev;
      if (!isOwnedNow && payment === 'vip' && !prev.vipActive) return prev;
      if (!isOwnedNow) ownedSet.add(shape);
      return {
        ...prev,
        diamonds: Math.max(0, (prev.diamonds ?? 0) - cost),
        clubs: prev.clubs.map((c) =>
          c.id === prev.userClubId
            ? { ...c, crestShape: shape, unlockedCrests: Array.from(ownedSet) }
            : c
        ),
      };
    });
    pushToast(
      alreadyOwned ? `"${item.label}" arması kuşanıldı!` : `"${item.label}" arması kalıcı olarak açıldı ve kuşanıldı!`,
      'emerald'
    );
  };

  const handleSelectOrUnlockKit = (
    pattern: KitPatternId,
    payment: 'free' | 'diamonds' | 'ad' | 'vip'
  ) => {
    if (!guardAction(`kit_${pattern}`, 400) || !userClub) return;
    const item = KIT_SHOP_ITEMS.find((i) => i.id === pattern);
    if (!item) return;
    const unlocked = new Set(userClub.unlockedKits ?? []);
    const alreadyOwned = item.isFree || unlocked.has(pattern);

    if (!alreadyOwned) {
      if (payment === 'diamonds' && (state.diamonds ?? 0) < item.diamondCost) {
        pushToast(`Bu formayı açmak için ${item.diamondCost} Elmas gerekiyor.`, 'rose');
        return;
      }
      if (payment === 'vip' && !state.vipActive) {
        pushToast('VIP ile ücretsiz açmak için VIP üyelik gerekiyor.', 'amber');
        return;
      }
      if (payment === 'free') {
        pushToast('Önce bu özel formayı Elmas, reklam veya VIP ile açın.', 'amber');
        return;
      }
    }

    setState((prev) => {
      const club = prev.clubs.find((c) => c.id === prev.userClubId);
      if (!club) return prev;
      const ownedSet = new Set(club.unlockedKits ?? []);
      const isOwnedNow = item.isFree || ownedSet.has(pattern);
      const cost = !isOwnedNow && payment === 'diamonds' ? item.diamondCost : 0;
      if (cost > 0 && (prev.diamonds ?? 0) < cost) return prev;
      if (!isOwnedNow && payment === 'vip' && !prev.vipActive) return prev;
      if (!isOwnedNow) ownedSet.add(pattern);
      return {
        ...prev,
        diamonds: Math.max(0, (prev.diamonds ?? 0) - cost),
        clubs: prev.clubs.map((c) =>
          c.id === prev.userClubId
            ? { ...c, kitPattern: pattern, unlockedKits: Array.from(ownedSet) }
            : c
        ),
      };
    });
    pushToast(
      alreadyOwned ? `"${item.label}" forması kuşanıldı!` : `"${item.label}" forması kalıcı olarak açıldı ve kuşanıldı!`,
      'emerald'
    );
  };

  const handleHealSinglePlayer = (playerId: string, payment: 'diamonds' | 'ad' | 'vip') => {
    if (!guardAction(`heal_${playerId}`, 500) || !userClub) return;
    const target = userClub.players.find((p) => p.id === playerId);
    if (!target || (target.injuryWeeks ?? 0) <= 0) return;

    if (payment === 'diamonds' && (state.diamonds ?? 0) < 10) {
      pushToast('Hızlı tedavi için 10 Elmas gerekiyor.', 'rose');
      return;
    }
    if (payment === 'vip' && !state.vipActive) {
      pushToast('Ücretsiz hızlı tedavi VIP üyelere özeldir.', 'amber');
      return;
    }

    setState((prev) => {
      const cost = payment === 'diamonds' ? 10 : 0;
      if (cost > 0 && (prev.diamonds ?? 0) < cost) return prev;
      if (payment === 'vip' && !prev.vipActive) return prev;
      return {
        ...prev,
        diamonds: Math.max(0, (prev.diamonds ?? 0) - cost),
        clubs: prev.clubs.map((c) =>
          c.id === prev.userClubId
            ? {
                ...c,
                players: c.players.map((p) =>
                  p.id === playerId
                    ? { ...p, injuryWeeks: 0, injuryHours: 0, fitness: Math.max(p.fitness, 88) }
                    : p
                ),
              }
            : c
        ),
      };
    });
    pushToast(`${target.name} tamamen iyileşti ve oynamaya hazır!`, 'emerald');
  };

  const handleRunScout = (
    tier: 'standard' | 'special' | 'vip',
    payment: 'free' | 'diamonds' | 'ad' | 'vip'
  ) => {
    if (!guardAction(`scout_${tier}`, 600) || !userClub) return;
    const maxSquad = state.vipActive ? 30 : 26;
    if (userClub.players.length >= maxSquad) {
      pushToast(
        state.vipActive
          ? `Maksimum kadro limitine (${maxSquad}) ulaştınız.`
          : `Maksimum kadro limitine (${maxSquad}) ulaştınız. VIP üyelikle limit 30'a çıkar!`,
        'amber'
      );
      return;
    }

    if (tier === 'standard' && state.lastStandardScoutWeek === state.currentWeek) {
      pushToast('Bu haftaki ücretsiz standart scout taramanızı zaten kullandınız.', 'amber');
      return;
    }
    if (tier === 'vip') {
      if (!state.vipActive) {
        pushToast('Elit VIP Scout haftalık ücretsiz hakkı VIP üyelere özeldir.', 'amber');
        return;
      }
      if (state.lastVipScoutWeek === state.currentWeek) {
        pushToast('Bu haftaki ücretsiz Elit VIP Scout hakkınızı zaten kullandınız.', 'amber');
        return;
      }
    }
    if (tier === 'special' && payment === 'diamonds' && (state.diamonds ?? 0) < 15) {
      pushToast('Özel Scout taraması için 15 Elmas gerekiyor.', 'rose');
      return;
    }

    const used = new Set<string>();
    state.clubs.forEach((c) => c.players.forEach((p) => used.add(p.name)));
    const usedNums = new Set(userClub.players.map((p) => p.shirtNumber));
    let shirtNumber = 44;
    for (let n = 12; n <= 99; n++) {
      if (!usedNums.has(n)) {
        shirtNumber = n;
        break;
      }
    }
    const positions = ['KL', 'STP', 'SLB', 'SĞB', 'MDO', 'MO', 'MOO', 'SLK', 'SĞK', 'SNT'] as const;
    const pos = positions[Math.floor(Math.random() * positions.length)];

    let minRating = 52;
    let maxRating = 58;
    let minPot = 55;
    let maxPot = 68;
    let label = 'Standart Altyapı Taraması';
    if (tier === 'special') {
      minRating = 60;
      maxRating = 66;
      minPot = 70;
      maxPot = 84;
      label = 'Özel Scout Keşfi';
    } else if (tier === 'vip') {
      minRating = 67;
      maxRating = 73;
      minPot = 80;
      maxPot = 94;
      label = 'Elit VIP Scout Yıldızı';
    }

    const prospect = createRegenPlayer(pos, used, minRating, maxRating, shirtNumber);
    const rolledPot = minPot + Math.floor(Math.random() * (maxPot - minPot + 1));
    prospect.potential = Math.max(Math.max(minPot, prospect.rating + 2), Math.min(maxPot, rolledPot));

    setState((prev) => {
      const club = prev.clubs.find((c) => c.id === prev.userClubId);
      const limit = prev.vipActive ? 30 : 26;
      if (!club || club.players.length >= limit) return prev;
      if (tier === 'standard' && prev.lastStandardScoutWeek === prev.currentWeek) return prev;
      if (tier === 'vip' && (!prev.vipActive || prev.lastVipScoutWeek === prev.currentWeek)) return prev;
      const cost = tier === 'special' && payment === 'diamonds' ? 15 : 0;
      if (cost > 0 && (prev.diamonds ?? 0) < cost) return prev;

      return {
        ...prev,
        diamonds: Math.max(0, (prev.diamonds ?? 0) - cost),
        lastStandardScoutWeek: tier === 'standard' ? prev.currentWeek : prev.lastStandardScoutWeek,
        lastVipScoutWeek: tier === 'vip' ? prev.currentWeek : prev.lastVipScoutWeek,
        clubs: prev.clubs.map((c) =>
          c.id === prev.userClubId ? { ...c, players: [...c.players, prospect] } : c
        ),
        news: [
          createNews(
            Math.min(getTotalLeagueWeeks(prev.clubs.length), prev.currentWeek),
            prev.season,
            'transfer',
            `${label}: ${prospect.name} (${prospect.position}, ${prospect.rating}/${prospect.potential} pot.) altyapıdan kadroya katıldı!`
          ),
          ...prev.news,
        ].slice(0, 15),
      };
    });

    pushToast(`${label}: ${prospect.name} (${prospect.rating}/${prospect.potential} pot.) kadroya katıldı!`, 'emerald');
  };

  const handleClaimAdReward = (kind: 'cash' | 'fitness') => {
    if (!guardAction(`ad_reward_${kind}`, 1500)) return;
    const cooldownMs = 3 * 60 * 1000;
    const now = Date.now();
    if (!state.vipActive && now < (state.adCooldownUntil ?? 0)) {
      pushToast('Reklam ödülü bekleme süresi henüz dolmadı.', 'amber');
      return;
    }
    setState((prev) => {
      if (!prev.vipActive && Date.now() < (prev.adCooldownUntil ?? 0)) return prev;
      return {
        ...prev,
        adCooldownUntil: prev.vipActive ? prev.adCooldownUntil ?? 0 : Date.now() + cooldownMs,
        clubs: prev.clubs.map((c) => {
          if (c.id !== prev.userClubId) return c;
          if (kind === 'cash') return { ...c, budget: c.budget + 250_000 };
          return {
            ...c,
            players: c.players.map((p) => ({
              ...p,
              fitness: Math.min(100, p.fitness + 15),
              morale: Math.min(100, p.morale + 15),
            })),
          };
        }),
      };
    });
    pushToast(
      kind === 'cash'
        ? 'Ödül alındı: +₺250.000'
        : 'Ödül alındı: Tüm takıma +%15 kondisyon ve +%15 moral!',
      'emerald'
    );
  };

  const handleSignOut = async () => {
    try {
      await signOutUser();
    } catch {
      // still clear local session cleanly
    }
    try {
      localStorage.setItem(LOGGED_OUT_KEY, '1');
    } catch {
      // ignore storage errors
    }
    setExplicitLoggedOut(true);
    setAuthPassed(false);
    setLiveMatchActive(false);
    setFriendlyOpponent(null);
    pushToast('Oturum kapatıldı.', 'amber');
  };

  const finalizeWeekIfReady = (
    nextState: GameState,
    userResult: LiveMatchResult | null,
    modeOverride: GameMode = activeMode
  ): GameState => {
    const completedWeek = nextState.currentWeek;
    const remainingWeekMatches = nextState.fixtures.filter(
      (f) => f.week === completedWeek && !f.played
    );
    const hasTacticalEdge =
      Boolean(nextState.winBonusActive) ||
      Boolean(nextState.secretCampActive) ||
      modeOverride === 'online';
    const bonusClubId = hasTacticalEdge ? nextState.userClubId : null;
    let working = nextState;
    remainingWeekMatches.forEach((fix) => {
      const hRaw = working.clubs.find((c) => c.id === fix.homeClubId);
      const aRaw = working.clubs.find((c) => c.id === fix.awayClubId);
      if (!hRaw || !aRaw) return;
      const h = autoFixUnavailableStarters(hRaw).updatedClub;
      const a = autoFixUnavailableStarters(aRaw).updatedClub;
      const res = simulateMatchQuick(fix, h, a, h.tacticPreset ?? 'dengeli', bonusClubId);
      working = applyMatchResultToState(working, res, 'league');
    });

    const nextWeek = working.currentWeek + 1;
    const isSeasonDone = nextWeek > getTotalLeagueWeeks(working.clubs.length);
    const updated: GameState = {
      ...working,
      currentWeek: nextWeek,
      winBonusActive: false,
      secretCampActive: false,
      onlineLastPlayedDate: modeOverride === 'online' ? getTodayDateKey() : working.onlineLastPlayedDate,
      onlineNextMatchAt: modeOverride === 'online' ? getNextDailyMatchTimestamp() : working.onlineNextMatchAt,
      seasonSummary: isSeasonDone ? buildSeasonEndSummary({ ...working, currentWeek: nextWeek }) : null,
    };
    const evaluated = evaluateBoardAndOffers(updated, completedWeek, userResult);
    const { prestigePoints, earnedBadges } = evaluatePrestigeAndBadges(evaluated);
    return { ...evaluated, prestigePoints, earnedBadges };
  };

  const buildOnlineReplayForFixture = (
    targetState: GameState,
    fix: Fixture,
    bonusApplied: boolean
  ): { replay: OnlineMatchReplay; result: LiveMatchResult } | null => {
    const homeRaw = targetState.clubs.find((c) => c.id === fix.homeClubId);
    const awayRaw = targetState.clubs.find((c) => c.id === fix.awayClubId);
    if (!homeRaw || !awayRaw) return null;
    const home = autoFixUnavailableStarters(homeRaw).updatedClub;
    const away = autoFixUnavailableStarters(awayRaw).updatedClub;
    const edgeBonus =
      bonusApplied || Boolean(targetState.winBonusActive) || Boolean(targetState.secretCampActive);
    const result = simulateMatchQuick(
      fix,
      home,
      away,
      home.tacticPreset ?? 'dengeli',
      edgeBonus ? targetState.userClubId : null
    );
    const extraEvents: MatchEvent[] = [...result.events];
    if (extraEvents.length < 6) {
      const chancePool: Array<{ type: MatchEvent['type']; label: string }> = [
        { type: 'chance', label: 'Ceza sahası dışından sert şut, auta gitti!' },
        { type: 'save', label: 'Kaleci müthiş uzanarak gole izin vermedi!' },
        { type: 'post', label: 'Top direkten döndü! Tribünler ayağa kalktı.' },
        { type: 'chance', label: 'Kanattan etkili orta, savunma son anda uzaklaştırdı.' },
      ];
      const needed = 6 - extraEvents.length;
      for (let i = 0; i < needed; i++) {
        const club = i % 2 === 0 ? home : away;
        const picked = chancePool[i % chancePool.length];
        extraEvents.push({
          minute: Math.min(89, 10 + i * 14 + Math.floor(Math.random() * 8)),
          type: picked.type,
          clubId: club.id,
          text: `${club.shortName}: ${picked.label}`,
        });
      }
    }
    const replay: OnlineMatchReplay = {
      fixtureId: fix.id,
      competition: 'league',
      dateKey: getTodayDateKey(),
      homeClubId: home.id,
      awayClubId: away.id,
      homeName: home.shortName,
      awayName: away.shortName,
      homeCode: home.shortCode,
      awayCode: away.shortCode,
      homeColor: home.primaryColor,
      awayColor: away.primaryColor,
      homeGoals: result.homeGoals,
      awayGoals: result.awayGoals,
      bonusApplied: edgeBonus,
      events: extraEvents.sort((a, b) => a.minute - b.minute),
      goalScorers: result.goalScorers,
      attendance: result.attendance,
      ticketIncome: result.ticketIncome,
      playedAt: Date.now(),
    };
    return { replay, result };
  };

  const commitOnlineResult = (result: LiveMatchResult, replay: OnlineMatchReplay) => {
    setStatesByMode((prevAll) => {
      const prev = prevAll.online;
      const targetFix = prev.fixtures.find((f) => f.id === result.fixtureId);
      if (!targetFix || targetFix.played || targetFix.week !== prev.currentWeek) {
        return prevAll;
      }
      const withUserMatch = applyMatchResultToState(prev, result, 'league');
      const finalized = finalizeWeekIfReady(withUserMatch, result, 'online');
      return {
        ...prevAll,
        online: {
          ...finalized,
          lastOnlineReplay: replay,
        },
      };
    });
  };

  const getScheduledKickoffMs = (kind: 'league' | 'cup' | 'champions'): number => {
    const d = new Date();
    d.setHours(kind === 'league' ? 21 : 14, 0, 0, 0);
    return d.getTime();
  };

  const openFinishedMatchSummary = (preferredKind?: 'league' | 'cup' | 'champions') => {
    const target = statesByMode.online;
    const saved = target.lastOnlineReplay;
    if (saved && (!preferredKind || saved.competition === preferredKind)) {
      viewerCommittedRef.current = true;
      setViewer2D({ replay: saved, mode: 'summary', pendingResult: null });
      return true;
    }
    if (saved && !preferredKind) {
      viewerCommittedRef.current = true;
      setViewer2D({ replay: saved, mode: 'summary', pendingResult: null });
      return true;
    }

    // Fallback: build a faithful post-match summary directly from the played fixture/cup/CL record
    if ((!preferredKind || preferredKind === 'league') && target.userClubId) {
      const played = [...target.fixtures]
        .filter((f) => f.played && (f.homeClubId === target.userClubId || f.awayClubId === target.userClubId))
        .sort((a, b) => b.week - a.week)[0];
      if (played) {
        const h = target.clubs.find((c) => c.id === played.homeClubId);
        const a = target.clubs.find((c) => c.id === played.awayClubId);
        if (h && a) {
          const replay: OnlineMatchReplay = {
            fixtureId: played.id,
            competition: 'league',
            dateKey: target.onlineLastPlayedDate ?? getTodayDateKey(),
            homeClubId: h.id,
            awayClubId: a.id,
            homeName: h.shortName,
            awayName: a.shortName,
            homeCode: h.shortCode,
            awayCode: a.shortCode,
            homeColor: h.primaryColor,
            awayColor: a.primaryColor,
            homeGoals: played.homeGoals,
            awayGoals: played.awayGoals,
            bonusApplied: true,
            events: [],
            goalScorers: [],
            attendance: played.attendance ?? 0,
            ticketIncome: played.ticketIncome ?? 0,
            playedAt: Date.now(),
          };
          viewerCommittedRef.current = true;
          setViewer2D({ replay, mode: 'summary', pendingResult: null });
          return true;
        }
      }
    }

    if (preferredKind === 'cup' && target.nationalCup && target.userClubId) {
      const playedCup = [...target.nationalCup.matches]
        .reverse()
        .find((m) => m.played && (m.homeClubId === target.userClubId || m.awayClubId === target.userClubId));
      if (playedCup) {
        const h = target.clubs.find((c) => c.id === playedCup.homeClubId);
        const a = target.clubs.find((c) => c.id === playedCup.awayClubId);
        const replay: OnlineMatchReplay = {
          fixtureId: playedCup.id,
          competition: 'cup',
          dateKey: target.onlineLastDaytimeDate ?? getTodayDateKey(),
          homeClubId: playedCup.homeClubId,
          awayClubId: playedCup.awayClubId,
          homeName: h?.shortName ?? playedCup.homeName,
          awayName: a?.shortName ?? playedCup.awayName,
          homeCode: h?.shortCode ?? playedCup.homeName.slice(0, 3).toUpperCase(),
          awayCode: a?.shortCode ?? playedCup.awayName.slice(0, 3).toUpperCase(),
          homeColor: h?.primaryColor ?? '#10B981',
          awayColor: a?.primaryColor ?? '#3B82F6',
          homeGoals: playedCup.homeGoals,
          awayGoals: playedCup.awayGoals,
          bonusApplied: true,
          events: [],
          goalScorers: [],
          attendance: 0,
          ticketIncome: 0,
          playedAt: Date.now(),
        };
        viewerCommittedRef.current = true;
        setViewer2D({ replay, mode: 'summary', pendingResult: null });
        return true;
      }
    }

    if (preferredKind === 'champions' && target.championsLeague) {
      const cl = target.championsLeague;
      const playedCl = [...cl.matches]
        .reverse()
        .find((m) => m.played && (m.homeTeamId === cl.userTeamId || m.awayTeamId === cl.userTeamId));
      if (playedCl) {
        const ht = cl.teams.find((t) => t.id === playedCl.homeTeamId);
        const at = cl.teams.find((t) => t.id === playedCl.awayTeamId);
        const replay: OnlineMatchReplay = {
          fixtureId: playedCl.id,
          competition: 'champions',
          dateKey: target.onlineLastDaytimeDate ?? getTodayDateKey(),
          homeClubId: playedCl.homeTeamId,
          awayClubId: playedCl.awayTeamId,
          homeName: ht?.shortName ?? 'Ev Sahibi',
          awayName: at?.shortName ?? 'Deplasman',
          homeCode: ht?.shortCode ?? 'EVS',
          awayCode: at?.shortCode ?? 'DEP',
          homeColor: ht?.primaryColor ?? '#10B981',
          awayColor: at?.primaryColor ?? '#3B82F6',
          homeGoals: playedCl.homeGoals,
          awayGoals: playedCl.awayGoals,
          bonusApplied: true,
          events: [],
          goalScorers: [],
          attendance: 0,
          ticketIncome: 0,
          playedAt: Date.now(),
        };
        viewerCommittedRef.current = true;
        setViewer2D({ replay, mode: 'summary', pendingResult: null });
        return true;
      }
    }

    if (saved) {
      viewerCommittedRef.current = true;
      setViewer2D({ replay: saved, mode: 'summary', pendingResult: null });
      return true;
    }
    return false;
  };

  const handleWatchLiveBroadcast = async (preferredKind?: 'league' | 'cup' | 'champions' | 'friendly') => {
    const targetKind = preferredKind ?? activeLiveBannerInfo?.kind;
    if (!targetKind) return;

    if (targetKind === 'friendly') {
      if (friendlyOpponent && friendlyFixture) {
        setSection('match');
        setLiveMatchActive(true);
      }
      return;
    }

    const target = statesByMode.online;
    if (!target.started || !target.userClubId) return;

    const nowEpoch = Date.now();
    const todayStr = getTodayDateKey();
    const scheduledKickoffMs = getScheduledKickoffMs(targetKind);
    const liveWindowEnded = nowEpoch >= scheduledKickoffMs + 5 * 60 * 1000;
    const roomCode = target.leagueRoomCode || 'ANADOLU1';

    if (targetKind === 'league') {
      const fx = onlineCurrentFixtureGlobal;
      if (!fx || fx.played || target.onlineLastPlayedDate === todayStr || liveWindowEnded) {
        if (!openFinishedMatchSummary('league')) {
          setSection('league');
        }
        return;
      }
      const hRaw = target.clubs.find((c) => c.id === fx.homeClubId);
      const aRaw = target.clubs.find((c) => c.id === fx.awayClubId);
      if (!hRaw || !aRaw) return;
      const homeClub = autoFixUnavailableStarters(hRaw).updatedClub;
      const awayClub = autoFixUnavailableStarters(aRaw).updatedClub;
      const liveMatchKey = buildLiveMatchKey(roomCode, 'league', fx.id);
      const synced = await getOrCreateLiveMatchDoc({
        matchKey: liveMatchKey,
        roomCode,
        competition: 'league',
        homeClubId: homeClub.id,
        awayClubId: awayClub.id,
        kickoffAtMs: scheduledKickoffMs,
        homeTactic: homeClub.tacticPreset ?? 'dengeli',
        awayTactic: awayClub.tacticPreset ?? 'dengeli',
      }).catch(() => null);
      if (synced?.status === 'finished') {
        if (!openFinishedMatchSummary('league')) setSection('league');
        return;
      }
      setOnlineLiveBroadcast({
        kind: 'league',
        fixture: fx,
        homeClub,
        awayClub,
        matchId: fx.id,
        liveMatchKey,
        kickoffAtMs: synced?.kickoffAtMs ?? scheduledKickoffMs,
      });
      return;
    }

    if (targetKind === 'cup' && target.nationalCup) {
      const cm = target.nationalCup.matches.find(
        (m) =>
          m.round === target.nationalCup!.round &&
          (m.homeClubId === target.userClubId || m.awayClubId === target.userClubId)
      );
      if (!cm || cm.played || target.onlineLastDaytimeDate === todayStr || liveWindowEnded) {
        if (!openFinishedMatchSummary('cup')) {
          setSection('league');
        }
        return;
      }
      const hRaw = target.clubs.find((c) => c.id === cm.homeClubId);
      const aRaw = target.clubs.find((c) => c.id === cm.awayClubId);
      if (!hRaw || !aRaw) return;
      const homeClub = autoFixUnavailableStarters(hRaw).updatedClub;
      const awayClub = autoFixUnavailableStarters(aRaw).updatedClub;
      const liveMatchKey = buildLiveMatchKey(roomCode, 'cup', cm.id);
      const synced = await getOrCreateLiveMatchDoc({
        matchKey: liveMatchKey,
        roomCode,
        competition: 'cup',
        homeClubId: homeClub.id,
        awayClubId: awayClub.id,
        kickoffAtMs: scheduledKickoffMs,
        homeTactic: homeClub.tacticPreset ?? 'dengeli',
        awayTactic: awayClub.tacticPreset ?? 'dengeli',
      }).catch(() => null);
      if (synced?.status === 'finished') {
        if (!openFinishedMatchSummary('cup')) setSection('league');
        return;
      }
      setOnlineLiveBroadcast({
        kind: 'cup',
        fixture: {
          id: cm.id,
          week: target.currentWeek,
          homeClubId: homeClub.id,
          awayClubId: awayClub.id,
          played: false,
          homeGoals: 0,
          awayGoals: 0,
          attendance: 0,
          ticketIncome: 0,
          weather: 'day',
        },
        homeClub,
        awayClub,
        matchId: cm.id,
        liveMatchKey,
        kickoffAtMs: synced?.kickoffAtMs ?? scheduledKickoffMs,
      });
      return;
    }

    if (targetKind === 'champions' && target.championsLeague) {
      const cl = target.championsLeague;
      const clm = cl.matches.find(
        (m) =>
          m.round === cl.round &&
          (m.homeTeamId === cl.userTeamId || m.awayTeamId === cl.userTeamId)
      );
      if (!clm || clm.played || target.onlineLastDaytimeDate === todayStr || liveWindowEnded) {
        if (!openFinishedMatchSummary('champions')) {
          setSection('league');
        }
        return;
      }
      const ht = cl.teams.find((t) => t.id === clm.homeTeamId);
      const at = cl.teams.find((t) => t.id === clm.awayTeamId);
      if (!ht || !at) return;

      const resolveCLClub = (team: CLTeam): Club => {
        if (team.id === cl.userTeamId) {
          const uc = target.clubs.find((c) => c.id === target.userClubId);
          if (uc) return autoFixUnavailableStarters(uc).updatedClub;
        }
        if (team.id.startsWith('cl_ally_')) {
          const allyId = team.id.replace('cl_ally_', '');
          const ac = target.clubs.find((c) => c.id === allyId);
          if (ac) return autoFixUnavailableStarters(ac).updatedClub;
        }
        return buildClubFromCLTeam(team);
      };

      const homeClub = resolveCLClub(ht);
      const awayClub = resolveCLClub(at);
      const liveMatchKey = buildLiveMatchKey(roomCode, 'champions', clm.id);
      const synced = await getOrCreateLiveMatchDoc({
        matchKey: liveMatchKey,
        roomCode,
        competition: 'champions',
        homeClubId: homeClub.id,
        awayClubId: awayClub.id,
        kickoffAtMs: scheduledKickoffMs,
        homeTactic: homeClub.tacticPreset ?? 'dengeli',
        awayTactic: awayClub.tacticPreset ?? 'dengeli',
      }).catch(() => null);
      if (synced?.status === 'finished') {
        if (!openFinishedMatchSummary('champions')) setSection('league');
        return;
      }
      setOnlineLiveBroadcast({
        kind: 'champions',
        fixture: {
          id: clm.id,
          week: target.currentWeek,
          homeClubId: homeClub.id,
          awayClubId: awayClub.id,
          played: false,
          homeGoals: 0,
          awayGoals: 0,
          attendance: 0,
          ticketIncome: 0,
          weather: 'night',
        },
        homeClub,
        awayClub,
        matchId: clm.id,
        liveMatchKey,
        kickoffAtMs: synced?.kickoffAtMs ?? scheduledKickoffMs,
      });
    }
  };

  const handleOnlineBroadcastComplete = (result: LiveMatchResult) => {
    const active = onlineLiveBroadcast;
    if (!active) return;

    if (active.kind === 'league') {
      const replay: OnlineMatchReplay = {
        fixtureId: result.fixtureId,
        competition: 'league',
        dateKey: getTodayDateKey(),
        homeClubId: active.homeClub.id,
        awayClubId: active.awayClub.id,
        homeName: active.homeClub.shortName,
        awayName: active.awayClub.shortName,
        homeCode: active.homeClub.shortCode,
        awayCode: active.awayClub.shortCode,
        homeColor: active.homeClub.primaryColor,
        awayColor: active.awayClub.primaryColor,
        homeGoals: result.homeGoals,
        awayGoals: result.awayGoals,
        bonusApplied: true,
        events: result.events,
        goalScorers: result.goalScorers,
        attendance: result.attendance,
        ticketIncome: result.ticketIncome,
        playedAt: Date.now(),
        stats: result.stats,
      };
      commitOnlineResult(result, replay);
      setOnlineLiveBroadcast(null);
      viewerCommittedRef.current = true;
      setViewer2D({ replay, mode: 'summary', pendingResult: null });
      pushToast('21:00 Online Lig maçı canlı izlendi ve lige işlendi!', 'emerald');
      return;
    }

    if (active.kind === 'cup') {
      const replay: OnlineMatchReplay = {
        fixtureId: active.matchId,
        competition: 'cup',
        dateKey: getTodayDateKey(),
        homeClubId: active.homeClub.id,
        awayClubId: active.awayClub.id,
        homeName: active.homeClub.shortName,
        awayName: active.awayClub.shortName,
        homeCode: active.homeClub.shortCode,
        awayCode: active.awayClub.shortCode,
        homeColor: active.homeClub.primaryColor,
        awayColor: active.awayClub.primaryColor,
        homeGoals: result.homeGoals,
        awayGoals: result.awayGoals,
        bonusApplied: true,
        events: result.events,
        goalScorers: result.goalScorers,
        attendance: result.attendance,
        ticketIncome: result.ticketIncome,
        playedAt: Date.now(),
        stats: result.stats,
      };
      setStatesByMode((prevAll) => {
        const prev = prevAll.online;
        if (!prev.started || !prev.userClubId || prev.onlineLastDaytimeDate === todayKey) {
          return prevAll;
        }
        const cup = prev.nationalCup ?? buildNationalCupBracket(prev.clubs, prev.userClubId, prev.season);
        if (cup.stage === 'finished') return prevAll;
        const { next, cashReward, wonTrophy, note } = advanceNationalCupRound(
          cup,
          prev.clubs,
          prev.userClubId,
          { homeGoals: result.homeGoals, awayGoals: result.awayGoals }
        );
        const headline = createPressHeadline(
          prev.currentWeek,
          prev.season,
          wonTrophy ? 'ULUSAL KUPA ŞAMPİYONU!' : `Ulusal Kupa: ${note}`,
          note,
          'KUPA'
        );
        const updatedBase: GameState = {
          ...prev,
          clubs: prev.clubs.map((c) =>
            c.id === prev.userClubId && cashReward > 0 ? { ...c, budget: c.budget + cashReward } : c
          ),
          cupTrophies: (prev.cupTrophies ?? 0) + (wonTrophy ? 1 : 0),
          nationalCup: next,
          onlineLastDaytimeDate: todayKey,
          lastOnlineReplay: replay,
          pressHeadlines: [headline, ...(prev.pressHeadlines ?? [])].slice(0, 15),
          news: [
            createNews(
              Math.min(getTotalLeagueWeeks(prev.clubs.length), prev.currentWeek),
              prev.season,
              'board',
              `14:00 Ulusal Kupa: ${note}`
            ),
            ...prev.news,
          ].slice(0, 15),
        };
        const { prestigePoints, earnedBadges } = evaluatePrestigeAndBadges(updatedBase);
        pushToast(`14:00 Ulusal Kupa tamamlandı: ${note}`, wonTrophy ? 'emerald' : 'amber');
        return { ...prevAll, online: { ...updatedBase, prestigePoints, earnedBadges } };
      });
      setOnlineLiveBroadcast(null);
      viewerCommittedRef.current = true;
      setViewer2D({ replay, mode: 'summary', pendingResult: null });
      return;
    }

    if (active.kind === 'champions') {
      const replay: OnlineMatchReplay = {
        fixtureId: active.matchId,
        competition: 'champions',
        dateKey: getTodayDateKey(),
        homeClubId: active.homeClub.id,
        awayClubId: active.awayClub.id,
        homeName: active.homeClub.shortName,
        awayName: active.awayClub.shortName,
        homeCode: active.homeClub.shortCode,
        awayCode: active.awayClub.shortCode,
        homeColor: active.homeClub.primaryColor,
        awayColor: active.awayClub.primaryColor,
        homeGoals: result.homeGoals,
        awayGoals: result.awayGoals,
        bonusApplied: true,
        events: result.events,
        goalScorers: result.goalScorers,
        attendance: result.attendance,
        ticketIncome: result.ticketIncome,
        playedAt: Date.now(),
        stats: result.stats,
      };
      setStatesByMode((prevAll) => {
        const prev = prevAll.online;
        if (!prev.started || !prev.userClubId || prev.onlineLastDaytimeDate === todayKey) {
          return prevAll;
        }
        if (!prev.championsLeague || prev.championsLeague.stage === 'finished') return prevAll;
        const { next, cashReward, wonTrophy, note } = advanceChampionsLeagueRound(
          prev.championsLeague,
          { homeGoals: result.homeGoals, awayGoals: result.awayGoals }
        );
        const userTeamId = prev.championsLeague.userTeamId;
        const prevRound = prev.championsLeague.round;
        const userMatch = next.matches.find(
          (m) =>
            m.round === prevRound &&
            m.played &&
            (m.homeTeamId === userTeamId || m.awayTeamId === userTeamId)
        );
        let nextClubs = prev.clubs.map((c) =>
          c.id === prev.userClubId && cashReward > 0 ? { ...c, budget: c.budget + cashReward } : c
        );
        if (userMatch) {
          const isHome = userMatch.homeTeamId === userTeamId;
          const gf = isHome ? userMatch.homeGoals : userMatch.awayGoals;
          const ga = isHome ? userMatch.awayGoals : userMatch.homeGoals;
          const outcome: 'W' | 'D' | 'L' =
            userMatch.winnerTeamId === userTeamId
              ? 'W'
              : userMatch.winnerTeamId && userMatch.winnerTeamId !== userTeamId
                ? 'L'
                : gf > ga
                  ? 'W'
                  : gf === ga
                    ? 'D'
                    : 'L';
          nextClubs = applyCLRoundFatigue({ ...prev, clubs: nextClubs }, outcome).clubs;
        }
        const headline = createPressHeadline(
          prev.currentWeek,
          prev.season,
          wonTrophy ? 'AVRUPA ŞAMPİYONU!' : `Şampiyonlar Ligi: ${note}`,
          note,
          'AVRUPA'
        );
        const updatedBase: GameState = {
          ...prev,
          clubs: nextClubs,
          clTrophies: (prev.clTrophies ?? 0) + (wonTrophy ? 1 : 0),
          championsLeague: next,
          onlineLastDaytimeDate: todayKey,
          lastOnlineReplay: replay,
          pressHeadlines: [headline, ...(prev.pressHeadlines ?? [])].slice(0, 15),
          news: [
            createNews(
              Math.min(getTotalLeagueWeeks(prev.clubs.length), prev.currentWeek),
              prev.season,
              'board',
              `14:00 Şampiyonlar Ligi: ${note}`
            ),
            ...prev.news,
          ].slice(0, 15),
        };
        const { prestigePoints, earnedBadges } = evaluatePrestigeAndBadges(updatedBase);
        pushToast(`14:00 Şampiyonlar Ligi tamamlandı: ${note}`, wonTrophy ? 'emerald' : 'amber');
        return { ...prevAll, online: { ...updatedBase, prestigePoints, earnedBadges } };
      });
      setOnlineLiveBroadcast(null);
      viewerCommittedRef.current = true;
      setViewer2D({ replay, mode: 'summary', pendingResult: null });
    }
  };

  const handleStartLive2DMatch = () => {
    handleWatchLiveBroadcast('league');
  };

  const handleWatchHighlights = () => {
    const replay = statesByMode.online.lastOnlineReplay;
    if (!replay) return;
    viewerCommittedRef.current = true;
    setViewer2D({ replay, mode: 'summary', pendingResult: null });
  };

  const handleWatchCustomReplay = (replay: OnlineMatchReplay, mode: 'live' | 'highlights') => {
    if (mode === 'live' && isCupLiveWindow) {
      handleWatchLiveBroadcast(replay.competition === 'champions' ? 'champions' : 'cup');
      return;
    }
    viewerCommittedRef.current = true;
    setViewer2D({ replay, mode: 'summary', pendingResult: null });
  };

  const handleRequestNotifications = async () => {
    const res = await requestMatchNotificationPermission();
    setNotifPerm(res.permission);
    pushToast(res.message, res.ok ? 'emerald' : 'amber');
  };

  // Trigger 5-minute pre-match chime & PWA device notification at 13:55 (Cup/CL) and 20:55 (League)
  useEffect(() => {
    if (!isFiveMinWarning) return;
    const storageKey = 'menajerlik_last_5m_alert_v2';
    if (lastAlertSentDateRef.current === fiveMinAlertSlotKey) return;
    try {
      if (localStorage.getItem(storageKey) === fiveMinAlertSlotKey) {
        lastAlertSentDateRef.current = fiveMinAlertSlotKey;
        return;
      }
      localStorage.setItem(storageKey, fiveMinAlertSlotKey);
    } catch {
      // ignore storage errors
    }
    lastAlertSentDateRef.current = fiveMinAlertSlotKey;
    const timeStr = isDaytimeFiveMinWarning ? '14:00' : '21:00';
    playMatchAlertSound(state.soundMuted);
    void sendMatchNotification(
      `⚽ ${fiveMinCompetitionLabel} Maçına 5 Dakika Kaldı!`,
      `Kadronu kontrol et, saat ${timeStr}'da otomatik maç başlıyor.`,
      `mk-5m-${fiveMinAlertSlotKey}`
    );
  }, [isFiveMinWarning, fiveMinAlertSlotKey, fiveMinCompetitionLabel, isDaytimeFiveMinWarning, state.soundMuted]);

  // Auto-run daytime 14:00 Cup/CL round after 14:05 if user was away or online window passed
  useEffect(() => {
    if (!isAfterDaytimeWindow || onlineLiveBroadcast) return;
    setStatesByMode((prevAll) => {
      if (onlineLiveBroadcastRef.current) return prevAll;
      const prev = prevAll.online;
      if (!prev.started || !prev.userClubId || prev.onlineLastDaytimeDate === todayKey) {
        return prevAll;
      }
      if (onlineDaytimeComp === 'champions') {
        if (!prev.championsLeague || prev.championsLeague.stage === 'finished') return prevAll;
        const { next, cashReward, wonTrophy, note } = advanceChampionsLeagueRound(prev.championsLeague);
        const userTeamId = prev.championsLeague.userTeamId;
        const prevRound = prev.championsLeague.round;
        const userMatch = next.matches.find(
          (m) => m.round === prevRound && m.played && (m.homeTeamId === userTeamId || m.awayTeamId === userTeamId)
        );
        let nextClubs = prev.clubs.map((c) =>
          c.id === prev.userClubId && cashReward > 0 ? { ...c, budget: c.budget + cashReward } : c
        );
        let outcome: 'W' | 'D' | 'L' = 'D';
        if (userMatch) {
          const isHome = userMatch.homeTeamId === userTeamId;
          const gf = isHome ? userMatch.homeGoals : userMatch.awayGoals;
          const ga = isHome ? userMatch.awayGoals : userMatch.homeGoals;
          outcome =
            userMatch.winnerTeamId === userTeamId
              ? 'W'
              : userMatch.winnerTeamId && userMatch.winnerTeamId !== userTeamId
                ? 'L'
                : gf > ga
                  ? 'W'
                  : gf === ga
                    ? 'D'
                    : 'L';
          nextClubs = applyCLRoundFatigue({ ...prev, clubs: nextClubs }, outcome).clubs;
        }
        const headline = createPressHeadline(
          prev.currentWeek,
          prev.season,
          wonTrophy ? 'AVRUPA ŞAMPİYONU!' : `Şampiyonlar Ligi: ${note}`,
          note,
          'AVRUPA'
        );
        const updatedBase: GameState = {
          ...prev,
          clubs: nextClubs,
          clTrophies: (prev.clTrophies ?? 0) + (wonTrophy ? 1 : 0),
          championsLeague: next,
          onlineLastDaytimeDate: todayKey,
          pressHeadlines: [headline, ...(prev.pressHeadlines ?? [])].slice(0, 15),
          news: [
            createNews(Math.min(getTotalLeagueWeeks(prev.clubs.length), prev.currentWeek), prev.season, 'board', `14:00 Şampiyonlar Ligi: ${note}`),
            ...prev.news,
          ].slice(0, 15),
        };
        const { prestigePoints, earnedBadges } = evaluatePrestigeAndBadges(updatedBase);
        pushToast(`14:00 Şampiyonlar Ligi tamamlandı: ${note}`, wonTrophy ? 'emerald' : 'amber');
        return { ...prevAll, online: { ...updatedBase, prestigePoints, earnedBadges } };
      }

      // Odd calendar day -> Ulusal Kupa
      const cup = prev.nationalCup ?? buildNationalCupBracket(prev.clubs, prev.userClubId, prev.season);
      if (cup.stage === 'finished') return prevAll;
      const { next, cashReward, wonTrophy, note } = advanceNationalCupRound(cup, prev.clubs, prev.userClubId);
      const userMatch = next.matches.find(
        (m) => m.round === cup.round && m.played && (m.homeClubId === prev.userClubId || m.awayClubId === prev.userClubId)
      );
      const cupReplay: OnlineMatchReplay | null = userMatch
        ? {
            fixtureId: userMatch.id,
            competition: 'cup',
            dateKey: todayKey,
            homeClubId: userMatch.homeClubId,
            awayClubId: userMatch.awayClubId,
            homeName: userMatch.homeName,
            awayName: userMatch.awayName,
            homeCode: userMatch.homeCode,
            awayCode: userMatch.awayCode,
            homeColor: userMatch.homeColor,
            awayColor: userMatch.awayColor,
            homeGoals: userMatch.homeGoals,
            awayGoals: userMatch.awayGoals,
            bonusApplied: false,
            events: [
              {
                minute: 45,
                type: 'goal',
                clubId: userMatch.winnerClubId ?? userMatch.homeClubId,
                text: `Kupa Maçı: ${userMatch.homeName} ${userMatch.homeGoals}-${userMatch.awayGoals} ${userMatch.awayName}`,
              },
            ],
            goalScorers: [],
            attendance: 18500,
            ticketIncome: cashReward,
            playedAt: Date.now(),
          }
        : prev.lastOnlineReplay ?? null;

      const headline = createPressHeadline(
        prev.currentWeek,
        prev.season,
        wonTrophy ? 'ULUSAL KUPA ŞAMPİYONU!' : `Ulusal Kupa: ${note}`,
        note,
        'KUPA'
      );
      const updatedBase: GameState = {
        ...prev,
        clubs: prev.clubs.map((c) =>
          c.id === prev.userClubId && cashReward > 0 ? { ...c, budget: c.budget + cashReward } : c
        ),
        cupTrophies: (prev.cupTrophies ?? 0) + (wonTrophy ? 1 : 0),
        nationalCup: next,
        onlineLastDaytimeDate: todayKey,
        lastOnlineReplay: cupReplay,
        pressHeadlines: [headline, ...(prev.pressHeadlines ?? [])].slice(0, 15),
        news: [
          createNews(Math.min(getTotalLeagueWeeks(prev.clubs.length), prev.currentWeek), prev.season, 'board', `14:00 Ulusal Kupa: ${note}`),
          ...prev.news,
        ].slice(0, 15),
      };
      const { prestigePoints, earnedBadges } = evaluatePrestigeAndBadges(updatedBase);
      pushToast(`14:00 Ulusal Kupa tamamlandı: ${note}`, wonTrophy ? 'emerald' : 'amber');
      return { ...prevAll, online: { ...updatedBase, prestigePoints, earnedBadges } };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAfterDaytimeWindow, todayKey, onlineDaytimeComp]);

  // If manager missed the 21:00–21:05 live window, auto-simulate once and save replay for highlights
  useEffect(() => {
    if (
      !isAfterLiveWindowGlobal ||
      viewer2D?.mode === 'live' ||
      onlineLiveBroadcast ||
      !onlineCurrentFixtureGlobal
    ) {
      return;
    }
    const built = buildOnlineReplayForFixture(statesByMode.online, onlineCurrentFixtureGlobal, false);
    if (!built) return;
    commitOnlineResult(built.result, built.replay);
    pushToast(
      `21:00 Lig maçı otomatik tamamlandı (${built.replay.homeCode} ${built.replay.homeGoals}-${built.replay.awayGoals} ${built.replay.awayCode}). "Maç Özetini İzle" ile seyredebilirsiniz.`,
      'amber'
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAfterLiveWindowGlobal, onlineCurrentFixtureGlobal?.id, viewer2D?.mode, onlineLiveBroadcast]);

  const handleLiveMatchComplete = (result: LiveMatchResult) => {
    setState((prev) => {
      const targetFix = prev.fixtures.find((f) => f.id === result.fixtureId);
      if (!targetFix || targetFix.played || targetFix.week !== prev.currentWeek) {
        return prev;
      }
      const home = prev.clubs.find((c) => c.id === result.homeClubId);
      const away = prev.clubs.find((c) => c.id === result.awayClubId);
      const withUserMatch = applyMatchResultToState(prev, result, 'league');
      const finalized = finalizeWeekIfReady(withUserMatch, result);
      if (activeMode === 'online' && home && away) {
        const replay: OnlineMatchReplay = {
          fixtureId: result.fixtureId,
          competition: 'league',
          dateKey: getTodayDateKey(),
          homeClubId: home.id,
          awayClubId: away.id,
          homeName: home.shortName,
          awayName: away.shortName,
          homeCode: home.shortCode,
          awayCode: away.shortCode,
          homeColor: home.primaryColor,
          awayColor: away.primaryColor,
          homeGoals: result.homeGoals,
          awayGoals: result.awayGoals,
          bonusApplied: true,
          events: result.events,
          goalScorers: result.goalScorers,
          attendance: result.attendance,
          ticketIncome: result.ticketIncome,
          playedAt: Date.now(),
        };
        return { ...finalized, lastOnlineReplay: replay };
      }
      return finalized;
    });
    setSection('league');
    pushToast(
      activeMode === 'online'
        ? 'Günlük Online Lig maçı işlendi! Sıradaki maç yarın 21:00\'da.'
        : 'Maç sonucu lige işlendi ve hafta tamamlandı!',
      'emerald'
    );
  };

  const handleFriendlyComplete = (result: LiveMatchResult) => {
    if (!friendlyOpponent || !userClub) {
      setFriendlyOpponent(null);
      return;
    }
    const report: FriendlyMatchReport = {
      id: result.fixtureId,
      homeName: userClub.shortName,
      awayName: friendlyOpponent.shortName,
      homeCode: userClub.shortCode,
      awayCode: friendlyOpponent.shortCode,
      homeColor: userClub.primaryColor,
      awayColor: friendlyOpponent.primaryColor,
      homeGoals: result.homeGoals,
      awayGoals: result.awayGoals,
      homeShots: Math.max(result.homeGoals + 3, 7),
      awayShots: Math.max(result.awayGoals + 2, 6),
      homePoss: 52,
      awayPoss: 48,
      events: result.events
        .filter((e) => e.type === 'goal' || e.type === 'post' || e.type === 'save')
        .slice(-10)
        .map((e) => ({
          minute: e.minute,
          text: e.text,
          team: e.clubId === userClub.id ? 'home' : 'away',
          kind: e.type === 'goal' ? 'goal' : e.type === 'post' ? 'post' : 'save',
        })),
      playedAt: Date.now(),
    };
    setFriendlyReport(report);
    setFriendlyOpponent(null);
    setLiveMatchActive(false);
    pushToast('Hazırlık maçı tamamlandı (kadro, moral ve bütçe etkilenmedi).', 'emerald');
  };

  const handleRunTraining = (
    focus: TrainingFocus,
    payment: 'free' | 'ad' | 'diamonds' = 'free'
  ) => {
    if (!userClub || !guardAction('team_training', 450)) return;
    const today = getTodayDateKey();
    const freeUsedToday = state.teamTrainingFreeDate === today;

    if (freeUsedToday && payment === 'free') {
      pushToast('Günlük 1 ücretsiz takım antrenman hakkınızı kullandınız. Ek seans için Reklam İzle veya 5 Elmas kullanın.', 'amber');
      return;
    }
    if (payment === 'diamonds' && (state.diamonds ?? 0) < 5) {
      pushToast('Ek takım antrenmanı için 5 Elmas gerekiyor.', 'rose');
      return;
    }

    const preview = applyTrainingToClub(userClub, focus, Boolean(state.vipActive));
    if (preview.trainedCount === 0) {
      pushToast(preview.summary, 'amber');
      return;
    }
    setState((prev) => {
      const latestFreeUsed = prev.teamTrainingFreeDate === today;
      if (latestFreeUsed && payment === 'free') return prev;
      const latestCost = latestFreeUsed && payment === 'diamonds' ? 5 : 0;
      if (latestCost > 0 && (prev.diamonds ?? 0) < latestCost) return prev;
      const latestClub = prev.clubs.find((c) => c.id === prev.userClubId);
      if (!latestClub) return prev;
      const res = applyTrainingToClub(latestClub, focus, Boolean(prev.vipActive));
      if (res.trainedCount === 0) return prev;
      const nextStateBase: GameState = {
        ...prev,
        diamonds: Math.max(0, (prev.diamonds ?? 0) - latestCost),
        teamTrainingFreeDate: today,
        clubs: prev.clubs.map((c) => (c.id === res.updatedClub.id ? res.updatedClub : c)),
        trainingDoneWeek: prev.currentWeek,
        lastTrainingFocus: focus,
        youthDevelopedCount: (prev.youthDevelopedCount ?? 0) + res.youthUps,
        news: [
          createNews(Math.min(getTotalLeagueWeeks(prev.clubs.length), prev.currentWeek), prev.season, 'training', res.summary),
          ...prev.news,
        ].slice(0, 15),
      };
      const { prestigePoints, earnedBadges } = evaluatePrestigeAndBadges(nextStateBase);
      return { ...nextStateBase, prestigePoints, earnedBadges };
    });
    pushToast(preview.summary, 'emerald');
  };

  const handleTrainPlayer = (
    playerId: string,
    payment: 'free' | 'ad' | 'diamonds' = 'free'
  ) => {
    if (!userClub || !guardAction(`train_${playerId}`, 350)) return;
    const today = getTodayDateKey();
    const freeUsedToday = state.indivTrainingFreeDate === today;

    if (freeUsedToday && payment === 'free') {
      pushToast('Günlük 1 ücretsiz bireysel antrenman hakkınızı kullandınız. Ek çalışma için Reklam İzle veya 5 Elmas kullanın.', 'amber');
      return;
    }
    if (payment === 'diamonds' && (state.diamonds ?? 0) < 5) {
      pushToast('Ek bireysel çalışma için 5 Elmas gerekiyor.', 'rose');
      return;
    }

    const preview = applyIndividualTrainingToPlayer(userClub, playerId, Boolean(state.vipActive));
    if (!preview.trained) {
      pushToast(preview.summary, 'amber');
      return;
    }
    setState((prev) => {
      const latestFreeUsed = prev.indivTrainingFreeDate === today;
      if (latestFreeUsed && payment === 'free') return prev;
      const latestCost = latestFreeUsed && payment === 'diamonds' ? 5 : 0;
      if (latestCost > 0 && (prev.diamonds ?? 0) < latestCost) return prev;
      const latestClub = prev.clubs.find((c) => c.id === prev.userClubId);
      if (!latestClub) return prev;
      const res = applyIndividualTrainingToPlayer(latestClub, playerId, Boolean(prev.vipActive));
      if (!res.trained) return prev;
      const nextStateBase: GameState = {
        ...prev,
        diamonds: Math.max(0, (prev.diamonds ?? 0) - latestCost),
        indivTrainingFreeDate: today,
        clubs: prev.clubs.map((c) => (c.id === res.updatedClub.id ? res.updatedClub : c)),
        youthDevelopedCount: (prev.youthDevelopedCount ?? 0) + (res.leveledUp ? 1 : 0),
        news: [
          createNews(Math.min(getTotalLeagueWeeks(prev.clubs.length), prev.currentWeek), prev.season, 'training', res.summary),
          ...prev.news,
        ].slice(0, 15),
      };
      const { prestigePoints, earnedBadges } = evaluatePrestigeAndBadges(nextStateBase);
      return { ...nextStateBase, prestigePoints, earnedBadges };
    });
    pushToast(preview.summary, 'emerald');
  };

  const handleRenewContract = (playerId: string) => {
    if (!userClub || !guardAction(`renew_${playerId}`, 450)) return;
    const target = userClub.players.find((p) => p.id === playerId);
    if (!target) return;
    if (target.isLoaned) {
      pushToast('Kiralık oyuncuların sözleşmesi uzatılamaz.', 'amber');
      return;
    }
    const fee = getContractRenewalFee(target);
    if (userClub.budget < fee) {
      pushToast(`Sözleşme uzatmak için imza ücreti yetersiz (${formatTRY(fee)}).`, 'rose');
      return;
    }
    setState((prev) => {
      const club = prev.clubs.find((c) => c.id === prev.userClubId);
      if (!club || club.budget < fee) return prev;
      return {
        ...prev,
        clubs: prev.clubs.map((c) =>
          c.id === club.id
            ? {
                ...c,
                budget: Math.max(0, c.budget - fee),
                players: c.players.map((p) =>
                  p.id === playerId ? { ...p, contractYears: p.contractYears + 2 } : p
                ),
              }
            : c
        ),
        news: [
          createNews(
            Math.min(getTotalLeagueWeeks(prev.clubs.length), prev.currentWeek),
            prev.season,
            'transfer',
            `Sözleşme Yenilendi: ${target.name} ile +2 yıl yeni sözleşme imzalandı (${formatTRY(fee)}).`
          ),
          ...prev.news,
        ].slice(0, 15),
      };
    });
    pushToast(`${target.name} sözleşmesi +2 yıl uzatıldı (${formatTRY(fee)})!`, 'emerald');
  };

  const handleListPlayerForTransfer = (playerId: string, askingPrice: number) => {
    if (!userClub || !guardAction(`list_tr_${playerId}`, 500)) return;
    const target = userClub.players.find((p) => p.id === playerId);
    if (!target) return;
    if (target.isLoaned) {
      pushToast('Kiralık oyuncular satış listesine konulamaz.', 'amber');
      return;
    }
    if (userClub.players.length <= 16) {
      pushToast('Maç kadrosu güvenliği için en az 16 oyuncunuz bulunmalıdır; yeni satış listesi eklenemez.', 'amber');
      return;
    }
    const mv = Math.max(100_000, target.marketValue);
    const minP = Math.max(50_000, Math.round((mv * 0.7) / 25_000) * 25_000);
    const maxP = Math.max(minP + 50_000, Math.round((mv * 1.5) / 25_000) * 25_000);
    const finalPrice = Math.min(maxP, Math.max(minP, Math.round(askingPrice / 25_000) * 25_000));
    const nowTs = Date.now();

    setState((prev) => {
      const club = prev.clubs.find((c) => c.id === prev.userClubId);
      if (!club || club.players.length <= 16) return prev;
      const pTarget = club.players.find((p) => p.id === playerId);
      if (!pTarget || pTarget.isLoaned) return prev;
      if ((prev.transferListings ?? []).some((l) => l.player.id === playerId)) return prev;

      let remaining = club.players.filter((p) => p.id !== playerId);
      if (pTarget.isStarter && pTarget.slotIndex !== null) {
        const promo = remaining
          .filter((p) => !p.isStarter)
          .sort(
            (a, b) =>
              (b.group === pTarget.group ? 1 : 0) - (a.group === pTarget.group ? 1 : 0) ||
              b.rating - a.rating
          )[0];
        if (promo) {
          remaining = remaining.map((p) =>
            p.id === promo.id ? { ...p, isStarter: true, slotIndex: pTarget.slotIndex } : p
          );
        }
      }
      const nextCustom = { ...(club.customPositions ?? {}) };
      delete nextCustom[playerId];

      return {
        ...prev,
        clubs: prev.clubs.map((c) =>
          c.id === club.id ? { ...c, players: remaining, customPositions: nextCustom } : c
        ),
        transferListings: [
          {
            id: nextId('tlist'),
            player: { ...pTarget, isStarter: false, slotIndex: null },
            sellerClubId: club.id,
            sellerClubName: club.name,
            sellerClubShort: club.shortName,
            sellerPrimaryColor: club.primaryColor,
            sellerSecondaryColor: club.secondaryColor,
            askingPrice: finalPrice,
            listedAt: nowTs,
            expiresAt: nowTs + TRANSFER_LISTING_TTL_MS,
          },
          ...(prev.transferListings ?? []),
        ],
        news: [
          createNews(
            Math.min(getTotalLeagueWeeks(prev.clubs.length), prev.currentWeek),
            prev.season,
            'transfer',
            `Transfer Listesi: ${pTarget.name}, ${formatTRY(finalPrice)} bedelle 24 saatlik satış listesine konuldu.`
          ),
          ...prev.news,
        ].slice(0, 15),
      };
    });
    pushToast(`${target.name} ${formatTRY(finalPrice)} fiyatla 24 saatlik Transfer Listesine konuldu!`, 'emerald');
  };

  const handleCancelTransferListing = (listingId: string) => {
    if (!guardAction(`cancel_list_${listingId}`, 450)) return;
    setState((prev) => {
      const listing = (prev.transferListings ?? []).find((l) => l.id === listingId);
      if (!listing || listing.sellerClubId !== prev.userClubId) return prev;
      return {
        ...prev,
        clubs: prev.clubs.map((c) => {
          if (c.id !== prev.userClubId) return c;
          if (c.players.some((p) => p.id === listing.player.id)) return c;
          return {
            ...c,
            players: [...c.players, { ...listing.player, isStarter: false, slotIndex: null }],
          };
        }),
        transferListings: (prev.transferListings ?? []).filter((l) => l.id !== listingId),
      };
    });
    pushToast('Oyuncu satış listesinden çekildi ve kadroya döndü.', 'amber');
  };

  const handleBuyListedPlayer = (listingId: string) => {
    if (!guardAction(`buy_list_${listingId}`, 600)) return;
    setState((prev) => {
      const listing = (prev.transferListings ?? []).find((l) => l.id === listingId);
      const buyer = prev.clubs.find((c) => c.id === prev.userClubId);
      if (!listing || !buyer || listing.sellerClubId === buyer.id) return prev;
      if (listing.expiresAt <= Date.now()) {
        pushToast('Bu ilanın 24 saatlik süresi doldu.', 'amber');
        return expireTransferListings(prev, Date.now()).nextState;
      }
      const maxSquad = prev.vipActive ? 30 : 26;
      if (buyer.players.length >= maxSquad) {
        pushToast(
          prev.vipActive
            ? `Maksimum kadro limitine (${maxSquad}) ulaştınız.`
            : `Maksimum kadro limitine (${maxSquad}) ulaştınız. VIP üyelikle limit 30'a çıkar!`,
          'amber'
        );
        return prev;
      }
      if (buyer.budget < listing.askingPrice) {
        pushToast('Transfer listesindeki bu oyuncu için bütçeniz yetersiz.', 'rose');
        return prev;
      }

      const usedNums = new Set(buyer.players.map((p) => p.shirtNumber));
      let shirtNumber = listing.player.shirtNumber;
      if (usedNums.has(shirtNumber)) {
        for (let n = 12; n <= 99; n++) {
          if (!usedNums.has(n)) {
            shirtNumber = n;
            break;
          }
        }
      }

      const clubs = prev.clubs.map((c) => {
        if (c.id === buyer.id) {
          return {
            ...c,
            budget: Math.max(0, c.budget - listing.askingPrice),
            players: [
              ...c.players,
              {
                ...listing.player,
                shirtNumber,
                isStarter: false,
                slotIndex: null,
                marketValue: listing.askingPrice,
                purchasePrice: listing.askingPrice,
                contractYears: Math.max(2, listing.player.contractYears),
              },
            ],
          };
        }
        if (c.id === listing.sellerClubId) {
          return { ...c, budget: c.budget + listing.askingPrice };
        }
        return c;
      });

      pushToast(
        `${listing.player.name}, ${listing.sellerClubShort}'dan ${formatTRY(listing.askingPrice)} bedelle satın alındı!`,
        'emerald'
      );
      const next: GameState = {
        ...prev,
        clubs,
        transferListings: (prev.transferListings ?? []).filter((l) => l.id !== listingId),
        news: [
          createNews(
            Math.min(getTotalLeagueWeeks(prev.clubs.length), prev.currentWeek),
            prev.season,
            'transfer',
            `Transfer Listesi Alımı: ${listing.player.name} (${listing.player.position}, ${listing.player.rating}) ${formatTRY(listing.askingPrice)} karşılığında ${buyer.shortName}'a transfer oldu.`
          ),
          ...prev.news,
        ].slice(0, 15),
      };
      return { ...next, fired: checkFiredCondition(next) };
    });
  };

  const handleTerminatePlayerContract = (playerId: string) => {
    if (!userClub || !guardAction(`term_${playerId}`, 500)) return;
    const target = userClub.players.find((p) => p.id === playerId);
    if (!target) return;
    if (userClub.players.length <= 18) {
      pushToast('Kadro 18 kişinin altına düşemez; sözleşme feshi yapılamaz.', 'rose');
      return;
    }
    const severanceFee = getReleaseSeveranceFee(target);
    if (userClub.budget < severanceFee) {
      pushToast(`Fesih tazminatı (${formatTRY(severanceFee)}) için bütçeniz yetersiz.`, 'rose');
      return;
    }

    setState((prev) => {
      const club = prev.clubs.find((c) => c.id === prev.userClubId);
      if (!club || club.players.length <= 18 || club.budget < severanceFee) return prev;
      const pTarget = club.players.find((p) => p.id === playerId);
      if (!pTarget) return prev;

      let remaining = club.players.filter((p) => p.id !== playerId);
      if (pTarget.isStarter && pTarget.slotIndex !== null) {
        const promo = remaining
          .filter((p) => !p.isStarter)
          .sort(
            (a, b) =>
              (b.group === pTarget.group ? 1 : 0) - (a.group === pTarget.group ? 1 : 0) ||
              b.rating - a.rating
          )[0];
        if (promo) {
          remaining = remaining.map((p) =>
            p.id === promo.id ? { ...p, isStarter: true, slotIndex: pTarget.slotIndex } : p
          );
        }
      }
      const nextCustom = { ...(club.customPositions ?? {}) };
      delete nextCustom[playerId];

      const next: GameState = {
        ...prev,
        clubs: prev.clubs.map((c) =>
          c.id === club.id
            ? {
                ...c,
                budget: Math.max(0, c.budget - severanceFee),
                players: remaining,
                customPositions: nextCustom,
              }
            : c
        ),
        incomingOffers: prev.incomingOffers.filter((o) => o.playerId !== playerId),
        news: [
          createNews(
            Math.min(getTotalLeagueWeeks(prev.clubs.length), prev.currentWeek),
            prev.season,
            'transfer',
            `Sözleşme Feshi: ${pTarget.name} ile yollar ayrıldı (Tazminat: ${formatTRY(severanceFee)}).`
          ),
          ...prev.news,
        ].slice(0, 15),
      };
      return { ...next, fired: checkFiredCondition(next) };
    });
    pushToast(`${target.name} sözleşmesi feshedildi (-${formatTRY(severanceFee)}).`, 'amber');
  };

  const handleLoanClubPlayer = (sellerClubId: string, playerId: string) => {
    if (!guardAction(`loan_${playerId}`, 600)) return;
    setState((prev) => {
      const buyer = prev.clubs.find((c) => c.id === prev.userClubId);
      const seller = prev.clubs.find((c) => c.id === sellerClubId);
      if (!buyer || !seller || buyer.id === seller.id) return prev;
      const directTarget = seller.players.find((p) => p.id === playerId);
      const listedMatch = !directTarget
        ? (prev.transferListings ?? []).find(
            (l) => l.sellerClubId === sellerClubId && l.player.id === playerId
          )
        : undefined;
      const target = directTarget ?? listedMatch?.player;
      if (!target) return prev;
      const maxSquad = prev.vipActive ? 30 : 26;
      if (buyer.players.length >= maxSquad) {
        pushToast(`Maksimum kadro limitine (${maxSquad}) ulaştınız.`, 'amber');
        return prev;
      }
      if (seller.players.length + (listedMatch ? 1 : 0) <= 14) {
        pushToast(`${seller.shortName} kadrosunu daha fazla küçültmek istemiyor.`, 'amber');
        return prev;
      }
      const loanFee = Math.max(150_000, Math.round((target.marketValue * 0.15) / 50_000) * 50_000);
      if (buyer.budget < loanFee) {
        pushToast(`1 sezon kiralama bedeli (${formatTRY(loanFee)}) için bütçeniz yetersiz.`, 'rose');
        return prev;
      }

      const usedNums = new Set(buyer.players.map((p) => p.shirtNumber));
      let shirtNumber = target.shirtNumber;
      if (usedNums.has(shirtNumber)) {
        for (let n = 12; n <= 99; n++) {
          if (!usedNums.has(n)) {
            shirtNumber = n;
            break;
          }
        }
      }

      const clubs = prev.clubs.map((c) => {
        if (c.id === buyer.id) {
          return {
            ...c,
            budget: Math.max(0, c.budget - loanFee),
            players: [
              ...c.players,
              {
                ...target,
                shirtNumber,
                isStarter: false,
                slotIndex: null,
                isLoaned: true,
                loanFromClubId: seller.id,
                loanFromClubName: seller.shortName,
                loanExpiresSeason: prev.season,
              },
            ],
          };
        }
        if (c.id === seller.id) {
          let remaining = c.players.filter((p) => p.id !== target.id);
          if (target.isStarter && target.slotIndex !== null) {
            const promo = remaining
              .filter((p) => !p.isStarter)
              .sort(
                (a, b) =>
                  (b.group === target.group ? 1 : 0) - (a.group === target.group ? 1 : 0) ||
                  b.rating - a.rating
              )[0];
            if (promo) {
              remaining = remaining.map((p) =>
                p.id === promo.id ? { ...p, isStarter: true, slotIndex: target.slotIndex } : p
              );
            }
          }
          const nextCustom = { ...(c.customPositions ?? {}) };
          delete nextCustom[target.id];
          return {
            ...c,
            budget: c.budget + loanFee,
            players: remaining,
            customPositions: nextCustom,
          };
        }
        return c;
      });

      pushToast(`${target.name}, ${seller.shortName}'dan 1 sezonluğuna kiralandı (${formatTRY(loanFee)})!`, 'emerald');
      return {
        ...prev,
        clubs,
        transferListings: listedMatch
          ? (prev.transferListings ?? []).filter((l) => l.id !== listedMatch.id)
          : prev.transferListings,
        news: [
          createNews(
            Math.min(getTotalLeagueWeeks(prev.clubs.length), prev.currentWeek),
            prev.season,
            'transfer',
            `Kiralık Transfer: ${target.name} (${target.position}, ${target.rating}) 1 sezonluğuna ${seller.shortName}'dan kiralandı.`
          ),
          ...prev.news,
        ].slice(0, 15),
      };
    });
  };

  const handleUseHealthKit = () => {
    if (!guardAction('use_health_kit', 400) || !userClub) return;
    if ((state.healthKits ?? 0) <= 0) {
      pushToast('Elinizde Sağlık Kiti bulunmuyor. Arkadaş davet ederek veya 7 Gün Takviminden kazanabilirsiniz.', 'amber');
      return;
    }
    setState((prev) => {
      if ((prev.healthKits ?? 0) <= 0) return prev;
      return {
        ...prev,
        healthKits: Math.max(0, (prev.healthKits ?? 0) - 1),
        clubs: prev.clubs.map((c) =>
          c.id === prev.userClubId
            ? {
                ...c,
                players: c.players.map((p) => ({
                  ...p,
                  fitness: Math.min(100, p.fitness + 15),
                  health: Math.min(100, (p.health ?? 100) + 20),
                  injuryWeeks: 0,
                  injuryHours: 0,
                })),
              }
            : c
        ),
      };
    });
    pushToast('Sağlık Kiti kullanıldı! Sakatlıklar iyileşti, kondisyon +15 ve sağlık +20 yenilendi.', 'emerald');
  };

  const handleUseMoraleKit = () => {
    if (!guardAction('use_morale_kit', 400) || !userClub) return;
    if ((state.moraleKits ?? 0) <= 0) {
      pushToast('Elinizde Moral Kiti bulunmuyor. Arkadaş davet ederek veya 7 Gün Takviminden kazanabilirsiniz.', 'amber');
      return;
    }
    setState((prev) => {
      if ((prev.moraleKits ?? 0) <= 0) return prev;
      return {
        ...prev,
        moraleKits: Math.max(0, (prev.moraleKits ?? 0) - 1),
        clubs: prev.clubs.map((c) =>
          c.id === prev.userClubId
            ? {
                ...c,
                players: c.players.map((p) => ({
                  ...p,
                  morale: Math.min(100, p.morale + 18),
                })),
              }
            : c
        ),
      };
    });
    pushToast('Moral Kiti kullanıldı! Tüm kadro morali +18 yükseldi.', 'emerald');
  };

  const handleToggleWinBonus = () => {
    if (!guardAction('win_bonus', 400) || !userClub) return;
    if (state.winBonusActive) {
      pushToast('Bu maç için Galibiyet Primi zaten aktif (+%2 Güç).', 'amber');
      return;
    }
    if (userClub.budget < 150_000) {
      pushToast('Galibiyet Primi (₺150.000) için bütçeniz yetersiz.', 'rose');
      return;
    }
    setState((prev) => {
      const club = prev.clubs.find((c) => c.id === prev.userClubId);
      if (!club || prev.winBonusActive || club.budget < 150_000) return prev;
      return {
        ...prev,
        winBonusActive: true,
        clubs: prev.clubs.map((c) =>
          c.id === club.id ? { ...c, budget: Math.max(0, c.budget - 150_000) } : c
        ),
      };
    });
    pushToast('Galibiyet Primi aktif edildi (-₺150.000): Sıradaki maçta +%2 takım gücü!', 'emerald');
  };

  const handleActivateSecretCamp = (payment: 'diamonds' | 'ad') => {
    if (!guardAction('secret_camp', 450) || !userClub) return;
    if (state.secretCampActive) {
      pushToast('Gizli Antrenman Kampı sıradaki maç için zaten aktif.', 'amber');
      return;
    }
    if (payment === 'diamonds' && (state.diamonds ?? 0) < 10) {
      pushToast('Gizli Antrenman Kampı için 10 Elmas gerekiyor.', 'rose');
      return;
    }
    setState((prev) => {
      if (prev.secretCampActive) return prev;
      const cost = payment === 'diamonds' ? 10 : 0;
      if (cost > 0 && (prev.diamonds ?? 0) < cost) return prev;
      return {
        ...prev,
        diamonds: Math.max(0, (prev.diamonds ?? 0) - cost),
        secretCampActive: true,
      };
    });
    pushToast('Gizli Antrenman Kampı kuruldu! Sıradaki resmi maçta taktiksel avantaj aktif.', 'emerald');
  };

  const dailyStreakShownStorageKey = `mk_daily_streak_shown_v1_${authUser?.uid ?? 'local'}`;

  const markDailyStreakShownToday = () => {
    try {
      localStorage.setItem(dailyStreakShownStorageKey, getTodayDateKey());
    } catch {
      // ignore storage errors inside restricted contexts
    }
  };

  // Auto-open 7-day login streak modal once per day on game entry if unclaimed
  useEffect(() => {
    if (!authPassed || !state.started || !state.userClubId) return;
    if (authUser && !cloudHydrated) return;
    if (liveMatchActiveRef.current || viewer2D || state.fired || state.seasonSummary) return;
    const today = getTodayDateKey();
    if (state.lastDailyClaimDate === today) return;
    try {
      if (localStorage.getItem(dailyStreakShownStorageKey) === today) return;
      localStorage.setItem(dailyStreakShownStorageKey, today);
    } catch {
      // ignore storage errors
    }
    setDailyStreakOpen(true);
  }, [
    authPassed,
    authUser,
    cloudHydrated,
    dailyStreakShownStorageKey,
    state.started,
    state.userClubId,
    state.lastDailyClaimDate,
    state.fired,
    state.seasonSummary,
    viewer2D,
  ]);

  const handleCloseDailyStreak = () => {
    markDailyStreakShownToday();
    setDailyStreakOpen(false);
  };

  const handleClaimDailyStreak = (doubleReward = false) => {
    if (!guardAction('daily_streak', 600) || !userClub) return;
    const today = getTodayDateKey();
    markDailyStreakShownToday();
    if (state.lastDailyClaimDate === today) {
      pushToast('Bugünkü 7 günlük takvim ödülünüzü zaten aldınız.', 'amber');
      setDailyStreakOpen(false);
      return;
    }
    const nextDay = ((state.dailyLoginStreak ?? 0) % 7) + 1;
    const multiplier = doubleReward ? 2 : 1;
    setState((prev) => {
      if (prev.lastDailyClaimDate === today) return prev;
      const club = prev.clubs.find((c) => c.id === prev.userClubId);
      if (!club) return prev;

      let addedCash = 0;
      let addMorale = 0;
      let addFitness = 0;
      let addHealthKit = 0;
      let addMoraleKit = 0;
      let rewardLabel = '';

      if (nextDay === 1) {
        addedCash = 25_000 * multiplier;
        rewardLabel = `₺${addedCash.toLocaleString('tr-TR')} Prim`;
      } else if (nextDay === 2) {
        addMorale = 2 * multiplier;
        rewardLabel = `+%${addMorale} Takım Morali`;
      } else if (nextDay === 3) {
        addFitness = 3 * multiplier;
        rewardLabel = `+%${addFitness} Takım Kondisyonu`;
      } else if (nextDay === 4) {
        addedCash = 40_000 * multiplier;
        rewardLabel = `₺${addedCash.toLocaleString('tr-TR')} Prim`;
      } else if (nextDay === 5) {
        addedCash = 60_000 * multiplier;
        rewardLabel = `₺${addedCash.toLocaleString('tr-TR')} Prim`;
      } else if (nextDay === 6) {
        addHealthKit = 1 * multiplier;
        rewardLabel = `+${addHealthKit} Sağlık Kiti`;
      } else if (nextDay === 7) {
        addHealthKit = 1 * multiplier;
        addMoraleKit = 1 * multiplier;
        rewardLabel = `+${addHealthKit} Sağlık Kiti & +${addMoraleKit} Moral Kiti`;
      }

      const clubs = prev.clubs.map((c) => {
        if (c.id !== club.id) return c;
        return {
          ...c,
          budget: c.budget + addedCash,
          players: c.players.map((p) => ({
            ...p,
            morale: Math.min(100, p.morale + addMorale),
            fitness: Math.min(100, p.fitness + addFitness),
          })),
        };
      });

      const prefix = doubleReward ? `${nextDay}. Gün Ödülü (2x): ` : `${nextDay}. Gün Ödülü: `;
      pushToast(`${prefix}${rewardLabel}`, 'emerald');

      return {
        ...prev,
        dailyLoginStreak: nextDay,
        lastDailyClaimDate: today,
        healthKits: (prev.healthKits ?? 0) + addHealthKit,
        moraleKits: (prev.moraleKits ?? 0) + addMoraleKit,
        clubs,
      };
    });
    setDailyStreakOpen(false);
  };

  const handleRedeemInviteCode = async (rawCode: string) => {
    const clean = rawCode.trim().toUpperCase();
    if (!clean || !guardAction('redeem_invite', 2500)) return;
    if (state.redeemedInviteCode) {
      pushToast('Daha önce bir arkadaş davet kodu kullandınız.', 'amber');
      return;
    }
    if (clean === state.inviteCode) {
      pushToast('Kendi davet kodunuzu kullanamazsınız.', 'rose');
      return;
    }
    const res = await redeemInviteCodeDoc(clean);
    if (!res.ok) {
      pushToast(res.reason, 'rose');
      return;
    }
    setState((prev) => {
      if (prev.redeemedInviteCode || clean === prev.inviteCode) return prev;
      return {
        ...prev,
        redeemedInviteCode: clean,
        healthKits: (prev.healthKits ?? 0) + 5,
        moraleKits: (prev.moraleKits ?? 0) + 5,
        clubs: prev.clubs.map((c) =>
          c.id === prev.userClubId ? { ...c, budget: c.budget + 250_000 } : c
        ),
      };
    });
    pushToast(
      `Davet kodu onaylandı (${res.inviterName ?? clean})! +₺250.000, +5 Sağlık ve +5 Moral Kiti eklendi.`,
      'emerald'
    );
  };

  const handlePlayCupRoundCareer = () => {
    if (!userClub || activeMode !== 'career' || !guardAction('cup_career', 450)) return;
    setState((prev) => {
      const currentCup = prev.nationalCup ?? buildNationalCupBracket(prev.clubs, userClub.id, prev.season);
      if (currentCup.stage === 'finished') return prev;
      const { next, cashReward, wonTrophy, note } = advanceNationalCupRound(currentCup, prev.clubs, userClub.id);
      const headline = createPressHeadline(
        prev.currentWeek,
        prev.season,
        wonTrophy ? 'ULUSAL KUPA ŞAMPİYONU!' : `Ulusal Kupa: ${note}`,
        note,
        'KUPA'
      );
      const updatedBase: GameState = {
        ...prev,
        clubs: prev.clubs.map((c) =>
          c.id === prev.userClubId && cashReward > 0 ? { ...c, budget: c.budget + cashReward } : c
        ),
        cupTrophies: (prev.cupTrophies ?? 0) + (wonTrophy ? 1 : 0),
        nationalCup: next,
        pressHeadlines: [headline, ...(prev.pressHeadlines ?? [])].slice(0, 15),
        news: [
          createNews(Math.min(getTotalLeagueWeeks(prev.clubs.length), prev.currentWeek), prev.season, 'board', `Ulusal Kupa: ${note}`),
          ...prev.news,
        ].slice(0, 15),
      };
      const { prestigePoints, earnedBadges } = evaluatePrestigeAndBadges(updatedBase);
      pushToast(note, wonTrophy ? 'emerald' : 'amber');
      return { ...updatedBase, prestigePoints, earnedBadges };
    });
  };

  const handleRefreshMarketNow = () => {
    setState((prev) => {
      const { updated, keptCount, refreshedCount } = refreshMarketPreservingBids(
        prev.marketPlayers,
        prev.clubs,
        15
      );
      pushToast(
        `Pazar yenilendi: ${refreshedCount} yeni oyuncu, ${keptCount} aktif teklif korundu.`,
        'amber'
      );
      const refreshMsg = `Transfer pazarı yenilendi: ${refreshedCount} yeni oyuncu geldi, teklifli ${keptCount} oyuncu korundu.`;
      const baseNews = prev.news.filter(
        (n, i) => !(i === 0 && n.text.startsWith('Transfer pazarı yenilendi:'))
      );
      return {
        ...prev,
        marketPlayers: updated,
        marketResetAt: Date.now() + MARKET_REFRESH_MS,
        news:
          refreshedCount > 0
            ? [createNews(Math.min(getTotalLeagueWeeks(prev.clubs.length), prev.currentWeek), prev.season, 'transfer', refreshMsg), ...baseNews].slice(0, 15)
            : prev.news,
      };
    });
  };

  const completeTransferSigning = (prev: GameState, playerId: string, fee: number): GameState => {
    const mp = prev.marketPlayers.find((m) => m.id === playerId);
    const club = prev.clubs.find((c) => c.id === prev.userClubId);
    if (!mp || !club) return prev;
    const maxSquad = prev.vipActive ? 30 : 26;
    if (club.players.length >= maxSquad) {
      pushToast(
        prev.vipActive
          ? `Maksimum kadro limitine (${maxSquad}) ulaştınız.`
          : `Maksimum kadro limitine (${maxSquad}) ulaştınız. VIP üyelikle limit 30'a çıkar!`,
        'amber'
      );
      return prev;
    }
    const effectiveFee = mp.isFreeAgent ? 0 : Math.max(0, fee);
    if (club.budget < effectiveFee) {
      pushToast('Bu transfer için bütçeniz yetersiz.', 'rose');
      return prev;
    }

    const usedNums = new Set(club.players.map((p) => p.shirtNumber));
    let shirtNumber = 33;
    for (let n = 12; n <= 99; n++) {
      if (!usedNums.has(n)) {
        shirtNumber = n;
        break;
      }
    }

    const newPlayer = {
      id: nextId('plr'),
      name: mp.name,
      age: mp.age,
      nationality: mp.nationality,
      position: mp.position,
      group: POSITION_GROUP_MAP[mp.position],
      shirtNumber,
      rating: mp.rating,
      potential: mp.potential,
      fitness: 96,
      form: 76,
      morale: 88,
      marketValue: effectiveFee > 0 ? effectiveFee : calculateMarketValue(mp.rating, mp.age),
      purchasePrice: effectiveFee,
      wage: mp.wage,
      contractYears: 3,
      isStarter: false,
      slotIndex: null,
      goals: 0,
      assists: 0,
      yellowCards: 0,
      redCards: 0,
      injuryWeeks: 0,
      suspendedMatches: 0,
      devProgress: 20,
      isRegen: mp.isRegen,
    };

    const clubs = prev.clubs.map((c) =>
      c.id === club.id ? { ...c, budget: Math.max(0, c.budget - effectiveFee), players: [...c.players, newPlayer] } : c
    );
    const marketPlayers = prev.marketPlayers.filter((m) => m.id !== playerId);

    pushToast(
      effectiveFee === 0
        ? `${mp.name} serbest statüde ₺0 bedelle kadroya katıldı!`
        : `${mp.name} ${formatTRY(effectiveFee)} bedelle kadroya katıldı!`,
      'emerald'
    );
    const updated: GameState = {
      ...prev,
      clubs,
      marketPlayers,
      news: [
        createNews(
          Math.min(getTotalLeagueWeeks(prev.clubs.length), prev.currentWeek),
          prev.season,
          'transfer',
          effectiveFee === 0
            ? `Serbest Transfer: ${mp.name} (${mp.position}, Güç ${mp.rating}) bonservissiz olarak ${club.shortName}'a imza attı.`
            : `Transfer tamamlandı! ${mp.name} (${mp.position}, Güç ${mp.rating}) ${formatTRY(effectiveFee)} karşılığında ${club.shortName}'a imza attı.`
        ),
        ...prev.news,
      ].slice(0, 15),
    };
    return { ...updated, fired: checkFiredCondition(updated) };
  };

  const handleBuyClubPlayer = (sellerClubId: string, playerId: string, fee: number) => {
    if (!guardAction(`buy_${playerId}`, 600)) return;
    setState((prev) => {
      const buyer = prev.clubs.find((c) => c.id === prev.userClubId);
      const seller = prev.clubs.find((c) => c.id === sellerClubId);
      if (!buyer || !seller || buyer.id === seller.id) return prev;
      const target = seller.players.find((p) => p.id === playerId);
      if (!target) return prev;
      const maxSquad = prev.vipActive ? 30 : 26;
      if (buyer.players.length >= maxSquad) {
        pushToast(
          prev.vipActive
            ? `Maksimum kadro limitine (${maxSquad}) ulaştınız.`
            : `Maksimum kadro limitine (${maxSquad}) ulaştınız. VIP üyelikle limit 30'a çıkar!`,
          'amber'
        );
        return prev;
      }
      if (buyer.budget < fee || fee <= 0) {
        pushToast('Bonservis bedeli için bütçeniz yetersiz.', 'rose');
        return prev;
      }
      if (seller.players.length <= 14) {
        pushToast(`${seller.shortName} kadrosunu daha fazla küçültmek istemiyor.`, 'amber');
        return prev;
      }
      const askPrice = Math.max(250_000, Math.round((target.marketValue * 1.15) / 50_000) * 50_000);
      if (fee < askPrice * 0.9) {
        pushToast(`${seller.shortName} en az ${formatTRY(Math.round((askPrice * 0.9) / 50_000) * 50_000)} bonservis istiyor.`, 'amber');
        return prev;
      }

      const usedNums = new Set(buyer.players.map((p) => p.shirtNumber));
      let shirtNumber = target.shirtNumber;
      if (usedNums.has(shirtNumber)) {
        for (let n = 12; n <= 99; n++) {
          if (!usedNums.has(n)) {
            shirtNumber = n;
            break;
          }
        }
      }

      const clubs = prev.clubs.map((c) => {
        if (c.id === buyer.id) {
          return {
            ...c,
            budget: Math.max(0, c.budget - fee),
            players: [
              ...c.players,
              {
                ...target,
                shirtNumber,
                isStarter: false,
                slotIndex: null,
                marketValue: fee,
                purchasePrice: fee,
                contractYears: 3,
              },
            ],
          };
        }
        if (c.id === seller.id) {
          let remaining = c.players.filter((p) => p.id !== target.id);
          if (target.isStarter && target.slotIndex !== null) {
            const promo = remaining
              .filter((p) => !p.isStarter)
              .sort(
                (a, b) =>
                  (b.group === target.group ? 1 : 0) - (a.group === target.group ? 1 : 0) ||
                  b.rating - a.rating
              )[0];
            if (promo) {
              remaining = remaining.map((p) =>
                p.id === promo.id ? { ...p, isStarter: true, slotIndex: target.slotIndex } : p
              );
            }
          }
          const nextCustom = { ...(c.customPositions ?? {}) };
          delete nextCustom[target.id];
          return {
            ...c,
            budget: c.budget + fee,
            players: remaining,
            customPositions: nextCustom,
          };
        }
        return c;
      });

      pushToast(`${target.name}, ${seller.shortName}'dan ${formatTRY(fee)} bonservisle transfer edildi!`, 'emerald');
      const next: GameState = {
        ...prev,
        clubs,
        news: [
          createNews(
            Math.min(getTotalLeagueWeeks(prev.clubs.length), prev.currentWeek),
            prev.season,
            'transfer',
            `Kulüpler Arası Transfer: ${target.name} (${target.position}, ${target.rating}) ${formatTRY(fee)} bonservisle ${seller.shortName}'dan ${buyer.shortName}'a katıldı!`
          ),
          ...prev.news,
        ].slice(0, 15),
      };
      return { ...next, fired: checkFiredCondition(next) };
    });
  };

  const handleLaunchChampionsPool = async () => {
    if (!userClub) return;
    let remotePool: CLPoolEntry[] = [];
    if (authUser) {
      await registerCLPoolEntry(userClub, state.season, 'Anadolu Ligi');
      remotePool = await fetchCLPoolEntries();
    }
    const sorted = sortStandings(state.standings);
    const runnerUpEntry = sorted.find((s) => s.clubId !== userClub.id);
    const runnerUpClub = runnerUpEntry
      ? state.clubs.find((c) => c.id === runnerUpEntry.clubId)
      : undefined;
    const tournament = buildChampionsLeagueTournament(userClub, state.season, remotePool, runnerUpClub);
    setState((prev) => ({
      ...prev,
      championsLeague: tournament,
      onlineCupDay: activeMode === 'online',
      news: [
        createNews(
          Math.min(getTotalLeagueWeeks(prev.clubs.length), prev.currentWeek),
          prev.season,
          'board',
          `Şampiyonlar Ligi kurası çekildi! ${tournament.teams.length} takımlı dev turnuva başladı.`
        ),
        ...prev.news,
      ].slice(0, 15),
    }));
    pushToast('32 takımlı Şampiyonlar Ligi havuzu oluşturuldu!', 'emerald');
  };

  const handleAdvanceChampionsRound = () => {
    setState((prev) => {
      if (!prev.championsLeague || prev.championsLeague.stage === 'finished') return prev;
      const { next, cashReward, wonTrophy, note } = advanceChampionsLeagueRound(
        prev.championsLeague
      );
      const userTeamId = prev.championsLeague.userTeamId;
      const prevRound = prev.championsLeague.round;
      const userMatch = next.matches.find(
        (m) => m.round === prevRound && m.played && (m.homeTeamId === userTeamId || m.awayTeamId === userTeamId)
      );
      let nextClubs = prev.clubs.map((c) =>
        c.id === prev.userClubId && cashReward > 0 ? { ...c, budget: c.budget + cashReward } : c
      );
      const extraNews: typeof prev.news = [];
      if (userMatch) {
        const isHome = userMatch.homeTeamId === userTeamId;
        const gf = isHome ? userMatch.homeGoals : userMatch.awayGoals;
        const ga = isHome ? userMatch.awayGoals : userMatch.homeGoals;
        const outcome: 'W' | 'D' | 'L' =
          userMatch.winnerTeamId === userTeamId
            ? 'W'
            : userMatch.winnerTeamId && userMatch.winnerTeamId !== userTeamId
              ? 'L'
              : gf > ga
                ? 'W'
                : gf === ga
                  ? 'D'
                  : 'L';
        const { clubs: fatiguedClubs, injuryNames } = applyCLRoundFatigue(
          { ...prev, clubs: nextClubs },
          outcome
        );
        nextClubs = fatiguedClubs;
        if (injuryNames.length > 0) {
          extraNews.push(
            createNews(
              Math.min(getTotalLeagueWeeks(prev.clubs.length), prev.currentWeek),
              prev.season,
              'match',
              `Şampiyonlar Ligi sakatlık raporu: ${injuryNames.join(', ')}.`
            )
          );
        }
      }
      const headline = createPressHeadline(
        prev.currentWeek,
        prev.season,
        wonTrophy ? 'AVRUPA ŞAMPİYONU!' : `Şampiyonlar Ligi: ${note}`,
        note,
        'AVRUPA'
      );
      pushToast(
        wonTrophy
          ? `🏆 ŞAMPİYONLAR LİGİ ŞAMPİYONU! +${formatTRY(cashReward)}`
          : note,
        wonTrophy ? 'emerald' : cashReward > 0 ? 'emerald' : 'amber'
      );
      const updatedBase: GameState = {
        ...prev,
        clubs: nextClubs,
        clTrophies: (prev.clTrophies ?? 0) + (wonTrophy ? 1 : 0),
        championsLeague: next,
        onlineCupDay: false,
        pressHeadlines: [headline, ...(prev.pressHeadlines ?? [])].slice(0, 15),
        news: [
          createNews(
            Math.min(getTotalLeagueWeeks(prev.clubs.length), prev.currentWeek),
            prev.season,
            'board',
            `Şampiyonlar Ligi: ${note}`
          ),
          ...extraNews,
          ...prev.news,
        ].slice(0, 15),
      };
      const { prestigePoints, earnedBadges } = evaluatePrestigeAndBadges(updatedBase);
      return { ...updatedBase, prestigePoints, earnedBadges };
    });
  };

  const handleSubmitBid = (playerId: string, amount: number) => {
    if (!guardAction(`submit_bid_${playerId}`, 350)) return;
    if (!Number.isFinite(amount) || amount < 50_000) {
      pushToast('Geçerli bir teklif tutarı girin (minimum ₺50.000).', 'rose');
      return;
    }
    setState((prev) => {
      const mp = prev.marketPlayers.find((m) => m.id === playerId);
      const club = prev.clubs.find((c) => c.id === prev.userClubId);
      if (!mp || !club) return prev;
      if (club.budget < amount) {
        pushToast('Teklif tutarı mevcut bütçenizi aşıyor.', 'rose');
        return prev;
      }

      const targetPrice = mp.bid?.lastCounterAmount ?? mp.askingPrice;
      const ratio = amount / targetPrice;
      const currentRounds = (mp.bid?.rounds ?? 0) + 1;
      const currentPatience = mp.bid?.patience ?? 100;

      // Instant acceptance if offer is >= 96% of target price
      if (ratio >= 0.96) {
        return completeTransferSigning(prev, playerId, amount);
      }

      // Lowball patience drop
      const drop = ratio < 0.65 ? 42 : ratio < 0.8 ? 28 : 18;
      const nextPatience = Math.max(0, currentPatience - drop);

      if (nextPatience <= 0 || currentRounds >= 4) {
        pushToast(`${mp.originClub} sabrını kaybetti ve ${mp.name} pazarlığını kapattı!`, 'rose');
        return {
          ...prev,
          marketPlayers: prev.marketPlayers.map((m) =>
            m.id === playerId ? { ...m, bid: null } : m
          ),
        };
      }

      // Counter offer converges smoothly between askingPrice and user bid
      const counterRaw = Math.max(
        Math.round(amount * 1.08),
        Math.round(targetPrice * (0.94 - currentRounds * 0.02))
      );
      const counterAmount = Math.round(counterRaw / 50000) * 50000;

      pushToast(`Karşı teklif geldi: ${formatTRY(counterAmount)} (Teklif Korunuyor)`, 'amber');
      return {
        ...prev,
        marketPlayers: prev.marketPlayers.map((m) =>
          m.id === playerId
            ? {
                ...m,
                bid: {
                  offerAmount: amount,
                  askingPrice: m.askingPrice,
                  lastCounterAmount: counterAmount,
                  rounds: currentRounds,
                  patience: nextPatience,
                  status: 'negotiating',
                  message:
                    ratio < 0.7
                      ? `Bu teklif beklentimizin çok altında! En az ${formatTRY(counterAmount)} istiyoruz.`
                      : `Pazarlığa açığız ancak ${mp.name} için son beklentimiz ${formatTRY(counterAmount)}.`,
                  createdAt: m.bid?.createdAt ?? Date.now(),
                },
              }
            : m
        ),
      };
    });
  };

  const handleAcceptCounter = (playerId: string) => {
    if (!guardAction(`accept_counter_${playerId}`, 500)) return;
    setState((prev) => {
      const mp = prev.marketPlayers.find((m) => m.id === playerId);
      const price = mp?.bid?.lastCounterAmount ?? mp?.askingPrice;
      if (!mp || !price) return prev;
      return completeTransferSigning(prev, playerId, price);
    });
  };

  const handleCancelBid = (playerId: string) => {
    setState((prev) => ({
      ...prev,
      marketPlayers: prev.marketPlayers.map((m) =>
        m.id === playerId ? { ...m, bid: null } : m
      ),
    }));
    pushToast('Pazarlıktan çekildiniz.', 'amber');
  };

  const handleConfirmNextSeason = (decisions: ExpiringPlayerDecision[]) => {
    setState((prev) => advanceToNextSeason(prev, decisions));
    setSection('hub');
    pushToast(`Sezon ${state.season + 1} başladı!`, 'emerald');
  };

  const handleAcceptManagerOffer = () => {
    setState((prev) => {
      const offer = prev.pendingManagerOffer;
      if (!offer) return prev;
      const newClub = prev.clubs.find((c) => c.id === offer.clubId);
      if (!newClub) return prev;
      pushToast(`${newClub.name} ile anlaştınız! Lig tablosu korundu.`, 'emerald');
      return {
        ...prev,
        userClubId: newClub.id,
        boardConfidence: 72,
        boardWarning: null,
        recentResults: [],
        pendingManagerOffer: null,
        incomingOffers: [],
        news: [
          createNews(
            Math.min(getTotalLeagueWeeks(prev.clubs.length), prev.currentWeek),
            prev.season,
            'board',
            `Büyük Transfer! Başarınız sonrası ${newClub.name} teknik direktörlüğüne geçtiniz!`
          ),
          ...prev.news,
        ].slice(0, 15),
      };
    });
    setSection('hub');
  };

  const handleRejectManagerOffer = () => {
    setState((prev) => {
      const offer = prev.pendingManagerOffer;
      if (!offer) return prev;
      pushToast(`${offer.clubName} teklifini reddettiniz.`, 'amber');
      return {
        ...prev,
        pendingManagerOffer: null,
        news: [
          createNews(
            Math.min(getTotalLeagueWeeks(prev.clubs.length), prev.currentWeek),
            prev.season,
            'board',
            `${offer.clubName}'dan gelen teknik direktörlük teklifini reddedip mevcut kulübünüzde kaldınız.`
          ),
          ...prev.news,
        ].slice(0, 15),
      };
    });
  };

  const handleAcceptIncomingOffer = (offerId: string) => {
    if (!guardAction(`inc_accept_${offerId}`, 600)) return;
    setState((prev) => {
      const offer = prev.incomingOffers.find((o) => o.id === offerId);
      const userCl = prev.clubs.find((c) => c.id === prev.userClubId);
      if (!offer || !userCl || !Number.isFinite(offer.fee) || offer.fee <= 0) return prev;
      const listedMatch = (prev.transferListings ?? []).find(
        (l) => l.sellerClubId === userCl.id && l.player.id === offer.playerId
      );
      if (!listedMatch && userCl.players.length <= 16) {
        pushToast('Maç kadrosu güvenliği için kadronuz 16 oyuncunun altına düşemez.', 'amber');
        return prev;
      }
      const soldPlayer = userCl.players.find((p) => p.id === offer.playerId) ?? listedMatch?.player;
      if (!soldPlayer) {
        return { ...prev, incomingOffers: prev.incomingOffers.filter((o) => o.id !== offerId) };
      }

      const clubs = prev.clubs.map((c) => {
        if (c.id === userCl.id) {
          let remaining = c.players.filter((p) => p.id !== soldPlayer.id);
          // If a starter left, promote the best bench player to keep 11 starters with valid slotIndex
          if (!listedMatch && soldPlayer.isStarter && soldPlayer.slotIndex !== null) {
            const benchSorted = remaining
              .filter((p) => !p.isStarter)
              .sort((a, b) => {
                const sameGroupA = a.group === soldPlayer.group ? 1 : 0;
                const sameGroupB = b.group === soldPlayer.group ? 1 : 0;
                if (sameGroupA !== sameGroupB) return sameGroupB - sameGroupA;
                return b.rating - a.rating;
              });
            const promo = benchSorted[0];
            if (promo) {
              remaining = remaining.map((p) =>
                p.id === promo.id ? { ...p, isStarter: true, slotIndex: soldPlayer.slotIndex } : p
              );
            }
          }
          const nextCustom = { ...(c.customPositions ?? {}) };
          delete nextCustom[soldPlayer.id];
          return {
            ...c,
            budget: c.budget + offer.fee,
            players: remaining,
            customPositions: nextCustom,
          };
        }
        if (c.id === offer.biddingClubId) {
          const usedNums = new Set(c.players.map((p) => p.shirtNumber));
          let shirtNumber = soldPlayer.shirtNumber;
          if (usedNums.has(shirtNumber)) {
            for (let n = 12; n <= 99; n++) {
              if (!usedNums.has(n)) {
                shirtNumber = n;
                break;
              }
            }
          }
          return {
            ...c,
            budget: Math.max(0, c.budget - offer.fee),
            players: [
              ...c.players,
              {
                ...soldPlayer,
                shirtNumber,
                isStarter: false,
                slotIndex: null,
                marketValue: offer.fee,
              },
            ],
          };
        }
        return c;
      });

      pushToast(`${soldPlayer.name} ${formatTRY(offer.fee)} bedelle ${offer.biddingClubName}'a satıldı!`, 'emerald');
      return {
        ...prev,
        clubs,
        transferListings: (prev.transferListings ?? []).filter((l) => l.player.id !== offer.playerId),
        incomingOffers: prev.incomingOffers.filter((o) => o.playerId !== offer.playerId),
        news: [
          createNews(
            Math.min(getTotalLeagueWeeks(prev.clubs.length), prev.currentWeek),
            prev.season,
            'transfer',
            `Oyuncu Satışı: ${soldPlayer.name}, ${formatTRY(offer.fee)} karşılığında ${offer.biddingClubName} takımına transfer oldu.`
          ),
          ...prev.news,
        ].slice(0, 15),
      };
    });
  };

  const goToIncomingOffers = () => {
    setOpenIncomingSignal((n) => n + 1);
    setSection('transfer');
  };

  const handleNegotiateIncomingOffer = (offerId: string, requestedFee?: number) => {
    setState((prev) => {
      const offer = prev.incomingOffers.find((o) => o.id === offerId);
      if (!offer) return prev;
      if (offer.negotiatedCount >= 3) {
        pushToast(`${offer.biddingClubName} daha fazla pazarlık yapmayı reddetti ve masadan kalktı!`, 'rose');
        return {
          ...prev,
          incomingOffers: prev.incomingOffers.filter((o) => o.id !== offerId),
          news: [
            createNews(
              Math.min(getTotalLeagueWeeks(prev.clubs.length), prev.currentWeek),
              prev.season,
              'transfer',
              `${offer.biddingClubName}, ${offer.playerName} için yapılan yeni pazarlığı reddedip teklifini geri çekti.`
            ),
            ...prev.news,
          ].slice(0, 15),
        };
      }

      const buyer = prev.clubs.find((c) => c.id === offer.biddingClubId);
      const targetFee = Math.round(
        (requestedFee && requestedFee > offer.fee ? requestedFee : offer.fee * 1.15) / 50_000
      ) * 50_000;
      const raiseRatio = targetFee / Math.max(1, offer.fee);
      const fairValue = Math.max(offer.marketValue ?? offer.fee, offer.fee);
      const valueRatio = targetFee / Math.max(1, fairValue);
      const canAfford = !buyer || buyer.budget >= targetFee || offer.biddingClubId.startsWith('ext_');

      // Walk away only on very aggressive asks or insufficient rival budget
      if (!canAfford || raiseRatio > 1.65 || valueRatio > 1.75) {
        pushToast(`${offer.biddingClubName} ${formatTRY(targetFee)} talebinizi çok yüksek bulup tekliften vazgeçti.`, 'rose');
        return {
          ...prev,
          incomingOffers: prev.incomingOffers.filter((o) => o.id !== offerId),
          news: [
            createNews(
              Math.min(getTotalLeagueWeeks(prev.clubs.length), prev.currentWeek),
              prev.season,
              'transfer',
              `${offer.biddingClubName}, ${offer.playerName} için istenen ${formatTRY(targetFee)} bedeli yüksek bulup masadan kalktı.`
            ),
            ...prev.news,
          ].slice(0, 15),
        };
      }

      // Accept full counter-offer or meet partway (still NEVER auto-sold; requires explicit "Kabul Et")
      const fullAcceptProb = Math.max(0.25, 0.9 - (raiseRatio - 1.0) * 1.35 - offer.negotiatedCount * 0.12);
      const acceptedFull = Math.random() < fullAcceptProb;
      const newOfferFee = acceptedFull
        ? targetFee
        : Math.max(
            offer.fee + 50_000,
            Math.round(((offer.fee + targetFee) / 2) / 50_000) * 50_000
          );
      const note = acceptedFull
        ? `${offer.biddingClubShort} ${formatTRY(newOfferFee)} karşı teklifinizi kabul etti! Satışı tamamlamak için "Kabul Et"e basın.`
        : `${offer.biddingClubShort} talebinizin altında kalarak teklifi ${formatTRY(newOfferFee)} seviyesine çıkardı. Onayınız bekleniyor.`;

      pushToast(
        acceptedFull
          ? `${offer.biddingClubShort} ${formatTRY(newOfferFee)} karşı teklifinizi kabul etti! Onayınız bekleniyor.`
          : `${offer.biddingClubShort} ara teklif sundu: ${formatTRY(newOfferFee)}`,
        'emerald'
      );

      return {
        ...prev,
        incomingOffers: prev.incomingOffers.map((o) =>
          o.id === offerId
            ? {
                ...o,
                fee: newOfferFee,
                lastCounterFee: targetFee,
                counterNote: note,
                negotiatedCount: o.negotiatedCount + 1,
                expiresAt: Date.now() + INCOMING_OFFER_TTL_MS,
              }
            : o
        ),
        news: [
          createNews(
            Math.min(getTotalLeagueWeeks(prev.clubs.length), prev.currentWeek),
            prev.season,
            'transfer',
            `Karşı Teklif Yanıtı: ${offer.biddingClubName}, ${offer.playerName} için teklifini ${formatTRY(newOfferFee)} seviyesine güncelledi.`
          ),
          ...prev.news,
        ].slice(0, 15),
      };
    });
  };

  const handleRejectIncomingOffer = (offerId: string) => {
    setState((prev) => {
      const offer = prev.incomingOffers.find((o) => o.id === offerId);
      if (!offer) return prev;
      pushToast(`${offer.playerName} için gelen teklif reddedildi.`, 'amber');
      return {
        ...prev,
        incomingOffers: prev.incomingOffers.filter((o) => o.id !== offerId),
        news: [
          createNews(
            Math.min(getTotalLeagueWeeks(prev.clubs.length), prev.currentWeek),
            prev.season,
            'transfer',
            `${offer.biddingClubName} tarafından ${offer.playerName} için yapılan ${formatTRY(offer.fee)} teklif reddedildi.`
          ),
          ...prev.news,
        ].slice(0, 15),
      };
    });
  };

  const handleAcceptJobOffer = (clubId: string) => {
    setState((prev) => {
      const newClub = prev.clubs.find((c) => c.id === clubId);
      if (!newClub) return prev;
      // Ensure new club isn't stuck in negative budget
      const clubs = prev.clubs.map((c) =>
        c.id === clubId && c.budget < 1_000_000 ? { ...c, budget: 3_500_000 } : c
      );
      pushToast(`${newClub.name} ile anlaştınız! Kariyeriniz sürüyor.`, 'emerald');
      return {
        ...prev,
        clubs,
        userClubId: clubId,
        fired: null,
        boardConfidence: 60,
        boardWarning: null,
        recentResults: [],
        pendingManagerOffer: null,
        incomingOffers: [],
        news: [
          createNews(
            Math.min(getTotalLeagueWeeks(prev.clubs.length), prev.currentWeek),
            prev.season,
            'board',
            `Yeni görev! ${newClub.name} teknik direktörlüğüne getirildiniz.`
          ),
          ...prev.news,
        ].slice(0, 15),
      };
    });
    setSection('hub');
  };

  const handleUpdateManager = (profile: ManagerProfile) => {
    setState((prev) => ({ ...prev, manager: profile }));
    pushToast('Profil güncellendi.', 'emerald');
  };

  const handleResetCareer = () => {
    localStorage.removeItem(getStorageKeyForMode(activeMode));
    if (activeMode === 'career') localStorage.removeItem(SAVE_STORAGE_KEY);
    lastCloudSyncSigRef.current = '';
    setState(createInitialGameState(activeMode));
    setSection('hub');
    pushToast(
      activeMode === 'online' ? 'Online Lig odası sıfırlandı.' : 'Yeni kariyer başlatıldı.',
      'amber'
    );
  };

  // Opening Login Screen: skipped automatically if user already logged in & chose a club (shown only when explicitly logged out or no started career)
  if (!authPassed && (explicitLoggedOut || !state.started)) {
    return (
      <>
        <AuthScreen
          hasSavedCareer={Boolean(savedPreview)}
          savedClubName={savedPreview?.clubName}
          savedWeek={savedPreview?.week}
          savedSeason={savedPreview?.season}
          authUser={authUser}
          whatsappHref={`https://wa.me/905550000000?text=${encodeURIComponent(
            'Merhaba Menajerlik Kulübü Destek! Giriş / kayıt işlemi hakkında yardıma ihtiyacım var.'
          )}`}
          onResumeSaved={() => {
            try {
              localStorage.removeItem(LOGGED_OUT_KEY);
            } catch {
              // ignore
            }
            setExplicitLoggedOut(false);
            handleResumeSaved();
            setAuthPassed(true);
          }}
          onAuthenticated={(info) => {
            try {
              localStorage.removeItem(LOGGED_OUT_KEY);
            } catch {
              // ignore
            }
            setExplicitLoggedOut(false);

            const accKey = getAccountRegistryKey(info.authMethod, info.email, info.phone);

            // 1) Existing cloud career for this exact Google / Email account
            if (info.existingCareer && info.existingCareer.started && info.existingCareer.userClubId) {
              const targetMode: GameMode = info.existingCareer.gameMode ?? activeMode;
              const migrated = migrateGameState({ ...info.existingCareer, gameMode: targetMode });
              setStatesByMode((prev) => ({ ...prev, [targetMode]: migrated }));
              saveGameToStorage(migrated, targetMode);
              registerAccountInLocalRegistry(accKey, targetMode, migrated.userClubId!);
              if (targetMode !== activeMode) {
                setActiveMode(targetMode);
                saveActiveMode(targetMode);
              }
              setAuthPassed(true);
              setSection('hub');
              pushToast(DUPLICATE_ACCOUNT_WARNING, 'amber');
              return;
            }

            // 2) Existing local career registered to this exact Google email
            if (accKey) {
              const reg = readAccountRegistry()[accKey];
              if (reg) {
                const existingSaved = loadGameFromStorage(reg.mode);
                if (existingSaved && existingSaved.started && existingSaved.userClubId) {
                  setStatesByMode((prev) => ({ ...prev, [reg.mode]: existingSaved }));
                  setActiveMode(reg.mode);
                  saveActiveMode(reg.mode);
                  setAuthPassed(true);
                  setSection('hub');
                  pushToast(DUPLICATE_ACCOUNT_WARNING, 'amber');
                  return;
                }
              }
              const matchMode = (['online', 'career'] as GameMode[]).find((m) => {
                const s = loadGameFromStorage(m);
                if (!s || !s.started || !s.userClubId) return false;
                const sKey = getAccountRegistryKey(s.manager.authMethod, s.manager.email, s.manager.phone);
                return sKey === accKey;
              });
              if (matchMode) {
                const existingSaved = loadGameFromStorage(matchMode)!;
                setStatesByMode((prev) => ({ ...prev, [matchMode]: existingSaved }));
                setActiveMode(matchMode);
                saveActiveMode(matchMode);
                registerAccountInLocalRegistry(accKey, matchMode, existingSaved.userClubId!);
                setAuthPassed(true);
                setSection('hub');
                pushToast(DUPLICATE_ACCOUNT_WARNING, 'amber');
                return;
              }
            }

            setState((prev) => ({
              ...prev,
              manager: {
                name: info.name,
                email: info.email,
                phone: info.phone,
                authMethod: info.authMethod,
              },
            }));
            setAuthPassed(true);
          }}
        />
        <ToastStack toasts={toasts} />
      </>
    );
  }

  // Opening Club Selection Screen
  if (!state.started || !userClub) {
    return (
      <>
        <ClubSelectScreen
          clubs={state.clubs}
          hasSavedCareer={Boolean(savedPreview)}
          savedClubName={savedPreview?.clubName}
          savedWeek={savedPreview?.week}
          savedSeason={savedPreview?.season}
          roomCode={state.leagueRoomCode}
          claimedClubs={state.claimedClubs}
          onJoinRoom={handleJoinLeagueRoom}
          onSelectClub={handleSelectClub}
          onResumeSaved={handleResumeSaved}
        />
        <ToastStack toasts={toasts} />
      </>
    );
  }

  const whatsappHref = `https://wa.me/905550000000?text=${encodeURIComponent(
    `Merhaba Menajerlik Kulübü Destek! Kulüp: ${userClub.name} | Menajer: ${state.manager.name} (${authUser?.email || state.manager.email || '-'}) | Oda: #${state.leagueRoomCode || 'KARİYER'}`
  )}`;

  const isZeroScrollScreen = isImmersiveMatch || section === 'hub';
  const nextEveningMatchAt = getNextDailyMatchTimestamp(nowMs);
  const nextDayMatchAt = getNextDaytimeMatchTimestamp(nowMs);

  return (
    <div
      className={`bg-[#0B111A] text-slate-100 flex flex-col w-full max-w-full overflow-x-clip ${
        isZeroScrollScreen ? 'h-[100dvh] overflow-hidden' : 'min-h-[100dvh]'
      }`}
    >
      {/* Single-Row Responsive Top HUD Bar (hidden during active live match!) */}
      {!isImmersiveMatch && (
        <header className="sticky top-0 z-30 shrink-0 w-full bg-[#071512]/95 backdrop-blur border-b border-emerald-500/25 px-1.5 sm:px-4 h-12 sm:h-14 flex items-center justify-between gap-1 sm:gap-2.5">
          {/* Left: Back + Club Info + Compact Mode Toggle */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
            {section !== 'hub' && (
              <button
                type="button"
                onClick={() => setSection('hub')}
                title="Haritaya Dön"
                className="inline-flex items-center justify-center sm:gap-1 w-8 h-8 sm:w-auto sm:px-2.5 sm:py-1.5 rounded-lg bg-[#0D2B22] hover:bg-[#133D30] border border-amber-400/60 text-amber-200 text-xs font-bold transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Haritaya Dön</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setSection('account')}
              title="Menajer Hesabı & Davet Kodu"
              className="flex items-center gap-1.5 sm:gap-2 min-w-0 text-left hover:opacity-90 cursor-pointer rounded-lg px-0.5 py-0.5 shrink"
            >
              <ClubCrest club={userClub} size={26} className="shrink-0" />
              <div className="min-w-0 leading-tight">
                <div className="flex items-center gap-1 min-w-0">
                  <span className="hidden md:inline font-display text-sm font-extrabold tracking-tight text-amber-300 whitespace-nowrap shrink-0">
                    Menajerlik Kulübü
                  </span>
                  <span className="hidden md:inline text-emerald-500/70 font-bold text-xs shrink-0">·</span>
                  <span
                    className={`font-display text-[11px] sm:text-sm font-extrabold tracking-tight text-white truncate ${
                      section !== 'hub' ? 'max-w-[54px] sm:max-w-[140px]' : 'max-w-[74px] sm:max-w-[140px]'
                    }`}
                  >
                    {userClub.shortName}
                  </span>
                  <span className="hidden xl:inline text-xs font-mono-num text-emerald-300/90 shrink-0">
                    · {isOnlineMode ? `#${state.leagueRoomCode || 'ANADOLU1'}` : 'Kariyer'}
                  </span>
                </div>
                <div className="flex items-center gap-1 text-[10px] sm:text-xs font-mono-num text-slate-200 whitespace-nowrap">
                  <span className="text-emerald-300 font-bold">{formatTRY(userClub.budget)}</span>
                  <span className="hidden sm:inline text-slate-600">·</span>
                  <span className="hidden sm:inline-flex items-center gap-0.5 text-sky-300 font-bold">
                    <Gem className="w-3 h-3 text-sky-400" />
                    {state.diamonds ?? 0}
                  </span>
                  <span className="hidden 2xl:inline text-slate-500">·</span>
                  <span className="hidden 2xl:inline text-slate-200">
                    S{state.season} H{Math.min(totalWeeks, state.currentWeek)}/{totalWeeks}
                  </span>
                  <span className="hidden 2xl:inline text-slate-500">·</span>
                  <span className="hidden 2xl:inline text-amber-300">
                    Pazar: <LiveMarketCountdown targetMs={state.marketResetAt} />
                  </span>
                </div>
              </div>
            </button>

            {/* Compact Mode Switcher moved directly into the single top bar */}
            <div className="inline-flex bg-[#0A1D18] border border-emerald-500/30 rounded-lg p-0.5 shrink-0">
              <button
                type="button"
                onClick={() => handleSwitchMode('online')}
                className={`px-1.5 sm:px-2.5 py-1 rounded-md text-[10px] sm:text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  isOnlineMode ? 'bg-emerald-500 text-[#071310]' : 'text-slate-200 hover:text-white'
                }`}
              >
                Online<span className="hidden lg:inline"> Lig</span>
              </button>
              <button
                type="button"
                onClick={() => handleSwitchMode('career')}
                className={`px-1.5 sm:px-2.5 py-1 rounded-md text-[10px] sm:text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  !isOnlineMode ? 'bg-amber-400 text-[#071310]' : 'text-slate-200 hover:text-white'
                }`}
              >
                Kariyer<span className="hidden lg:inline"> Modu</span>
              </button>
            </div>
          </div>

          {/* Right: Chat Room Toggle + Unified Notification Bell + 7G + Shop + Desktop Actions */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {/* Collapsible Chat Room (Global Chat - silent + 1-on-1 Direct Messages) */}
            <div ref={chatMenuRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen(false);
                  setChatOpen((prev) => !prev);
                }}
                aria-label="Sohbet Odası"
                title="Sohbet Odası (Global & Özel Mesaj)"
                className={`inline-flex items-center justify-center lg:gap-1.5 w-8 h-8 lg:w-auto lg:h-8 lg:px-2.5 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  chatOpen
                    ? 'bg-emerald-500 border-emerald-300 text-[#071310]'
                    : 'bg-[#122620] border-emerald-500/35 text-emerald-200 hover:border-emerald-400 hover:bg-[#17332A]'
                }`}
              >
                <MessageSquare className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
                <span className="hidden lg:inline">Sohbet Odası</span>
              </button>

              <ChatRoomPanel
                open={chatOpen}
                currentUid={authUser?.uid ?? null}
                managerName={state.manager.name}
                clubShort={userClub.shortName}
                activeTab={chatTab}
                dmTarget={dmTarget}
                onChangeTab={setChatTab}
                onSelectDmTarget={setDmTarget}
                onClose={() => setChatOpen(false)}
              />
            </div>

            {/* Unified Notification Bell Dropdown */}
            <div ref={notifMenuRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => {
                  setChatOpen(false);
                  setNotifOpen((prev) => !prev);
                }}
                aria-label="Bildirim Merkezi"
                title={
                  unreadNotifCount > 0
                    ? `${unreadNotifCount} okunmamış bildirim`
                    : 'Kulüp Bildirimleri'
                }
                className={`relative inline-flex items-center justify-center w-8 h-8 lg:w-auto lg:h-8 lg:px-2 rounded-lg border text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                  unreadNotifCount > 0
                    ? 'bg-rose-600 hover:bg-rose-500 border-rose-300 text-white shadow-[0_0_12px_rgba(244,63,94,0.55)]'
                    : notifPerm === 'granted'
                      ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-300 hover:bg-emerald-500/25'
                      : 'bg-[#122620] border-emerald-500/30 text-slate-200 hover:border-amber-400/60'
                }`}
              >
                {unreadNotifCount > 0 ? (
                  <BellRing className="w-4 h-4 text-white animate-pulse" />
                ) : notifPerm === 'granted' ? (
                  <BellRing className="w-4 h-4 text-emerald-400" />
                ) : (
                  <Bell className="w-4 h-4 text-amber-400" />
                )}
                {unreadNotifCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 border border-white text-white text-[10px] font-extrabold font-mono-num flex items-center justify-center shadow">
                    {unreadNotifCount > 99 ? '99+' : unreadNotifCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="fixed sm:absolute right-2 sm:right-0 top-[3.25rem] sm:top-[calc(100%+0.5rem)] w-[min(calc(100vw-1rem),390px)] max-h-[min(74dvh,520px)] flex flex-col bg-[#0D171E] border border-emerald-500/40 rounded-2xl shadow-[0_24px_60px_rgba(0,0,0,0.85)] overflow-hidden z-50">
                  <div className="px-3.5 py-2.5 bg-[#091217] border-b border-emerald-500/25 flex items-center justify-between gap-2 shrink-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <Bell className={`w-4 h-4 shrink-0 ${unreadNotifCount > 0 ? 'text-rose-400' : 'text-emerald-400'}`} />
                      <span className="font-display text-sm font-bold text-white truncate">
                        Bildirimler
                      </span>
                      {unreadNotifCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-rose-500/20 border border-rose-400/50 text-rose-200 text-[10px] font-extrabold font-mono-num">
                          {unreadNotifCount} yeni
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {unreadNotifCount > 0 && (
                        <button
                          type="button"
                          onClick={() => markNotifsRead(clubNotifications.map((n) => n.id))}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#14252F] hover:bg-[#1C3340] border border-emerald-500/30 text-emerald-200 text-[10px] font-bold cursor-pointer whitespace-nowrap"
                        >
                          <CheckCheck className="w-3 h-3" />
                          <span>Tümünü Oku</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        aria-label="Bildirimleri kapat"
                        className="p-1 rounded-lg hover:bg-white/10 text-slate-300 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Push reminder toggle */}
                  <div className="px-3.5 py-2 bg-[#0B1519] border-b border-slate-700/60 flex items-center justify-between gap-2 shrink-0">
                    <span className="text-[11px] text-slate-300 truncate">
                      {notifPerm === 'granted'
                        ? 'Maçtan 5 dk önce telefon bildirimi açık'
                        : '13:55 & 20:55 maç bildirimi kapalı'}
                    </span>
                    <button
                      type="button"
                      onClick={handleRequestNotifications}
                      className={`px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer shrink-0 border ${
                        notifPerm === 'granted'
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                          : 'bg-amber-500/20 border-amber-400/50 text-amber-200 hover:bg-amber-500/30'
                      }`}
                    >
                      {notifPerm === 'granted' ? 'Açık' : 'Bildirim Aç'}
                    </button>
                  </div>

                  {/* Scrollable Notification List */}
                  <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-800/80">
                    {clubNotifications.length === 0 ? (
                      <div className="px-4 py-10 text-center space-y-1.5">
                        <Bell className="w-7 h-7 text-slate-600 mx-auto" />
                        <div className="text-xs font-bold text-slate-300">
                          Yeni bildirim bulunmuyor
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Transfer teklifleri, sakatlık uyarıları ve maç haberleri burada toplanır.
                        </div>
                      </div>
                    ) : (
                      clubNotifications.map((item) => {
                        const isRead = readNotifMap[item.id] !== undefined;
                        const iconBg =
                          item.kind === 'live'
                            ? 'bg-rose-600 text-white'
                            : item.kind === 'offer'
                              ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                              : item.kind === 'prematch'
                                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                : item.kind === 'injury'
                                  ? 'bg-orange-500/20 text-orange-300 border border-orange-500/40'
                                  : item.kind === 'job'
                                    ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                                    : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30';
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              markNotifsRead([item.id]);
                              setNotifOpen(false);
                              if (item.kind === 'live') {
                                handleWatchLiveBroadcast(item.liveKind);
                              } else if (item.kind === 'prematch') {
                                if (activeMode !== 'online') handleSwitchMode('online');
                                setSection('squad');
                              } else if (item.kind === 'offer') {
                                goToIncomingOffers();
                              } else if (item.newsCategory === 'match') {
                                if (!openFinishedMatchSummary()) {
                                  setSection('league');
                                }
                              } else if (item.targetSection) {
                                setSection(item.targetSection);
                              }
                            }}
                            className={`w-full text-left px-3.5 py-2.5 flex items-start gap-2.5 transition-colors cursor-pointer ${
                              isRead
                                ? 'bg-transparent hover:bg-white/5 opacity-50'
                                : 'bg-rose-950/25 hover:bg-rose-950/40'
                            }`}
                          >
                            <span
                              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${iconBg}`}
                            >
                              {item.kind === 'live' ? (
                                <Radio className="w-4 h-4 animate-pulse" />
                              ) : item.kind === 'offer' ? (
                                <ArrowLeftRight className="w-4 h-4" />
                              ) : item.kind === 'injury' ? (
                                <HeartPulse className="w-4 h-4" />
                              ) : item.kind === 'prematch' ? (
                                <Play className="w-4 h-4 fill-current" />
                              ) : item.kind === 'job' ? (
                                <Trophy className="w-4 h-4" />
                              ) : (
                                <Bell className="w-3.5 h-3.5" />
                              )}
                            </span>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-white truncate">
                                  {item.title}
                                </span>
                                {!isRead && (
                                  <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                                )}
                              </div>
                              <p className="text-[11px] text-slate-300 leading-snug mt-0.5">
                                {item.subtitle}
                              </p>
                              <div className="flex items-center justify-between gap-2 mt-1">
                                <span className="text-[10px] font-bold text-emerald-300">
                                  {item.actionLabel} →
                                </span>
                                {item.countdownMs && item.countdownKind === 'match' && (
                                  <span className="text-[10px] font-mono-num text-amber-300 font-bold">
                                    <LiveMatchCountdown targetMs={item.countdownMs} zeroLabel="00:00" />
                                  </span>
                                )}
                                {item.countdownMs && item.countdownKind === 'offer' && (
                                  <span className="text-[10px] font-mono-num text-rose-300 font-bold">
                                    <LiveOfferCountdown targetMs={item.countdownMs} />
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="hidden lg:inline-flex">
              <PWAInstallButton />
            </div>

            <button
              type="button"
              onClick={() => setDailyStreakOpen(true)}
              title="7 Günlük Giriş Takvimi"
              className={`${
                section === 'hub' ? 'inline-flex' : 'hidden sm:inline-flex'
              } items-center gap-1 px-1.5 sm:px-2 lg:px-2.5 h-8 rounded-lg bg-[#122620] hover:border-amber-400/70 border border-amber-400/45 text-amber-200 text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0`}
            >
              <CalendarDays className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden xl:inline">7 Gün Takvimi</span>
              <span className="font-mono-num text-amber-300 text-[10px] sm:text-[11px]">
                {state.dailyLoginStreak ?? 0}/7
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSection('account')}
              title="Hesap & Arkadaş Daveti"
              className={`hidden sm:inline-flex items-center justify-center w-8 h-8 rounded-lg border text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                section === 'account'
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                  : 'bg-[#122620] border-emerald-500/25 text-slate-200 hover:border-amber-400/60'
              }`}
            >
              <UserCircle2 className="w-3.5 h-3.5 text-emerald-300" />
            </button>

            <button
              type="button"
              onClick={() => setShopOpen(true)}
              title="Mağaza"
              className={`inline-flex items-center justify-center sm:gap-1.5 w-8 h-8 sm:w-auto sm:px-2.5 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                state.vipActive
                  ? 'bg-amber-500/20 border-amber-400/60 text-amber-200 hover:bg-amber-500/30'
                  : 'bg-[#122620] border-emerald-500/35 text-slate-100 hover:border-amber-400/60'
              }`}
            >
              {state.vipActive ? (
                <Crown className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <Store className="w-3.5 h-3.5 text-amber-400" />
              )}
              <span className="hidden sm:inline">Mağaza</span>
              <span className="hidden lg:inline-flex items-center gap-0.5 font-mono-num text-[11px] text-sky-300 pl-1 border-l border-emerald-500/30">
                <Gem className="w-3 h-3 text-sky-400" />
                {state.diamonds ?? 0}
              </span>
            </button>

            {section !== 'hub' && activeMode === 'career' && (
              state.currentWeek > totalWeeks ? (
                <button
                  type="button"
                  onClick={() =>
                    setState((prev) => ({
                      ...prev,
                      seasonSummary: prev.seasonSummary ?? buildSeasonEndSummary(prev),
                    }))
                  }
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0B111A] font-semibold text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Trophy className="w-3.5 h-3.5" />
                  <span>Sezon Sonu</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setSection('match')}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0B111A] font-semibold text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Maça Çık</span>
                </button>
              )
            )}
          </div>
        </header>
      )}

      <div className={`flex-1 min-h-0 flex flex-col relative ${isZeroScrollScreen ? 'overflow-hidden' : ''}`}>
        {/* Main Content Viewport (Full-Width Isometric Map / Full-Height Sub-Page Architecture) */}
        <main
          className={
            isImmersiveMatch
              ? 'flex-1 min-w-0 w-full h-full max-w-none p-2 sm:p-2.5 overflow-hidden flex flex-col'
              : section === 'hub'
                ? 'flex-1 min-w-0 w-full h-full overflow-hidden flex flex-col'
                : `flex-1 min-w-0 max-w-[1360px] mx-auto w-full px-2.5 sm:px-5 lg:px-6 overflow-x-clip flex flex-col ${
                    section === 'match' && (friendlyOpponent || (activeMode === 'career' && currentUserFixture && liveMatchActive))
                      ? 'py-1.5 sm:py-2.5 pb-2 min-h-[calc(100dvh-3rem)] sm:min-h-[calc(100dvh-3.5rem)] lg:h-[calc(100dvh-3.5rem)] lg:overflow-hidden'
                      : 'py-2.5 sm:py-4 lg:py-5 pb-6 min-h-[calc(100dvh-3rem)] sm:min-h-[calc(100dvh-3.5rem)]'
                  }`
          }
        >
          {onlineLiveBroadcast ? (
            <LiveMatchCanvas
              fixture={onlineLiveBroadcast.fixture}
              homeClub={onlineLiveBroadcast.homeClub}
              awayClub={onlineLiveBroadcast.awayClub}
              userClubId={statesByMode.online.userClubId ?? userClub.id}
              soundMuted={state.soundMuted}
              onlineBonusActive
              autoStart
              isOnlineOfficial
              syncKickoffAtMs={onlineLiveBroadcast.kickoffAtMs}
              liveMatchKey={onlineLiveBroadcast.liveMatchKey}
              onToggleMute={() => setState((prev) => ({ ...prev, soundMuted: !prev.soundMuted }))}
              onMatchComplete={handleOnlineBroadcastComplete}
              onLiveSub={handleLiveSub}
              onUpdatePlayerPosition={handleUpdatePlayerPosition}
              onSelectTacticPreset={(clubId, presetId) => handleSelectTacticPreset(clubId, presetId, false)}
              onExitMatch={() => setOnlineLiveBroadcast(null)}
            />
          ) : (
          <>
          {section === 'hub' && (
            <ClubHubView
              state={state}
              userClub={userClub}
              incomingCount={state.incomingOffers.length}
              liveMatchBanner={activeLiveBannerInfo}
              nextEveningMatchAt={nextEveningMatchAt}
              nextDayMatchAt={nextDayMatchAt}
              daytimeCompToday={daytimeCompToday}
              isLiveWindowOpenGlobal={isLiveWindowOpenGlobal}
              isCupLiveWindow={isCupLiveWindow}
              onWatchLive={() => handleWatchLiveBroadcast()}
              onWatchLiveKind={(kind) => handleWatchLiveBroadcast(kind)}
              onOpenShop={() => setShopOpen(true)}
              onNavigate={setSection}
            />
          )}
          {section === 'dashboard' && (
            <div className="space-y-4">
              {isOnlineMode && (
                <OnlineLeagueBanner
                  roomCode={state.leagueRoomCode}
                  targetMatchAt={onlineNextMatchAt}
                  remainingMs={onlineCountdownMs}
                  isCupDay={onlineIsCupDay}
                  playedToday={onlinePlayedToday}
                  onlineBonusActive={onlineBonusActive}
                  liveWindowOpen={isLiveWindowOpenGlobal}
                  lastReplay={onlineState.lastOnlineReplay}
                  onStartLive2D={handleStartLive2DMatch}
                  onWatchHighlights={handleWatchHighlights}
                  onGoToChampions={() => setSection('champions')}
                />
              )}
              <DashboardView
                clubs={state.clubs}
                userClub={userClub}
                fixtures={state.fixtures}
                standings={state.standings}
                currentWeek={state.currentWeek}
                season={state.season}
                trophies={state.trophies}
                news={state.news}
                boardConfidence={state.boardConfidence}
                boardWarning={state.boardWarning}
                recentResults={state.recentResults}
                pendingManagerOffer={state.pendingManagerOffer}
                incomingOffers={state.incomingOffers}
                vipActive={Boolean(state.vipActive)}
                isCareerMode={activeMode === 'career'}
                diamonds={state.diamonds ?? 0}
                winBonusActive={Boolean(state.winBonusActive)}
                secretCampActive={Boolean(state.secretCampActive)}
                onNavigate={setSection}
                onOpenShop={() => setShopOpen(true)}
                onOpenSeasonEnd={() =>
                  setState((prev) => ({
                    ...prev,
                    seasonSummary: prev.seasonSummary ?? buildSeasonEndSummary(prev),
                  }))
                }
                onAcceptManagerOffer={handleAcceptManagerOffer}
                onRejectManagerOffer={handleRejectManagerOffer}
                onAcceptIncomingOffer={handleAcceptIncomingOffer}
                onNegotiateIncomingOffer={handleNegotiateIncomingOffer}
                onRejectIncomingOffer={handleRejectIncomingOffer}
                onOpenIncomingOffers={goToIncomingOffers}
                onToggleWinBonus={handleToggleWinBonus}
                onActivateSecretCamp={handleActivateSecretCamp}
              />
            </div>
          )}

          {section === 'squad' && (
            <SquadView
              club={userClub}
              diamonds={state.diamonds ?? 0}
              vipActive={Boolean(state.vipActive)}
              adCooldownUntil={state.adCooldownUntil ?? 0}
              lastNaturalRegenAt={state.lastNaturalRegenAt}
              onSelectTacticPreset={(presetId) => handleSelectTacticPreset(userClub.id, presetId, true)}
              onUpdatePlayerPosition={(playerId, x, y) => {
                handleUpdatePlayerPosition(userClub.id, playerId, x, y);
                pushToast('Oyuncu pozisyonu kaydedildi.', 'emerald');
              }}
              onResetCustomPositions={handleResetCustomPositions}
              onSwapPlayers={handleSwapPlayers}
              onAutoFixLineup={handleAutoFixLineup}
              onHealPlayer={handleHealSinglePlayer}
              onTrainPlayer={(pid) => handleTrainPlayer(pid, 'free')}
              onRenewContract={handleRenewContract}
              onListForTransfer={handleListPlayerForTransfer}
              onTerminateContract={handleTerminatePlayerContract}
              onOpenTransfer={() => setSection('transfer')}
              onClaimAdRecovery={() => handleClaimAdReward('fitness')}
              onSpendFullEnergy={handleSpendFullEnergy}
              onSpendHealAllInjuries={handleSpendHealInjuries}
            />
          )}

          {section === 'stadium' && (
            <StadiumView
              club={userClub}
              vipActive={Boolean(state.vipActive)}
              diamonds={state.diamonds ?? 0}
              currentWeek={state.currentWeek}
              lastStandardScoutWeek={state.lastStandardScoutWeek}
              lastVipScoutWeek={state.lastVipScoutWeek}
              onExpandStadium={handleExpandStadium}
              onUpgradeFacility={handleUpgradeFacility}
              onChangeTicketPrice={handleChangeTicketPrice}
              onRenameClub={handleRenameClub}
              onSelectOrUnlockCrest={handleSelectOrUnlockCrest}
              onSelectOrUnlockKit={handleSelectOrUnlockKit}
              onRunScout={handleRunScout}
              onOpenShop={() => setShopOpen(true)}
            />
          )}

          {section === 'match' && (
            friendlyOpponent && friendlyFixture ? (
              <div className="flex flex-col flex-1 h-[calc(100dvh-4.25rem)] min-h-[calc(100dvh-4.25rem)] sm:h-[calc(100dvh-5rem)] sm:min-h-[calc(100dvh-5rem)]">
                <LiveMatchCanvas
                  fixture={friendlyFixture}
                  homeClub={userClub}
                  awayClub={friendlyOpponent}
                  userClubId={userClub.id}
                  soundMuted={state.soundMuted}
                  isFriendly
                  autoStart={liveMatchActive}
                  onToggleMute={() => setState((prev) => ({ ...prev, soundMuted: !prev.soundMuted }))}
                  onMatchComplete={handleFriendlyComplete}
                  onSelectTacticPreset={(clubId, presetId) => handleSelectTacticPreset(clubId, presetId, false)}
                  onActiveChange={setLiveMatchActive}
                  onExitMatch={() => {
                    setLiveMatchActive(false);
                    setFriendlyOpponent(null);
                  }}
                />
              </div>
            ) : (
              <div className="space-y-4">
                {isOnlineMode && (
                  <OnlineLeagueBanner
                    roomCode={state.leagueRoomCode}
                    targetMatchAt={onlineNextMatchAt}
                    remainingMs={onlineCountdownMs}
                    isCupDay={onlineIsCupDay}
                    playedToday={onlinePlayedToday}
                    onlineBonusActive={onlineBonusActive}
                    liveWindowOpen={isLiveWindowOpenGlobal}
                    lastReplay={onlineState.lastOnlineReplay}
                    onStartLive2D={handleStartLive2DMatch}
                    onWatchHighlights={handleWatchHighlights}
                    onGoToChampions={() => setSection('champions')}
                  />
                )}

                {currentUserFixture ? (
                  isOnlineMode ? (
                    <div className="bg-[#121A26] border border-emerald-500/35 rounded-xl p-6 text-center space-y-2.5">
                      <Trophy className="w-8 h-8 text-amber-400 mx-auto" />
                      <h3 className="font-display text-xl font-bold text-white">
                        {isLiveWindowOpenGlobal
                          ? '21:00 Online Lig Maçı Canlı Yayında!'
                          : onlinePlayedToday
                            ? 'Bugünkü Resmi Lig Maçı Tamamlandı'
                            : 'Online Mod: Maçlar Saat 21:00 & 14:00’te Otomatik Oynanır'}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-300 max-w-xl mx-auto">
                        Adil çok oyunculu rekabet için Online Lig, Şampiyonlar Ligi ve Ulusal Kupa maçları manuel başlatılamaz. Saat geldiğinde canlı izleyebilir veya Lig &amp; Fikstür menüsünden risksiz Hazırlık Maçı yapabilirsiniz.
                      </p>
                      <div className="flex flex-wrap justify-center gap-2 pt-2">
                        {isLiveWindowOpenGlobal && (
                          <button
                            onClick={handleStartLive2DMatch}
                            className="px-4 py-2 rounded-lg bg-rose-500 hover:bg-rose-400 text-white font-bold text-xs sm:text-sm cursor-pointer animate-pulse"
                          >
                            CANLI 2D İZLE
                          </button>
                        )}
                        {onlineState.lastOnlineReplay && (
                          <button
                            onClick={handleWatchHighlights}
                            className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0B111A] font-bold text-xs sm:text-sm cursor-pointer"
                          >
                            Son Maç Özetini İzle
                          </button>
                        )}
                        <button
                          onClick={() => handleSwitchMode('career')}
                          className="px-4 py-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-300 font-semibold text-xs sm:text-sm cursor-pointer"
                        >
                          Kariyer Modu&apos;na Geç (Beklemeden Oyna)
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col flex-1 h-[calc(100dvh-4.25rem)] min-h-[calc(100dvh-4.25rem)] sm:h-[calc(100dvh-5rem)] sm:min-h-[calc(100dvh-5rem)]">
                      <LiveMatchCanvas
                        fixture={currentUserFixture}
                        homeClub={state.clubs.find((c) => c.id === currentUserFixture.homeClubId)!}
                        awayClub={state.clubs.find((c) => c.id === currentUserFixture.awayClubId)!}
                        userClubId={userClub.id}
                        soundMuted={state.soundMuted}
                        onlineBonusActive={onlineBonusActive || Boolean(state.winBonusActive) || Boolean(state.secretCampActive)}
                        onToggleMute={() => setState((prev) => ({ ...prev, soundMuted: !prev.soundMuted }))}
                        onMatchComplete={handleLiveMatchComplete}
                        onLiveSub={handleLiveSub}
                        onUpdatePlayerPosition={handleUpdatePlayerPosition}
                        onSelectTacticPreset={(clubId, presetId) => handleSelectTacticPreset(clubId, presetId, false)}
                        onActiveChange={setLiveMatchActive}
                        onExitMatch={() => {
                          setLiveMatchActive(false);
                          setSection('hub');
                        }}
                      />
                    </div>
                  )
                ) : (
                  <div className="bg-[#121A26] border border-[#243247] rounded-xl p-8 text-center">
                    <Trophy className="w-10 h-10 text-amber-400 mx-auto mb-3" />
                    <h2 className="font-display text-2xl font-bold text-white mb-2">
                      Sezon {state.season} Maçları Tamamlandı
                    </h2>
                    <p className="text-sm text-slate-400 mb-5">
                      Tüm {totalWeeks} haftalık Anadolu Ligi fikstürü oynandı. Yeni sezona geçmek için sezon sonu raporunu açabilirsiniz.
                    </p>
                    <button
                      onClick={() =>
                        setState((prev) => ({
                          ...prev,
                          seasonSummary: prev.seasonSummary ?? buildSeasonEndSummary(prev),
                        }))
                      }
                      className="px-6 py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0B111A] font-semibold text-sm cursor-pointer"
                    >
                      Sezon Sonu Raporunu Aç
                    </button>
                  </div>
                )}
              </div>
            )
          )}

          {(section === 'league' || section === 'champions' || section === 'cup') && (
            <div className="space-y-4">
              {/* Unified 3-Tournament Tabs: Lig Tablosu & Sohbet / Şampiyonlar Ligi / Ulusal Kupa */}
              <div className="bg-[#081914] border border-emerald-500/30 rounded-2xl p-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 shadow-lg">
                <div className="flex items-center gap-2 px-2 py-0.5 shrink-0">
                  <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="font-display text-sm font-extrabold text-white whitespace-nowrap">
                    Lig &amp; Kupalar
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => setSection('league')}
                    className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap min-h-[40px] ${
                      section === 'league'
                        ? 'bg-emerald-500 text-[#071310] shadow-md'
                        : 'bg-[#0E241E] text-slate-200 hover:text-white hover:bg-[#13332A] border border-emerald-500/25'
                    }`}
                  >
                    <Trophy className="w-3.5 h-3.5 shrink-0" />
                    <span>Lig Tablosu &amp; Sohbet</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSection('champions')}
                    className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap min-h-[40px] ${
                      section === 'champions'
                        ? 'bg-sky-400 text-[#071310] shadow-md'
                        : 'bg-[#0E241E] text-slate-200 hover:text-white hover:bg-[#13332A] border border-emerald-500/25'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>Şampiyonlar Ligi</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSection('cup')}
                    className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap min-h-[40px] ${
                      section === 'cup'
                        ? 'bg-amber-400 text-[#071310] shadow-md'
                        : 'bg-[#0E241E] text-slate-200 hover:text-white hover:bg-[#13332A] border border-emerald-500/25'
                    }`}
                  >
                    <Medal className="w-3.5 h-3.5 shrink-0" />
                    <span>Ulusal Kupa</span>
                  </button>
                </div>
              </div>

              {section === 'league' && (
                <LeagueView
                  clubs={state.clubs}
                  standings={state.standings}
                  fixtures={state.fixtures}
                  currentWeek={state.currentWeek}
                  userClubId={userClub.id}
                  userClubName={userClub.shortName}
                  managerName={state.manager.name}
                  userId={authUser?.uid ?? 'local_user'}
                  roomCode={state.leagueRoomCode || 'ANADOLU1'}
                  isCareerMode={activeMode === 'career'}
                  onPlayMatch={() => setSection('match')}
                  onOpenDirectMessage={handleOpenDirectMessage}
                  preMatchFriendlyPanel={
                    <FriendlyMatchPanel
                      userClub={userClub}
                      leagueClubs={state.clubs}
                      diamonds={state.diamonds ?? 0}
                      vipActive={Boolean(state.vipActive)}
                      lastReport={friendlyReport}
                      onSpendDiamondsForFriendly={() => {
                        const current = state.diamonds ?? 0;
                        if (current < 5) {
                          pushToast('Yetersiz Elmas! Hazırlık maçı için 5 Elmas veya reklam izleme gerekir.', 'rose');
                          return false;
                        }
                        setState((prev) => ({
                          ...prev,
                          diamonds: Math.max(0, (prev.diamonds ?? 0) - 5),
                        }));
                        pushToast('5 Elmas harcandı. Hazırlık maçı başlıyor!', 'emerald');
                        return true;
                      }}
                      onReportGenerated={(report) => {
                        setFriendlyReport(report);
                        pushToast(
                          `Hazırlık maçı bitti: ${report.homeName} ${report.homeGoals}-${report.awayGoals} ${report.awayName} (sıfır etki).`,
                          'emerald'
                        );
                      }}
                      onStartLiveFriendly={(opponent) => {
                        setFriendlyOpponent(opponent);
                        setLiveMatchActive(true);
                        setSection('match');
                      }}
                    />
                  }
                />
              )}

              {section === 'champions' && (
                <ChampionsLeagueView
                  cl={state.championsLeague}
                  userClub={userClub}
                  standings={state.standings}
                  clTrophies={state.clTrophies ?? 0}
                  season={state.season}
                  isCareerMode={activeMode === 'career'}
                  onAdvanceRound={handleAdvanceChampionsRound}
                  onLaunchPool={handleLaunchChampionsPool}
                />
              )}

              {section === 'cup' && (
                <NationalCupView
                  cup={state.nationalCup ?? null}
                  userClubId={userClub.id}
                  clubs={state.clubs}
                  seasonNumber={state.season}
                  cupTrophies={state.cupTrophies ?? 0}
                  isCareerMode={activeMode === 'career'}
                  isCupLiveWindow={isCupLiveWindow}
                  latestReplay={onlineState.lastOnlineReplay?.competition === 'cup' ? onlineState.lastOnlineReplay : null}
                  onPlayCupRoundCareer={handlePlayCupRoundCareer}
                  onWatchLiveOrHighlights={handleWatchCustomReplay}
                />
              )}
            </div>
          )}

          {section === 'transfer' && (
            <TransferMarketView
              marketPlayers={state.marketPlayers}
              transferListings={state.transferListings ?? []}
              clubs={state.clubs}
              userClubId={userClub.id}
              incomingOffers={state.incomingOffers}
              budget={userClub.budget}
              squadSize={userClub.players.length}
              remainingMs={remainingMarketMs}
              marketResetAt={state.marketResetAt}
              nowMs={nowMs}
              openIncomingSignal={openIncomingSignal}
              onRefreshNow={handleRefreshMarketNow}
              onSubmitBid={handleSubmitBid}
              onAcceptCounter={handleAcceptCounter}
              onCancelBid={handleCancelBid}
              onBuyClubPlayer={handleBuyClubPlayer}
              onLoanClubPlayer={handleLoanClubPlayer}
              onBuyListedPlayer={handleBuyListedPlayer}
              onCancelTransferListing={handleCancelTransferListing}
              onAcceptIncomingOffer={handleAcceptIncomingOffer}
              onNegotiateIncomingOffer={handleNegotiateIncomingOffer}
              onRejectIncomingOffer={handleRejectIncomingOffer}
            />
          )}

          {section === 'training' && (
            <TrainingView
              club={userClub}
              currentWeek={state.currentWeek}
              trainingDoneWeek={state.trainingDoneWeek}
              lastTrainingFocus={state.lastTrainingFocus}
              teamTrainingFreeDate={state.teamTrainingFreeDate ?? undefined}
              indivTrainingFreeDate={state.indivTrainingFreeDate ?? undefined}
              diamonds={state.diamonds ?? 0}
              vipActive={Boolean(state.vipActive)}
              adCooldownUntil={state.adCooldownUntil ?? 0}
              lastNaturalRegenAt={state.lastNaturalRegenAt}
              healthKits={state.healthKits ?? 0}
              moraleKits={state.moraleKits ?? 0}
              onRunTraining={handleRunTraining}
              onTrainPlayer={handleTrainPlayer}
              onHealPlayer={handleHealSinglePlayer}
              onRenewContract={handleRenewContract}
              onListForTransfer={handleListPlayerForTransfer}
              onTerminateContract={handleTerminatePlayerContract}
              onOpenTransfer={() => setSection('transfer')}
              onClaimAdRecovery={() => handleClaimAdReward('fitness')}
              onSpendFullEnergy={handleSpendFullEnergy}
              onSpendHealAllInjuries={handleSpendHealInjuries}
              onUseHealthKit={handleUseHealthKit}
              onUseMoraleKit={handleUseMoraleKit}
            />
          )}

          {section === 'season' && (
            <SeasonView
              clubs={state.clubs}
              userClub={userClub}
              standings={state.standings}
              season={state.season}
              currentWeek={state.currentWeek}
              trophies={state.trophies}
              pressHeadlines={state.pressHeadlines ?? []}
              onOpenLeaderboard={() => setSection('leaderboard')}
              onOpenSeasonEnd={() =>
                setState((prev) => ({
                  ...prev,
                  seasonSummary: prev.seasonSummary ?? buildSeasonEndSummary(prev),
                }))
              }
            />
          )}

          {section === 'leaderboard' && (
            <LeaderboardView
              currentEntry={{
                ownerId: authUser?.uid ?? 'local_user',
                managerName: state.manager.name,
                clubName: userClub.name,
                clubCode: userClub.shortCode,
                primaryColor: userClub.primaryColor,
                prestigePoints: state.prestigePoints ?? 0,
                trophies: state.trophies,
                clTrophies: state.clTrophies ?? 0,
                cupTrophies: state.cupTrophies ?? 0,
                badges: state.earnedBadges ?? [],
                season: state.season,
              }}
              earnedBadges={state.earnedBadges ?? []}
              vipActive={Boolean(state.vipActive)}
              onOpenSeason={() => setSection('season')}
              onOpenDirectMessage={handleOpenDirectMessage}
            />
          )}

          {section === 'account' && (
            <AccountView
              manager={state.manager}
              trophies={state.trophies}
              clTrophies={state.clTrophies ?? 0}
              cupTrophies={state.cupTrophies ?? 0}
              leagueRoomCode={state.leagueRoomCode}
              authEmail={authUser?.email ?? null}
              authPhone={authUser?.phoneNumber ?? null}
              club={userClub}
              diamonds={state.diamonds ?? 0}
              vipActive={Boolean(state.vipActive)}
              inviteCode={state.inviteCode}
              inviteRewardCount={state.inviteRewardCount ?? 0}
              redeemedInviteCode={state.redeemedInviteCode ?? undefined}
              whatsappHref={whatsappHref}
              onUpdateManager={handleUpdateManager}
              onRenameClub={handleRenameClub}
              onRedeemInviteCode={handleRedeemInviteCode}
              onSignOut={handleSignOut}
              onResetCareer={handleResetCareer}
            />
          )}
          </>
          )}
        </main>
      </div>

      {/* 7-Day Login Streak Calendar Modal */}
      <DailyStreakModal
        open={dailyStreakOpen}
        dailyLoginStreak={state.dailyLoginStreak ?? 0}
        lastDailyClaimDate={state.lastDailyClaimDate ?? undefined}
        vipActive={Boolean(state.vipActive)}
        onClaim={handleClaimDailyStreak}
        onClose={handleCloseDailyStreak}
      />

      {/* VIP & Diamond Shop Modal */}
      <ShopModal
        open={shopOpen}
        vipActive={Boolean(state.vipActive)}
        diamonds={state.diamonds ?? 0}
        adCooldownUntil={state.adCooldownUntil ?? 0}
        userClub={userClub}
        onClose={() => setShopOpen(false)}
        onToggleVip={handleToggleVip}
        onBuyDiamonds={handleBuyDiamonds}
        onSpendCashInjection={handleSpendCashInjection}
        onSpendFullEnergy={handleSpendFullEnergy}
        onSpendHealInjuries={handleSpendHealInjuries}
        onSpendYouthScout={handleSpendYouthScout}
        onClaimAdReward={handleClaimAdReward}
      />

      {/* Season End Modal */}
      {state.seasonSummary && !state.fired && (
        <SeasonEndModal
          summary={state.seasonSummary}
          clubBudget={userClub.budget}
          onConfirmNextSeason={handleConfirmNextSeason}
        />
      )}

      {/* Fired & Job Offers Modal */}
      {state.fired && (
        <FiredModal
          fired={state.fired}
          clubs={state.clubs}
          onAcceptOffer={handleAcceptJobOffer}
          onStartFresh={handleResetCareer}
        />
      )}

      {/* 2D Live Online Match & Highlights Replay Modal */}
      {viewer2D && (
        <Live2DMatchViewer
          replay={viewer2D.replay}
          mode={viewer2D.mode}
          soundMuted={state.soundMuted}
          homeClub={
            statesByMode.online.clubs.find((c) => c.id === viewer2D.replay.homeClubId) ??
            state.clubs.find((c) => c.id === viewer2D.replay.homeClubId)
          }
          awayClub={
            statesByMode.online.clubs.find((c) => c.id === viewer2D.replay.awayClubId) ??
            state.clubs.find((c) => c.id === viewer2D.replay.awayClubId)
          }
          onToggleMute={() => setState((prev) => ({ ...prev, soundMuted: !prev.soundMuted }))}
          onFinishLive={() => {
            if (viewer2D.mode === 'live' && viewer2D.pendingResult && !viewerCommittedRef.current) {
              viewerCommittedRef.current = true;
              commitOnlineResult(viewer2D.pendingResult, viewer2D.replay);
              pushToast('Canlı Online Lig maçı tamamlandı ve lige işlendi!', 'emerald');
            }
          }}
          onClose={() => {
            if (viewer2D.mode === 'live' && viewer2D.pendingResult && !viewerCommittedRef.current) {
              viewerCommittedRef.current = true;
              commitOnlineResult(viewer2D.pendingResult, viewer2D.replay);
              pushToast(
                `Maç sonucu işlendi (${viewer2D.replay.homeCode} ${viewer2D.replay.homeGoals}-${viewer2D.replay.awayGoals} ${viewer2D.replay.awayCode}).`,
                'emerald'
              );
            }
            setViewer2D(null);
          }}
        />
      )}

      <ToastStack toasts={toasts} />
    </div>
  );
}

function ToastStack({ toasts }: { toasts: ToastMessage[] }) {
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-4 right-4 z-[60] space-y-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`px-4 py-3 rounded-lg border text-xs sm:text-sm font-medium shadow-xl pointer-events-auto ${
            t.tone === 'emerald'
              ? 'bg-[#0E241C] border-emerald-500/60 text-emerald-100'
              : t.tone === 'amber'
                ? 'bg-[#261D0D] border-amber-500/60 text-amber-100'
                : 'bg-[#2A1217] border-rose-500/60 text-rose-100'
          }`}
        >
          {t.text}
        </div>
      ))}
    </div>
  );
}
