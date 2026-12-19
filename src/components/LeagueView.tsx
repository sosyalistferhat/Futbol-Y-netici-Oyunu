import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Clock, MessageSquare, Send, Trophy } from 'lucide-react';
import { Club, DirectChatTarget, Fixture, LeagueChatMessage, Standing } from '../types';
import { sortStandings } from '../utils/engine';
import { sendLeagueChatMessage, subscribeLeagueChatMessages } from '../firebase';
import { ClubCrest } from './ClubCrest';

interface LeagueViewProps {
  clubs: Club[];
  standings: Standing[];
  fixtures: Fixture[];
  currentWeek: number;
  userClubId: string;
  userClubName?: string;
  managerName?: string;
  userId?: string;
  roomCode?: string;
  isCareerMode?: boolean;
  onPlayMatch: () => void;
  onOpenDirectMessage?: (target: DirectChatTarget) => void;
  preMatchFriendlyPanel?: React.ReactNode;
}

export const LeagueView: React.FC<LeagueViewProps> = ({
  clubs,
  standings,
  fixtures,
  currentWeek,
  userClubId,
  userClubName = 'Kulübüm',
  managerName = 'Menajer',
  userId = 'local_user',
  roomCode = 'ANADOLU1',
  isCareerMode = false,
  onPlayMatch,
  onOpenDirectMessage,
  preMatchFriendlyPanel,
}) => {
  const totalWeeks = Math.max(14, (clubs.length - 1) * 2);
  const [selectedWeek, setSelectedWeek] = useState<number>(Math.min(totalWeeks, currentWeek));
  const [chatMessages, setChatMessages] = useState<LeagueChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [sendingChat, setSendingChat] = useState(false);

  useEffect(() => {
    setSelectedWeek(Math.min(totalWeeks, currentWeek));
  }, [currentWeek, totalWeeks]);

  useEffect(() => {
    const unsub = subscribeLeagueChatMessages(roomCode, (msgs) => {
      setChatMessages(msgs);
    });
    return () => unsub();
  }, [roomCode]);

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed || sendingChat) return;
    setSendingChat(true);
    setChatInput('');
    const sent = await sendLeagueChatMessage(roomCode, managerName, userClubName, trimmed);
    if (!sent) {
      setChatMessages((prev) => [
        ...prev.slice(-49),
        {
          id: `local_${Date.now()}`,
          ownerId: userId,
          roomCode,
          senderName: managerName,
          clubShort: userClubName,
          text: trimmed.slice(0, 280),
          createdAt: Date.now(),
        },
      ]);
    }
    setSendingChat(false);
  };

  const sorted = useMemo(() => sortStandings(standings), [standings]);

  const weekFixtures = useMemo(
    () => fixtures.filter((f) => f.week === selectedWeek),
    [fixtures, selectedWeek]
  );

  const seasonFinished = currentWeek > totalWeeks;
  const userMatchThisWeek = fixtures.find(
    (f) =>
      f.week === currentWeek &&
      !f.played &&
      (f.homeClubId === userClubId || f.awayClubId === userClubId)
  );

  return (
    <div className="space-y-6 flex-1 min-h-[calc(100dvh-5rem)] flex flex-col">
      <div className="bg-[#121A26] border border-[#243247] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-white flex items-center gap-2">
            <Trophy className="w-6 h-6 text-amber-400" />
            Anadolu Ligi
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {clubs.length} Takım · {totalWeeks} Hafta
          </p>
        </div>

        {!seasonFinished && userMatchThisWeek && (
          isCareerMode ? (
            <button
              onClick={onPlayMatch}
              className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0B111A] font-semibold text-xs transition-colors cursor-pointer"
            >
              Hafta {currentWeek} Maçını Oyna
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#081512] border border-emerald-500/35 text-emerald-300 text-xs font-bold">
              <Clock className="w-3.5 h-3.5 text-amber-400" />
              Otomatik Lig Saati: 21:00
            </span>
          )
        )}
      </div>

      {/* Standings Table */}
      <div className="bg-[#121A26] border border-[#243247] rounded-xl overflow-hidden w-full min-w-0">
        <div className="overflow-x-auto">
          <table className="w-full text-[11px] sm:text-xs">
            <thead className="bg-[#182232] text-slate-400 uppercase tracking-wider text-[10px] sm:text-[11px]">
              <tr>
                <th className="py-2.5 sm:py-3 px-1.5 sm:px-3 text-center w-8 sm:w-12">#</th>
                <th className="py-2.5 sm:py-3 px-2 sm:px-3 text-left">Takım</th>
                <th className="py-2.5 sm:py-3 px-1 sm:px-2 text-center">O</th>
                <th className="py-2.5 sm:py-3 px-1 sm:px-2 text-center">G</th>
                <th className="py-2.5 sm:py-3 px-1 sm:px-2 text-center">B</th>
                <th className="py-2.5 sm:py-3 px-1 sm:px-2 text-center">M</th>
                <th className="hidden sm:table-cell py-3 px-2 text-center">A</th>
                <th className="hidden sm:table-cell py-3 px-2 text-center">Y</th>
                <th className="py-2.5 sm:py-3 px-1 sm:px-2 text-center">Av</th>
                <th className="py-2.5 sm:py-3 px-1.5 sm:px-3 text-center">P</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#243247]">
              {sorted.map((row, idx) => {
                const club = clubs.find((c) => c.id === row.clubId);
                if (!club) return null;
                const gd = row.goalsFor - row.goalsAgainst;
                const isUser = club.id === userClubId;
                const isFirst = idx === 0;
                const isCLZone = idx < 2;
                const isLast = idx === sorted.length - 1;
                return (
                  <tr
                    key={row.clubId}
                    className={`transition-colors ${
                      isUser ? 'bg-emerald-500/12' : 'hover:bg-[#182232]/70'
                    }`}
                  >
                    <td className="py-2.5 sm:py-3 px-1.5 sm:px-3 text-center font-mono-num font-bold">
                      <span
                        className={
                          isFirst
                            ? 'text-amber-400'
                            : isCLZone
                              ? 'text-sky-400'
                              : isLast
                                ? 'text-rose-400'
                                : 'text-slate-300'
                        }
                      >
                        {idx + 1}
                      </span>
                    </td>
                    <td className="py-2.5 sm:py-3 px-2 sm:px-3 max-w-[140px] sm:max-w-none">
                      <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
                        <ClubCrest club={club} size={22} className="shrink-0" />
                        <span className={`font-semibold truncate ${isUser ? 'text-emerald-300' : 'text-white'}`}>
                          <span className="sm:hidden">{club.shortName}</span>
                          <span className="hidden sm:inline">{club.name}</span>
                        </span>
                        {isFirst && <span className="hidden md:inline text-[10px] text-amber-400 font-semibold shrink-0">ŞL · Lider</span>}
                        {!isFirst && isCLZone && <span className="hidden sm:inline text-[10px] text-sky-400 font-semibold shrink-0">ŞL</span>}
                        {isLast && <span className="hidden md:inline text-[10px] text-rose-400 font-semibold shrink-0">Kovulma Hattı</span>}
                      </div>
                    </td>
                    <td className="py-2.5 sm:py-3 px-1 sm:px-2 text-center font-mono-num text-slate-300">{row.played}</td>
                    <td className="py-2.5 sm:py-3 px-1 sm:px-2 text-center font-mono-num text-emerald-300">{row.won}</td>
                    <td className="py-2.5 sm:py-3 px-1 sm:px-2 text-center font-mono-num text-slate-300">{row.drawn}</td>
                    <td className="py-2.5 sm:py-3 px-1 sm:px-2 text-center font-mono-num text-rose-300">{row.lost}</td>
                    <td className="hidden sm:table-cell py-3 px-2 text-center font-mono-num text-slate-300">{row.goalsFor}</td>
                    <td className="hidden sm:table-cell py-3 px-2 text-center font-mono-num text-slate-300">{row.goalsAgainst}</td>
                    <td className="py-2.5 sm:py-3 px-1 sm:px-2 text-center font-mono-num text-slate-200">
                      {gd > 0 ? `+${gd}` : gd}
                    </td>
                    <td className="py-2.5 sm:py-3 px-1.5 sm:px-3 text-center font-mono-num font-bold text-white text-xs sm:text-sm">
                      {row.points}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Fixture List with Week Selector */}
      <div className="bg-[#121A26] border border-[#243247] rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h3 className="font-display font-bold text-white text-base flex items-center gap-2">
            <Calendar className="w-4 h-4 text-emerald-400" />
            Hafta {selectedWeek} Fikstürü
          </h3>
          <div className="flex flex-wrap gap-1 max-w-full">
            {Array.from({ length: totalWeeks }, (_, i) => i + 1).map((w) => {
              const allDone = fixtures.filter((f) => f.week === w).every((f) => f.played);
              return (
                <button
                  key={w}
                  onClick={() => setSelectedWeek(w)}
                  className={`w-7 h-7 rounded text-[11px] font-mono-num font-semibold transition-colors cursor-pointer ${
                    selectedWeek === w
                      ? 'bg-emerald-500 text-[#0B111A]'
                      : allDone
                        ? 'bg-[#182232] text-emerald-400 border border-emerald-500/30'
                        : 'bg-[#182232] text-slate-400 border border-[#243247] hover:text-white'
                  }`}
                >
                  {w}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {weekFixtures.map((f) => {
            const h = clubs.find((c) => c.id === f.homeClubId);
            const a = clubs.find((c) => c.id === f.awayClubId);
            if (!h || !a) return null;
            const isUserMatch = f.homeClubId === userClubId || f.awayClubId === userClubId;
            return (
              <div
                key={f.id}
                className={`p-3.5 rounded-lg border flex items-center justify-between gap-3 ${
                  isUserMatch
                    ? 'bg-emerald-500/10 border-emerald-500/40'
                    : 'bg-[#182232] border-[#243247]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <ClubCrest club={h} size={26} className="shrink-0" />
                  <span className="text-xs font-semibold text-white truncate">{h.shortName}</span>
                </div>

                <div className="px-3 py-1 rounded bg-[#0B111A] border border-[#243247] font-mono-num text-xs font-bold text-white whitespace-nowrap">
                  {f.played ? `${f.homeGoals} - ${f.awayGoals}` : 'VS'}
                </div>

                <div className="flex items-center gap-2 min-w-0 flex-1 justify-end text-right">
                  <span className="text-xs font-semibold text-white truncate">{a.shortName}</span>
                  <ClubCrest club={a} size={26} className="shrink-0" />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 18-Team League Room Chat */}
      <div className="bg-[#121A26] border border-emerald-500/30 rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display font-bold text-white text-base flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-emerald-400" />
            18 Takımlı Lig Odası Sohbeti · #{roomCode}
          </h3>
          <span className="text-[11px] text-slate-400 font-mono-num">
            {chatMessages.length} mesaj
          </span>
        </div>

        <div className="bg-[#0B111A] border border-[#243247] rounded-xl p-3 max-h-56 overflow-y-auto space-y-2">
          {chatMessages.length === 0 ? (
            <div className="text-xs text-slate-500 text-center py-4">
              Bu lig odasında henüz mesaj yok. Rakiplerine ilk mesajı sen yaz!
            </div>
          ) : (
            chatMessages.map((m) => {
              const isMine = m.ownerId === userId;
              return (
                <div
                  key={m.id}
                  className={`rounded-lg px-3 py-2 text-xs border ${
                    isMine
                      ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-100'
                      : 'bg-[#182232] border-[#243247] text-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] mb-0.5">
                    {!isMine && onOpenDirectMessage && m.ownerId ? (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenDirectMessage({
                            uid: m.ownerId,
                            name: m.senderName,
                            clubShort: m.clubShort,
                          })
                        }
                        title={`${m.senderName} ile özel mesaj başlat`}
                        className="font-bold text-amber-300 hover:text-amber-200 hover:underline cursor-pointer text-left"
                      >
                        {m.senderName} · <span className="text-slate-400 font-normal">{m.clubShort}</span>
                      </button>
                    ) : (
                      <span className="font-bold text-amber-300">
                        {m.senderName} · <span className="text-slate-400 font-normal">{m.clubShort}</span>
                      </span>
                    )}
                    <span className="font-mono-num text-slate-500">
                      {new Date(m.createdAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <p className="break-words">{m.text}</p>
                </div>
              );
            })
          )}
        </div>

        <form onSubmit={handleSendChat} className="flex items-center gap-2">
          <input
            type="text"
            maxLength={240}
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            placeholder="Lig odasındaki menajerlere mesaj yaz..."
            className="flex-1 px-3 py-2 rounded-lg bg-[#0B111A] border border-[#243247] text-xs text-white placeholder-slate-500"
          />
          <button
            type="submit"
            disabled={!chatInput.trim() || sendingChat}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-[#0B111A] font-bold text-xs cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            Gönder
          </button>
        </form>
      </div>

      {preMatchFriendlyPanel}
    </div>
  );
};
