import React from 'react';
import { AlertOctagon, Briefcase, RotateCcw } from 'lucide-react';
import { Club, FiredState } from '../types';
import { formatTRY } from '../utils/engine';
import { ClubCrest } from './ClubCrest';

interface FiredModalProps {
  fired: FiredState;
  clubs: Club[];
  onAcceptOffer: (clubId: string) => void;
  onStartFresh: () => void;
}

export const FiredModal: React.FC<FiredModalProps> = ({
  fired,
  clubs,
  onAcceptOffer,
  onStartFresh,
}) => {
  return (
    <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
      <div className="bg-[#121A26] border border-rose-500/50 rounded-2xl max-w-3xl w-full p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start gap-3 mb-4">
          <div className="p-2.5 rounded-xl bg-rose-500/15 text-rose-400">
            <AlertOctagon className="w-7 h-7" />
          </div>
          <div>
            <h2 className="font-display text-2xl font-extrabold text-white">Kovuldunuz!</h2>
            <p className="text-sm text-rose-200 mt-1 leading-relaxed">{fired.message}</p>
          </div>
        </div>

        <div className="border-t border-[#243247] pt-5 mt-5">
          <h3 className="font-display font-bold text-white text-base mb-1 flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-emerald-400" />
            Gelen Yeni İş Teklifleri
          </h3>
          <p className="text-xs text-slate-400 mb-4">
            Kariyerinize aşağıdaki kulüplerden biriyle devam edebilir veya sıfırdan yeni bir kariyer başlatabilirsiniz.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {fired.offers.map((offer) => {
              const club = clubs.find((c) => c.id === offer.clubId);
              return (
                <div
                  key={offer.clubId}
                  className="bg-[#182232] border border-[#243247] rounded-xl p-4 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center gap-2.5 mb-2">
                      {club && <ClubCrest club={club} size={36} />}
                      <div>
                        <div className="font-display font-bold text-sm text-white leading-tight">
                          {offer.clubName}
                        </div>
                        <div className="text-[11px] text-slate-400">{offer.stadiumName}</div>
                      </div>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed mb-3">{offer.message}</p>
                    <div className="space-y-1 text-[11px] font-mono-num">
                      <div className="flex justify-between">
                        <span className="text-slate-400">Bütçe</span>
                        <span className="text-emerald-400 font-semibold">{formatTRY(offer.budget)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">İtibar</span>
                        <span className="text-amber-400">{offer.reputation} / 100</span>
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() => onAcceptOffer(offer.clubId)}
                    className="mt-4 w-full py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0B111A] font-semibold text-xs transition-colors cursor-pointer"
                  >
                    Teklifi Kabul Et
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-6 pt-4 border-t border-[#243247] flex justify-end">
          <button
            onClick={onStartFresh}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[#182232] hover:bg-[#243247] border border-[#243247] text-xs font-semibold text-slate-200 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Sıfırdan Yeni Kariyer Başlat
          </button>
        </div>
      </div>
    </div>
  );
};
