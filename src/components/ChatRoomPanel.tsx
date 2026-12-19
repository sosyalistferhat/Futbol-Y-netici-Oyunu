import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Globe2,
  Lock,
  MessageSquare,
  Send,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  DirectChatTarget,
  DirectMessage,
  DirectThreadSummary,
  GlobalChatMessage,
  LeaderboardEntry,
} from '../types';
import {
  DM_MAX_MESSAGES,
  DM_THREAD_TTL_MS,
  GLOBAL_CHAT_MAX_MESSAGES,
  fetchTop100Leaderboard,
  makeDirectThreadId,
  sendDirectMessage,
  sendGlobalChatMessage,
  subscribeDirectMessages,
  subscribeDirectThreads,
  subscribeGlobalChatMessages,
} from '../firebase';

function loadDmReadMap(uid: string | null): Record<string, number> {
  if (!uid) return {};
  try {
    const raw = localStorage.getItem(`mk_dm_read_at_v1_${uid}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, number> = {};
    const cutoff = Date.now() - DM_THREAD_TTL_MS;
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'number' && Number.isFinite(v) && v >= cutoff) {
        out[k] = v;
      }
    }
    return out;
  } catch {
    return {};
  }
}

function saveDmReadMap(uid: string | null, map: Record<string, number>): void {
  if (!uid) return;
  try {
    localStorage.setItem(`mk_dm_read_at_v1_${uid}`, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

interface ChatRoomPanelProps {
  open: boolean;
  currentUid: string | null;
  managerName: string;
  clubShort: string;
  activeTab: 'global' | 'dm';
  dmTarget: DirectChatTarget | null;
  onChangeTab: (tab: 'global' | 'dm') => void;
  onSelectDmTarget: (target: DirectChatTarget | null) => void;
  onClose: () => void;
}

function formatTimeShort(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString('tr-TR', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const ChatRoomPanel: React.FC<ChatRoomPanelProps> = ({
  open,
  currentUid,
  managerName,
  clubShort,
  activeTab,
  dmTarget,
  onChangeTab,
  onSelectDmTarget,
  onClose,
}) => {
  const [globalMessages, setGlobalMessages] = useState<GlobalChatMessage[]>([]);
  const [globalInput, setGlobalInput] = useState('');
  const [sendingGlobal, setSendingGlobal] = useState(false);

  const [threads, setThreads] = useState<DirectThreadSummary[]>([]);
  const [dmMessages, setDmMessages] = useState<DirectMessage[]>([]);
  const [dmInput, setDmInput] = useState('');
  const [sendingDm, setSendingDm] = useState(false);

  const [showDirectory, setShowDirectory] = useState(false);
  const [directory, setDirectory] = useState<LeaderboardEntry[]>([]);
  const [directoryLoading, setDirectoryLoading] = useState(false);
  const [directoryQuery, setDirectoryQuery] = useState('');
  const [chatError, setChatError] = useState<string | null>(null);
  const [dmReadMap, setDmReadMap] = useState<Record<string, number>>(() => loadDmReadMap(currentUid));

  const globalEndRef = useRef<HTMLDivElement | null>(null);
  const dmEndRef = useRef<HTMLDivElement | null>(null);

  const isSignedIn = Boolean(currentUid);

  useEffect(() => {
    setDmReadMap(loadDmReadMap(currentUid));
  }, [currentUid]);

  const markThreadRead = (threadId: string, updatedAt = Date.now()) => {
    if (!currentUid || !threadId) return;
    const readTs = Math.max(Date.now(), updatedAt);
    setDmReadMap((prev) => {
      if ((prev[threadId] ?? 0) >= readTs) return prev;
      const cutoff = Date.now() - DM_THREAD_TTL_MS;
      const next: Record<string, number> = {};
      for (const [k, v] of Object.entries(prev)) {
        if (v >= cutoff) next[k] = v;
      }
      next[threadId] = readTs;
      saveDmReadMap(currentUid, next);
      return next;
    });
  };

  // Real-time listener for Global Chat (strictly latest 50, completely silent — zero badges/alerts)
  useEffect(() => {
    if (!open || !isSignedIn) return;
    setChatError(null);
    const unsub = subscribeGlobalChatMessages(
      (msgs) => setGlobalMessages(msgs),
      () => setChatError('Global sohbet şu an yüklenemedi.')
    );
    return () => unsub();
  }, [open, isSignedIn]);

  // Real-time listener for user's 1-on-1 DM threads
  useEffect(() => {
    if (!open || !isSignedIn) return;
    const unsub = subscribeDirectThreads(
      (list) => setThreads(list),
      () => {
        // Non-fatal fallback
      }
    );
    return () => unsub();
  }, [open, isSignedIn]);

  const activeThreadExists = useMemo(() => {
    if (!currentUid || !dmTarget) return false;
    const id = makeDirectThreadId(currentUid, dmTarget.uid);
    return threads.some((t) => t.threadId === id);
  }, [currentUid, dmTarget, threads]);

  // Subscribe to DM messages ONLY once parent thread document exists (prevents permission-denied on fresh chats)
  useEffect(() => {
    if (!open || !isSignedIn || activeTab !== 'dm' || !dmTarget || !activeThreadExists) {
      setDmMessages([]);
      return;
    }
    const unsub = subscribeDirectMessages(
      dmTarget.uid,
      (msgs) => setDmMessages(msgs),
      () => setChatError('Özel mesajlar şu an yüklenemedi.')
    );
    return () => unsub();
  }, [open, isSignedIn, activeTab, dmTarget, activeThreadExists]);

  // Auto-scroll to latest message on open/send/receive
  useEffect(() => {
    if (open && activeTab === 'global') {
      globalEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [open, activeTab, globalMessages.length]);

  useEffect(() => {
    if (open && activeTab === 'dm' && dmTarget) {
      dmEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [open, activeTab, dmTarget, dmMessages.length]);

  // Mark currently open DM thread as read whenever new messages arrive
  useEffect(() => {
    if (!open || !currentUid || activeTab !== 'dm' || !dmTarget) return;
    const tid = makeDirectThreadId(currentUid, dmTarget.uid);
    const active = threads.find((t) => t.threadId === tid);
    if (active) {
      markThreadRead(tid, active.updatedAt);
    }
  }, [open, currentUid, activeTab, dmTarget, threads, dmMessages.length]);

  const sortedThreads = useMemo(() => {
    const now = Date.now();
    const active = threads.filter((t) => now - t.updatedAt <= DM_THREAD_TTL_MS);
    const isUnread = (t: DirectThreadSummary) =>
      Boolean(currentUid) &&
      t.lastSenderId !== currentUid &&
      t.updatedAt > (dmReadMap[t.threadId] ?? 0);
    return [...active].sort((a, b) => {
      const ua = isUnread(a) ? 1 : 0;
      const ub = isUnread(b) ? 1 : 0;
      if (ua !== ub) return ub - ua;
      return b.updatedAt - a.updatedAt;
    });
  }, [threads, currentUid, dmReadMap]);

  const unreadDmCount = useMemo(
    () =>
      sortedThreads.filter(
        (t) =>
          Boolean(currentUid) &&
          t.lastSenderId !== currentUid &&
          t.updatedAt > (dmReadMap[t.threadId] ?? 0)
      ).length,
    [sortedThreads, currentUid, dmReadMap]
  );

  const loadDirectory = async () => {
    if (directoryLoading) return;
    setDirectoryLoading(true);
    try {
      const list = await fetchTop100Leaderboard();
      setDirectory(list.filter((e) => e.ownerId !== currentUid));
    } finally {
      setDirectoryLoading(false);
    }
  };

  const handleToggleDirectory = () => {
    const next = !showDirectory;
    setShowDirectory(next);
    if (next && directory.length === 0) {
      void loadDirectory();
    }
  };

  const filteredDirectory = useMemo(() => {
    const q = directoryQuery.trim().toLowerCase();
    if (!q) return directory.slice(0, 30);
    return directory
      .filter(
        (e) =>
          e.managerName.toLowerCase().includes(q) ||
          e.clubName.toLowerCase().includes(q) ||
          e.clubCode.toLowerCase().includes(q)
      )
      .slice(0, 30);
  }, [directory, directoryQuery]);

  const handleSendGlobal = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = globalInput.trim();
    if (!clean || sendingGlobal || !isSignedIn) return;
    setSendingGlobal(true);
    setChatError(null);
    setGlobalInput('');
    try {
      await sendGlobalChatMessage(managerName, clubShort, clean);
    } catch {
      setGlobalInput(clean);
      setChatError('Mesaj gönderilemedi. Bağlantınızı kontrol edin.');
    } finally {
      setSendingGlobal(false);
    }
  };

  const handleSendDm = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = dmInput.trim();
    if (!clean || sendingDm || !isSignedIn || !dmTarget) return;
    setSendingDm(true);
    setChatError(null);
    setDmInput('');
    try {
      await sendDirectMessage(dmTarget, managerName, clubShort, clean);
    } catch {
      setDmInput(clean);
      setChatError('Özel mesaj gönderilemedi. Bağlantınızı kontrol edin.');
    } finally {
      setSendingDm(false);
    }
  };

  const handleOpenDmWith = (target: DirectChatTarget) => {
    if (!currentUid || target.uid === currentUid) return;
    setShowDirectory(false);
    setChatError(null);
    const tid = makeDirectThreadId(currentUid, target.uid);
    const existing = threads.find((t) => t.threadId === tid);
    if (existing) markThreadRead(tid, existing.updatedAt);
    onSelectDmTarget(target);
    onChangeTab('dm');
  };

  if (!open) return null;

  return (
    <div className="fixed sm:absolute right-2 sm:right-0 top-[3.25rem] sm:top-[calc(100%+0.5rem)] w-[min(calc(100vw-1rem),420px)] h-[min(76dvh,560px)] flex flex-col bg-[#0D171E] border border-emerald-500/40 rounded-2xl shadow-[0_24px_60px_rgba(0,0,0,0.88)] overflow-hidden z-50">
      {/* Header */}
      <div className="px-3.5 py-2.5 bg-[#091217] border-b border-emerald-500/25 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <MessageSquare className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="font-display text-sm font-bold text-white truncate">
            Sohbet Odası
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Sohbet odasını kapat"
          className="p-1 rounded-lg hover:bg-white/10 text-slate-300 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* 2 Tabs: Global Sohbet & Özel Mesaj (Birebir) */}
      <div className="grid grid-cols-2 gap-1 p-1.5 bg-[#0B1519] border-b border-slate-800 shrink-0">
        <button
          type="button"
          onClick={() => {
            setChatError(null);
            onChangeTab('global');
          }}
          className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
            activeTab === 'global'
              ? 'bg-emerald-500 text-[#071310]'
              : 'text-slate-300 hover:bg-white/5 hover:text-white'
          }`}
        >
          <Globe2 className="w-3.5 h-3.5" />
          <span>Global Sohbet</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setChatError(null);
            onChangeTab('dm');
          }}
          className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
            activeTab === 'dm'
              ? 'bg-amber-400 text-[#071310]'
              : 'text-slate-300 hover:bg-white/5 hover:text-white'
          }`}
        >
          <Lock className="w-3.5 h-3.5" />
          <span>Özel Mesaj</span>
          {unreadDmCount > 0 && (
            <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-extrabold font-mono-num flex items-center justify-center">
              {unreadDmCount > 99 ? '99+' : unreadDmCount}
            </span>
          )}
        </button>
      </div>

      {/* Auth Gate for local-only guests */}
      {!isSignedIn ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-2">
          <Users className="w-8 h-8 text-slate-500" />
          <div className="text-sm font-bold text-slate-200">
            Canlı Sohbet İçin Giriş Yapın
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Global sohbet ve diğer menajerlerle birebir özel mesajlaşmak için Google veya e-posta hesabınızla oturum açmanız gerekir.
          </p>
        </div>
      ) : activeTab === 'global' ? (
        /* TAB 1: GLOBAL SOHBET (Last 40 messages, zero notifications) */
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="px-3 py-1.5 bg-[#0A1318] border-b border-slate-800/80 text-[10px] text-slate-400 flex items-center justify-between shrink-0">
            <span>Sunucu ortak alanı (son {GLOBAL_CHAT_MAX_MESSAGES} mesaj)</span>
            <span>İsme tıkla → Özel Mesaj</span>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2">
            {globalMessages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-8 text-slate-500 text-xs space-y-1">
                <Globe2 className="w-6 h-6 opacity-50" />
                <span>Henüz mesaj yok. İlk mesajı sen gönder!</span>
              </div>
            ) : (
              globalMessages.map((m) => {
                const isMine = m.ownerId === currentUid;
                return (
                  <div
                    key={m.id}
                    className={`rounded-xl px-3 py-2 text-xs border ${
                      isMine
                        ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-50 ml-5'
                        : 'bg-[#13202A] border-slate-700/70 text-slate-100 mr-5'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px] mb-0.5">
                      {isMine ? (
                        <span className="font-bold text-emerald-300 truncate">
                          Sen · <span className="text-slate-400 font-normal">{m.clubShort}</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            handleOpenDmWith({
                              uid: m.ownerId,
                              name: m.senderName,
                              clubShort: m.clubShort,
                            })
                          }
                          title={`${m.senderName} ile özel mesaj başlat`}
                          className="font-bold text-amber-300 hover:text-amber-200 hover:underline truncate cursor-pointer text-left"
                        >
                          {m.senderName}{' '}
                          <span className="text-slate-400 font-normal">· {m.clubShort}</span>
                        </button>
                      )}
                      <span className="font-mono-num text-slate-500 shrink-0">
                        {formatTimeShort(m.createdAt)}
                      </span>
                    </div>
                    <p className="break-words leading-relaxed">{m.text}</p>
                  </div>
                );
              })
            )}
            <div ref={globalEndRef} />
          </div>

          {chatError && (
            <div className="px-3 py-1 bg-rose-950/60 border-t border-rose-500/30 text-[10px] text-rose-200 shrink-0">
              {chatError}
            </div>
          )}

          <form
            onSubmit={handleSendGlobal}
            className="p-2.5 bg-[#091217] border-t border-emerald-500/20 flex items-center gap-2 shrink-0"
          >
            <input
              type="text"
              maxLength={240}
              value={globalInput}
              onChange={(e) => setGlobalInput(e.target.value)}
              placeholder="Tüm sunucuya mesaj yaz..."
              className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[#0D1A22] border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-400"
            />
            <button
              type="submit"
              disabled={!globalInput.trim() || sendingGlobal}
              aria-label="Global mesaj gönder"
              className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-[#071310] cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      ) : dmTarget ? (
        /* TAB 2B: ACTIVE 1-ON-1 PRIVATE CONVERSATION */
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="px-3 py-2 bg-[#0A1318] border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => onSelectDmTarget(null)}
                aria-label="Sohbet listesine dön"
                className="p-1 rounded-lg bg-[#13202A] hover:bg-[#1C2F3D] text-slate-200 cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
              <div className="min-w-0">
                <div className="text-xs font-bold text-amber-300 truncate">
                  {dmTarget.name}
                </div>
                <div className="text-[10px] text-slate-400 truncate">
                  {dmTarget.clubShort} · Son {DM_MAX_MESSAGES} mesaj
                </div>
              </div>
            </div>
            <Lock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2">
            {dmMessages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-8 text-slate-500 text-xs space-y-1">
                <Lock className="w-6 h-6 opacity-50" />
                <span>Henüz özel mesaj yok.</span>
                <span className="text-[11px]">{dmTarget.name} ile sohbeti başlat!</span>
              </div>
            ) : (
              dmMessages.map((m) => {
                const isMine = m.senderId === currentUid;
                return (
                  <div
                    key={m.id}
                    className={`rounded-xl px-3 py-2 text-xs border ${
                      isMine
                        ? 'bg-amber-500/15 border-amber-400/40 text-amber-50 ml-6'
                        : 'bg-[#13202A] border-slate-700/70 text-slate-100 mr-6'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px] mb-0.5">
                      <span className={`font-bold truncate ${isMine ? 'text-amber-300' : 'text-emerald-300'}`}>
                        {isMine ? 'Sen' : m.senderName}
                      </span>
                      <span className="font-mono-num text-slate-500 shrink-0">
                        {formatTimeShort(m.createdAt)}
                      </span>
                    </div>
                    <p className="break-words leading-relaxed">{m.text}</p>
                  </div>
                );
              })
            )}
            <div ref={dmEndRef} />
          </div>

          {chatError && (
            <div className="px-3 py-1 bg-rose-950/60 border-t border-rose-500/30 text-[10px] text-rose-200 shrink-0">
              {chatError}
            </div>
          )}

          <form
            onSubmit={handleSendDm}
            className="p-2.5 bg-[#091217] border-t border-amber-400/20 flex items-center gap-2 shrink-0"
          >
            <input
              type="text"
              maxLength={300}
              value={dmInput}
              onChange={(e) => setDmInput(e.target.value)}
              placeholder={`${dmTarget.name} menajerine yaz...`}
              className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[#0D1A22] border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
            />
            <button
              type="submit"
              disabled={!dmInput.trim() || sendingDm}
              aria-label="Özel mesaj gönder"
              className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-[#071310] cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      ) : (
        /* TAB 2A: PRIVATE CONVERSATION LIST + MANAGER DIRECTORY */
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="px-3 py-2 bg-[#0A1318] border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
            <span className="text-[11px] font-semibold text-slate-300">
              {showDirectory ? 'Menajer Seç' : `Birebir Sohbetler (${sortedThreads.length})`}
            </span>
            <button
              type="button"
              onClick={handleToggleDirectory}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#14252F] hover:bg-[#1C3340] border border-amber-400/40 text-amber-200 text-[10px] font-bold cursor-pointer"
            >
              <UserPlus className="w-3 h-3" />
              <span>{showDirectory ? 'Listeye Dön' : 'Yeni Mesaj'}</span>
            </button>
          </div>

          {showDirectory ? (
            <div className="flex-1 min-h-0 flex flex-col p-2.5 gap-2">
              <input
                type="text"
                value={directoryQuery}
                onChange={(e) => setDirectoryQuery(e.target.value)}
                placeholder="Menajer veya kulüp ara..."
                className="w-full px-3 py-1.5 rounded-lg bg-[#0D1A22] border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400 shrink-0"
              />
              <div className="flex-1 min-h-0 overflow-y-auto space-y-1">
                {directoryLoading ? (
                  <div className="py-8 text-center text-xs text-slate-400">Menajerler yükleniyor...</div>
                ) : filteredDirectory.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500">
                    Başka kayıtlı menajer bulunamadı.
                  </div>
                ) : (
                  filteredDirectory.map((entry) => (
                    <button
                      key={entry.ownerId}
                      type="button"
                      onClick={() =>
                        handleOpenDmWith({
                          uid: entry.ownerId,
                          name: entry.managerName,
                          clubShort: entry.clubCode || entry.clubName,
                        })
                      }
                      className="w-full text-left px-3 py-2 rounded-xl bg-[#111E27] hover:bg-[#182A36] border border-slate-700/70 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">
                          {entry.managerName}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {entry.clubName} ({entry.clubCode})
                        </div>
                      </div>
                      <span className="text-[10px] font-bold text-amber-300 shrink-0">Yaz →</span>
                    </button>
                  ))
                )}
              </div>
            </div>
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-800/80">
              {sortedThreads.length === 0 ? (
                <div className="px-4 py-10 text-center space-y-2">
                  <Lock className="w-7 h-7 text-slate-600 mx-auto" />
                  <div className="text-xs font-bold text-slate-300">
                    Henüz özel mesajınız yok
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Global sohbette, lig odasında veya sıralamada herhangi bir menajerin ismine tıklayarak birebir mesajlaşabilirsiniz.
                  </p>
                  <button
                    type="button"
                    onClick={handleToggleDirectory}
                    className="mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#071310] text-xs font-bold cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Menajer Seç</span>
                  </button>
                </div>
              ) : (
                sortedThreads.map((t) => {
                  const otherUid = t.participants.find((uid) => uid !== currentUid) || '';
                  const otherName = t.participantNames[otherUid] || 'Menajer';
                  const otherClub = t.participantClubs[otherUid] || 'Kulüp';
                  const unread =
                    Boolean(currentUid) &&
                    t.lastSenderId !== currentUid &&
                    t.updatedAt > (dmReadMap[t.threadId] ?? 0);
                  return (
                    <button
                      key={t.threadId}
                      type="button"
                      onClick={() =>
                        handleOpenDmWith({
                          uid: otherUid,
                          name: otherName,
                          clubShort: otherClub,
                        })
                      }
                      className={`w-full text-left px-3.5 py-2.5 flex items-start justify-between gap-2 cursor-pointer transition-colors ${
                        unread
                          ? 'bg-rose-950/25 hover:bg-rose-950/40'
                          : 'hover:bg-white/5 opacity-65'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {unread && (
                            <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                          )}
                          <span className={`text-xs font-bold truncate ${unread ? 'text-amber-200' : 'text-amber-300/80'}`}>
                            {otherName}
                          </span>
                          <span className="text-[10px] text-slate-400 shrink-0">
                            · {otherClub}
                          </span>
                          {unread && (
                            <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[9px] font-extrabold uppercase shrink-0">
                              Yeni
                            </span>
                          )}
                        </div>
                        <p className={`text-[11px] truncate mt-0.5 ${unread ? 'text-white font-semibold' : 'text-slate-400'}`}>
                          {t.lastSenderId === currentUid ? 'Sen: ' : ''}
                          {t.lastMessage}
                        </p>
                      </div>
                      <span className="text-[10px] font-mono-num text-slate-500 shrink-0">
                        {formatTimeShort(t.updatedAt)}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
