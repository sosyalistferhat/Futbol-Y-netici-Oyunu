import React, { useEffect, useState } from 'react';
import { Crown, Edit3, Gem, PlayCircle, X } from 'lucide-react';
import { Club } from '../types';

interface ClubRenameModalProps {
  open: boolean;
  club: Club;
  diamonds: number;
  vipActive: boolean;
  onClose: () => void;
  onConfirmRename: (
    payload: { name: string; shortName: string; shortCode: string; stadiumName: string },
    payment: 'diamonds' | 'ad' | 'vip'
  ) => void;
}

export const ClubRenameModal: React.FC<ClubRenameModalProps> = ({
  open,
  club,
  diamonds,
  vipActive,
  onClose,
  onConfirmRename,
}) => {
  const [name, setName] = useState(club.name);
  const [stadiumName, setStadiumName] = useState(club.stadiumName);
  const [adsWatched, setAdsWatched] = useState(0);
  const [adPlaying, setAdPlaying] = useState(false);
  const [adSecondsLeft, setAdSecondsLeft] = useState(0);

  useEffect(() => {
    if (open) {
      setName(club.name);
      setStadiumName(club.stadiumName);
      setAdsWatched(0);
      setAdPlaying(false);
      setAdSecondsLeft(0);
    }
  }, [open, club.name, club.stadiumName]);

  useEffect(() => {
    if (!adPlaying) return;
    if (adSecondsLeft <= 0) {
      setAdPlaying(false);
      const nextCount = adsWatched + 1;
      setAdsWatched(nextCount);
      if (nextCount >= 2) {
        submit('ad');
      }
      return;
    }
    const id = window.setTimeout(() => setAdSecondsLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adPlaying, adSecondsLeft]);

  if (!open) return null;

  const trimmedName = name.trim();
  const trimmedStadium = stadiumName.trim();
  const isValid = trimmedName.length >= 3 && trimmedStadium.length >= 3;
  const hasChange = trimmedName !== club.name || trimmedStadium !== club.stadiumName;

  const deriveShort = (full: string) => {
    const words = full.split(/\s+/).filter(Boolean);
    const shortName = words.length >= 2 ? words.slice(0, 2).join(' ') : full.slice(0, 14);
    const codeSource = words.length >= 2 ? words.map((w) => w[0]).join('') : full.slice(0, 3);
    const shortCode = codeSource.toUpperCase().replace(/[^A-ZÇĞİÖŞÜ]/g, '').slice(0, 3) || club.shortCode;
    return { shortName, shortCode };
  };

  const submit = (payment: 'diamonds' | 'ad' | 'vip') => {
    if (!isValid) return;
    const { shortName, shortCode } = deriveShort(trimmedName);
    onConfirmRename(
      {
        name: trimmedName,
        shortName,
        shortCode,
        stadiumName: trimmedStadium,
      },
      payment
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[75] bg-black/80 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-[#121A26] border border-[#243247] rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-400">
              <Edit3 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display text-lg font-extrabold text-white">
                Kulüp & Stadyum Adını Değiştir
              </h3>
              <p className="text-xs text-slate-400">
                Yeni isim tüm lig tablolarında ve maçlarda anında güncellenir.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[#182232] text-slate-400 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Yeni Kulüp Adı
            </label>
            <input
              type="text"
              maxLength={32}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg bg-[#0B111A] border border-[#243247] text-sm text-white focus:border-emerald-500 outline-none"
              placeholder="Örn: Yıldız Spor Kulübü"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Yeni Stadyum Adı
            </label>
            <input
              type="text"
              maxLength={36}
              value={stadiumName}
              onChange={(e) => setStadiumName(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg bg-[#0B111A] border border-[#243247] text-sm text-white focus:border-emerald-500 outline-none"
              placeholder="Örn: Zafer Arena"
            />
          </div>
        </div>

        {adPlaying ? (
          <div className="rounded-xl bg-sky-500/15 border border-sky-500/40 p-4 text-center space-y-1">
            <div className="text-xs font-bold text-sky-300">
              Kısa reklam gösteriliyor... ({adsWatched + 1}/2)
            </div>
            <div className="font-mono-num text-2xl font-extrabold text-white">
              {adSecondsLeft} sn
            </div>
          </div>
        ) : (
          <div className="space-y-2 pt-1">
            {vipActive && (
              <button
                type="button"
                disabled={!isValid || !hasChange}
                onClick={() => submit('vip')}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-[#0B111A] font-bold text-sm cursor-pointer"
              >
                <Crown className="w-4 h-4" />
                VIP Ücretsiz Değiştir (Reklamsız)
              </button>
            )}

            <button
              type="button"
              disabled={!isValid || !hasChange || diamonds < 25}
              onClick={() => submit('diamonds')}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-45 text-[#0B111A] font-bold text-sm cursor-pointer"
            >
              <Gem className="w-4 h-4" />
              25 Elmas Harca ({diamonds} 💎)
            </button>

            <button
              type="button"
              disabled={!isValid || !hasChange}
              onClick={() => {
                setAdPlaying(true);
                setAdSecondsLeft(4);
              }}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-500/20 hover:bg-emerald-500 hover:text-[#0B111A] disabled:opacity-45 border border-emerald-500/45 text-emerald-300 font-bold text-xs sm:text-sm cursor-pointer"
            >
              <PlayCircle className="w-4 h-4" />
              2 Kısa Reklam İzle ve Ücretsiz Değiştir ({adsWatched}/2)
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
