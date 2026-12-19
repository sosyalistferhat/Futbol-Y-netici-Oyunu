import React, { useMemo, useState } from 'react';
import {
  ArrowDownWideNarrow,
  ArrowRight,
  ArrowUpNarrowWide,
  RotateCcw,
  Shield,
  Star,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { Club } from '../types';
import { POSITION_BADGE_CLASSES } from '../data/clubs';
import {
  calculateClubSquadAverages,
  formatTRY,
  getClubRating,
  getClubTargetText,
} from '../utils/engine';
import { ClubCrest } from './ClubCrest';

interface ClubSelectScreenProps {
  clubs: Club[];
  hasSavedCareer: boolean;
  savedClubName?: string;
  savedWeek?: number;
  savedSeason?: number;
  roomCode?: string;
  claimedClubs?: Record<string, { managerName: string; ownerId: string }>;
  onSelectClub: (clubId: string) => void;
  onJoinRoom?: (code: string) => void;
  onResumeSaved: () => void;
}

type ClubSortKey = 'rating' | 'budget' | 'reputation';
type ClubTierFilter = 'ALL' | 'HIGH' | 'MID' | 'REBUILD';

export const ClubSelectScreen: React.FC<ClubSelectScreenProps> = ({
  clubs,
  hasSavedCareer,
  savedClubName,
  savedWeek,
  savedSeason,
  roomCode,
  claimedClubs = {},
  onSelectClub,
  onJoinRoom,
  onResumeSaved,
}) => {
  const [sortKey, setSortKey] = useState<ClubSortKey>('rating');
  const [sortDesc, setSortDesc] = useState(true);
  const [tierFilter, setTierFilter] = useState<ClubTierFilter>('ALL');
  const [previewClubId, setPreviewClubId] = useState<string | null>(null);
  const [roomInput, setRoomInput] = useState(roomCode ?? '');

  const filteredAndSorted = useMemo(() => {
    const filtered = clubs.filter((c) => {
      if (tierFilter === 'ALL') return true;
      if (tierFilter === 'HIGH') return c.reputation >= 85;
      if (tierFilter === 'MID') return c.reputation >= 71 && c.reputation < 85;
      return c.reputation < 71;
    });
    return [...filtered].sort((a, b) => {
      const valA = sortKey === 'rating' ? getClubRating(a) : a[sortKey];
      const valB = sortKey === 'rating' ? getClubRating(b) : b[sortKey];
      return sortDesc ? valB - valA : valA - valB;
    });
  }, [clubs, sortKey, sortDesc, tierFilter]);

  const previewClub = previewClubId ? clubs.find((c) => c.id === previewClubId) ?? null : null;
  const previewMeta = previewClub ? calculateClubSquadAverages(previewClub) : null;

  const toggleSort = (key: ClubSortKey) => {
    if (sortKey === key) setSortDesc((v) => !v);
    else {
      setSortKey(key);
      setSortDesc(true);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B111A] text-slate-100 overflow-x-hidden">
      {/* Hero Banner */}
      <div className="relative overflow-hidden border-b border-[#243247] bg-gradient-to-br from-[#0F2438] via-[#0B111A] to-[#0B111A]">
        <img
          src="/src/assets/images/stadium_hero_night_1797328992901.jpg"
          alt="Gece ışıklandırılmış Anadolu Ligi stadyumu havadan görünümü"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#0B111A]/60 via-[#0B111A]/75 to-[#0B111A]" />

        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 pt-10 pb-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-widest uppercase text-emerald-400 mb-2">
                <Trophy className="w-4 h-4" />
                2026/27 Anadolu Ligi Sezonu
              </div>
              <h1 className="font-display text-3xl sm:text-5xl font-extrabold text-white tracking-tight">
                Menajerlik <span className="text-emerald-400">Kulübü</span>
              </h1>
              <p className="mt-2.5 text-slate-300 text-sm sm:text-base leading-relaxed">
                Kendi kulübünü seç, yıldızlarını ve bütçeni incele, taktik tahtasında kadronu kur ve şampiyonluk yarışına katıl.
              </p>
            </div>

            {hasSavedCareer && (
              <button
                onClick={onResumeSaved}
                className="shrink-0 flex items-center gap-2.5 px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#0B111A] font-semibold transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <div className="text-left">
                  <div className="text-sm leading-tight">Kayıtlı Kariyere Devam Et</div>
                  <div className="text-[11px] font-medium opacity-80">
                    {savedClubName ?? 'Kayıt'} · Sezon {savedSeason ?? 1}, Hafta {savedWeek ?? 1}
                  </div>
                </div>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Filter & Sort Controls */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">Kulübünü Seç</h2>
            <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
              Kartlara tıklayarak takımın en yıldız 3 oyuncusunu, ortalama yaşını ve gücünü inceleyebilirsiniz.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Tier Filter */}
            <div className="flex flex-wrap items-center gap-1 bg-[#121A26] border border-[#243247] rounded-lg p-1">
              {([
                { id: 'ALL', label: 'Tümü' },
                { id: 'HIGH', label: 'Şampiyonluk' },
                { id: 'MID', label: 'Orta Sıra' },
                { id: 'REBUILD', label: 'Yeniden Yapılanma' },
              ] as Array<{ id: ClubTierFilter; label: string }>).map((f) => (
                <button
                  key={f.id}
                  onClick={() => setTierFilter(f.id)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    tierFilter === f.id
                      ? 'bg-emerald-500 text-[#0B111A]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {/* Sort Controls */}
            <div className="flex items-center gap-1 bg-[#121A26] border border-[#243247] rounded-lg p-1">
              {([
                { key: 'rating', label: 'Güç' },
                { key: 'budget', label: 'Bütçe' },
                { key: 'reputation', label: 'İtibar' },
              ] as Array<{ key: ClubSortKey; label: string }>).map((s) => {
                const active = sortKey === s.key;
                return (
                  <button
                    key={s.key}
                    onClick={() => toggleSort(s.key)}
                    className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      active ? 'bg-[#1F2F45] text-emerald-300' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {s.label}
                    {active &&
                      (sortDesc ? (
                        <ArrowDownWideNarrow className="w-3.5 h-3.5" />
                      ) : (
                        <ArrowUpNarrowWide className="w-3.5 h-3.5" />
                      ))}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Multiplayer League Room Join Bar */}
        {onJoinRoom && (
          <div className="mb-5 bg-[#121A26] border border-[#243247] rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-300">
              <strong className="text-white">18 Takımlı Lig Odası</strong>
              <span className="text-slate-400 ml-1.5">
                {roomCode
                  ? `Aktif Oda: #${roomCode} · Boş takımlar YZ tarafından yönetilir`
                  : 'Arkadaşlarınla aynı lige girmek için lig kodu gir veya doğrudan boş bir takım seç.'}
              </span>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const cleaned = roomInput.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
                if (cleaned.length >= 3) onJoinRoom(cleaned);
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={roomInput}
                onChange={(e) => setRoomInput(e.target.value.toUpperCase())}
                placeholder="Örn: ANADOLU1"
                maxLength={16}
                className="px-3 py-1.5 rounded-lg bg-[#0B111A] border border-[#243247] text-xs font-mono-num text-white w-36"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-[#0B111A] font-bold text-xs cursor-pointer"
              >
                Lige Katıl
              </button>
            </form>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredAndSorted.map((club) => {
            const ovr = getClubRating(club);
            const { avgAge } = calculateClubSquadAverages(club);
            const claimed = claimedClubs[club.id];
            return (
              <div
                key={club.id}
                onClick={() => setPreviewClubId(club.id)}
                className={`group bg-[#121A26] border rounded-xl p-5 flex flex-col justify-between transition-colors cursor-pointer ${
                  claimed ? 'border-amber-500/40 hover:border-amber-400' : 'border-[#243247] hover:border-emerald-500/75'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-3.5">
                    <ClubCrest club={club} size={46} />
                    <div className="text-right">
                      <div className="text-[11px] text-slate-400">Takım Gücü</div>
                      <div className="font-mono-num text-xl font-bold text-emerald-400">{ovr}</div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 mb-0.5">
                    <h3 className="font-display font-bold text-base text-white leading-snug truncate">{club.name}</h3>
                    <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold shrink-0 ${
                      claimed
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'bg-emerald-500/15 text-emerald-300'
                    }`}>
                      {claimed ? claimed.managerName.slice(0, 10) : 'Boş (YZ)'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-400 mb-3.5 truncate">
                    {club.city} · {club.stadiumName}
                  </div>

                  <div className="space-y-1.5 text-xs border-t border-[#243247] pt-3">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Bütçe</span>
                      <span className="font-mono-num font-semibold text-white">{formatTRY(club.budget)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">İtibar</span>
                      <span className="font-mono-num font-semibold text-amber-400">{club.reputation} / 100</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Ort. Yaş</span>
                      <span className="font-mono-num text-slate-200">{avgAge.toFixed(1)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Kadro</span>
                      <span className="inline-flex items-center gap-1 font-mono-num text-slate-200">
                        <Users className="w-3 h-3" /> {club.players.length} Oyuncu
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-[#182232] group-hover:bg-emerald-500 text-white group-hover:text-[#0B111A] border border-[#243247] group-hover:border-emerald-500 font-semibold text-xs sm:text-sm transition-colors">
                  Kadroyu İncele
                  <ArrowRight className="w-4 h-4" />
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-6 flex items-center justify-center gap-2 text-xs text-slate-500">
          <Shield className="w-3.5 h-3.5 text-emerald-500" />
          {filteredAndSorted.length} / {clubs.length} Anadolu Ligi kulübü listeleniyor
        </div>
      </div>

      {/* Club Preview Modal (Top 3 Star Players + Avg Age & Rating) */}
      {previewClub && previewMeta && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setPreviewClubId(null)}
        >
          <div
            className="bg-[#121A26] border border-[#243247] rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#243247]">
              <div className="flex items-center gap-3.5 min-w-0">
                <ClubCrest club={previewClub} size={54} className="shrink-0" />
                <div className="min-w-0">
                  <h3 className="font-display text-xl sm:text-2xl font-extrabold text-white truncate">
                    {previewClub.name}
                  </h3>
                  <p className="text-xs text-slate-400 truncate">
                    {previewClub.city} · {previewClub.stadiumName}
                  </p>
                  <p className="text-[11px] font-semibold text-amber-400 mt-0.5">
                    Hedef: {getClubTargetText(previewClub, clubs)}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setPreviewClubId(null)}
                className="p-1.5 rounded-lg hover:bg-[#182232] text-slate-400 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Key Averages */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 my-4 text-xs">
              <div className="bg-[#182232] border border-[#243247] rounded-lg p-2.5 text-center">
                <div className="text-slate-400 text-[10px]">Ort. Güç</div>
                <div className="font-mono-num text-lg font-bold text-emerald-400">
                  {previewMeta.avgRating.toFixed(1)}
                </div>
              </div>
              <div className="bg-[#182232] border border-[#243247] rounded-lg p-2.5 text-center">
                <div className="text-slate-400 text-[10px]">Ort. Yaş</div>
                <div className="font-mono-num text-lg font-bold text-white">
                  {previewMeta.avgAge.toFixed(1)}
                </div>
              </div>
              <div className="bg-[#182232] border border-[#243247] rounded-lg p-2.5 text-center">
                <div className="text-slate-400 text-[10px]">İtibar</div>
                <div className="font-mono-num text-lg font-bold text-amber-400">
                  {previewClub.reputation}
                </div>
              </div>
              <div className="bg-[#182232] border border-[#243247] rounded-lg p-2.5 text-center">
                <div className="text-slate-400 text-[10px]">Kapasite</div>
                <div className="font-mono-num text-sm font-bold text-slate-200 mt-0.5">
                  {previewClub.stadiumCapacity.toLocaleString('tr-TR')}
                </div>
              </div>
            </div>

            {/* Budget Strip */}
            <div className="flex items-center justify-between px-3.5 py-2 rounded-lg bg-[#0B111A] border border-[#243247] text-xs mb-4">
              <span className="text-slate-400">Transfer Bütçesi</span>
              <span className="font-mono-num font-bold text-emerald-400 text-sm">
                {formatTRY(previewClub.budget)}
              </span>
            </div>

            {/* Top 3 Star Players */}
            <div className="mb-5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-white mb-2.5">
                <Star className="w-4 h-4 text-amber-400 fill-amber-400/30" />
                En Yıldız 3 Oyuncu
              </div>
              <div className="space-y-2">
                {previewMeta.stars.map((p, idx) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg bg-[#182232] border border-[#243247] text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono-num text-slate-500 font-bold w-4">{idx + 1}.</span>
                      <span
                        className={`px-2 py-0.5 rounded font-bold text-[10px] shrink-0 ${POSITION_BADGE_CLASSES[p.group]}`}
                      >
                        {p.position}
                      </span>
                      <div className="min-w-0">
                        <div className="font-semibold text-white truncate">{p.name}</div>
                        <div className="text-[11px] text-slate-400">
                          {p.age} yaş · {formatTRY(p.marketValue)}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0 font-mono-num">
                      <span className="text-sm font-bold text-emerald-400">{p.rating}</span>
                      <span className="text-[10px] text-slate-500">/{p.potential}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex gap-2.5">
              <button
                onClick={() => setPreviewClubId(null)}
                className="px-4 py-2.5 rounded-xl bg-[#182232] hover:bg-[#243247] border border-[#243247] text-slate-300 text-sm font-semibold cursor-pointer"
              >
                Geri
              </button>
              <button
                onClick={() => {
                  const id = previewClub.id;
                  setPreviewClubId(null);
                  onSelectClub(id);
                }}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#0B111A] font-bold text-sm cursor-pointer"
              >
                Bu Kulüple Başla
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
