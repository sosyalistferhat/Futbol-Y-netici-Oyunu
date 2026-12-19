import React, { useState } from 'react';
import {
  Check,
  Copy,
  Edit3,
  Gift,
  LogOut,
  Mail,
  MessageCircle,
  MonitorPlay,
  Plus,
  RotateCcw,
  Trash2,
  UserCheck,
  AlertTriangle,
} from 'lucide-react';
import { Club, ManagerProfile } from '../types';
import { ClubCrest } from './ClubCrest';
import { ClubRenameModal } from './ClubRenameModal';
import {
  BannerCategory,
  DEFAULT_STADIUM_BANNER_CONFIG,
  loadStadiumBannerConfig,
  saveStadiumBannerConfig,
  StadiumBannerConfig,
  StadiumBannerSlide,
} from '../utils/stadiumBanners';

interface AccountViewProps {
  manager: ManagerProfile;
  trophies?: number;
  clTrophies?: number;
  cupTrophies?: number;
  leagueRoomCode?: string;
  authEmail?: string | null;
  authPhone?: string | null;
  club?: Club;
  diamonds?: number;
  vipActive?: boolean;
  inviteCode?: string;
  inviteRewardCount?: number;
  redeemedInviteCode?: string;
  whatsappHref?: string;
  onUpdateManager: (profile: ManagerProfile) => void;
  onRenameClub?: (
    payload: { name: string; shortName: string; shortCode: string; stadiumName: string },
    payment: 'diamonds' | 'ad' | 'vip'
  ) => void;
  onRedeemInviteCode?: (code: string) => Promise<void> | void;
  onSignOut?: () => void;
  onResetCareer: () => void;
}

export const AccountView: React.FC<AccountViewProps> = ({
  manager,
  trophies = 0,
  clTrophies = 0,
  cupTrophies = 0,
  leagueRoomCode,
  authEmail,
  authPhone,
  club,
  diamonds = 0,
  vipActive = false,
  inviteCode,
  inviteRewardCount = 0,
  redeemedInviteCode,
  whatsappHref = 'https://wa.me/905550000000',
  onUpdateManager,
  onRenameClub,
  onRedeemInviteCode,
  onSignOut,
  onResetCareer,
}) => {
  const [nameInput, setNameInput] = useState(manager.name);
  const [emailInput, setEmailInput] = useState(manager.email);
  const [confirmReset, setConfirmReset] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [friendCodeInput, setFriendCodeInput] = useState('');
  const [redeeming, setRedeeming] = useState(false);
  const [bannerCfg, setBannerCfg] = useState<StadiumBannerConfig>(() => loadStadiumBannerConfig());
  const [bannerSavedMsg, setBannerSavedMsg] = useState<string | null>(null);

  const persistBannerCfg = (next: StadiumBannerConfig, msg = 'Köşe bannerları güncellendi!') => {
    setBannerCfg(next);
    saveStadiumBannerConfig(next);
    setBannerSavedMsg(msg);
    window.setTimeout(() => setBannerSavedMsg(null), 2200);
  };

  const handleUpdateSlide = (id: string, patch: Partial<StadiumBannerSlide>) => {
    const next: StadiumBannerConfig = {
      ...bannerCfg,
      slides: bannerCfg.slides.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    };
    setBannerCfg(next);
    saveStadiumBannerConfig(next);
  };

  const handleAddSlide = () => {
    const newSlide: StadiumBannerSlide = {
      id: `custom_${Date.now()}`,
      category: 'sponsor',
      badge: 'SPONSOR',
      title: 'YENİ MARKA PARTNERİ',
      subtitle: 'Stadyum Tribün Köşesi Resmi Duyurusu',
      bgColor: '#0F172A',
      accentColor: '#38BDF8',
      textColor: '#FFFFFF',
      enabled: true,
    };
    persistBannerCfg(
      {
        ...bannerCfg,
        slides: [...bannerCfg.slides, newSlide],
      },
      'Yeni banner slaytı eklendi!'
    );
  };

  const handleDeleteSlide = (id: string) => {
    if (bannerCfg.slides.length <= 1) return;
    persistBannerCfg(
      {
        ...bannerCfg,
        slides: bannerCfg.slides.filter((s) => s.id !== id),
      },
      'Banner slaytı kaldırıldı.'
    );
  };

  const handleResetBanners = () => {
    const resetCfg: StadiumBannerConfig = {
      rotationSeconds: DEFAULT_STADIUM_BANNER_CONFIG.rotationSeconds,
      slides: DEFAULT_STADIUM_BANNER_CONFIG.slides.map((s) => ({ ...s })),
    };
    persistBannerCfg(resetCfg, 'Varsayılan sponsor & VIP panoları yüklendi.');
  };

  const handleCopyInvite = () => {
    if (!inviteCode) return;
    navigator.clipboard?.writeText(inviteCode).catch(() => {});
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onRedeemInviteCode || !friendCodeInput.trim() || redeeming) return;
    setRedeeming(true);
    try {
      await onRedeemInviteCode(friendCodeInput.trim().toUpperCase());
      setFriendCodeInput('');
    } finally {
      setRedeeming(false);
    }
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateManager({
      name: nameInput.trim() || 'Teknik Direktör',
      email: emailInput.trim(),
    });
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#121A26] border border-[#243247] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h2 className="font-display text-2xl font-bold text-white flex items-center gap-2">
          <UserCheck className="w-6 h-6 text-emerald-400" />
          Hesap &amp; Profil Yönetimi
        </h2>
        {club && onRenameClub && (
          <div className="flex items-center gap-3 shrink-0 bg-[#0B111A] border border-[#243247] rounded-xl px-3 py-2">
            <ClubCrest club={club} size={34} />
            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate max-w-[140px]">{club.name}</div>
              <div className="text-[10px] text-slate-400 truncate max-w-[140px]">{club.stadiumName}</div>
            </div>
            <button
              type="button"
              onClick={() => setRenameOpen(true)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-200 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Edit3 className="w-3.5 h-3.5" />
              Adını Değiştir
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Gmail Manager Profile */}
        <form
          onSubmit={handleSaveProfile}
          className="bg-[#121A26] border border-[#243247] rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Mail className="w-5 h-5 text-emerald-400" />
            <h3 className="font-display font-bold text-white text-base">Menajer Profili</h3>
          </div>

          <div className="flex flex-wrap gap-2 text-[11px] font-semibold">
            <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-300">
              🏆 Lig Kupası: {trophies}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-indigo-500/20 border border-indigo-400/50 text-indigo-200">
              ⭐ ŞL Kupası: {clTrophies}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300">
              🏅 Ulusal Kupa: {cupTrophies}
            </span>
            {leagueRoomCode && (
              <span className="px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-500/40 text-sky-300 font-mono-num">
                Lig Kodu: #{leagueRoomCode}
              </span>
            )}
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">Ad Soyad / Lakap</label>
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="Örn: Ahmet Yılmaz"
              className="w-full px-3 py-2.5 rounded-lg bg-[#0B111A] border border-[#243247] text-sm text-white"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">Gmail Adresi</label>
            <input
              type="email"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder="ornek@gmail.com"
              className="w-full px-3 py-2.5 rounded-lg bg-[#0B111A] border border-[#243247] text-sm text-white"
            />
          </div>

          <button
            type="submit"
            className="w-full py-2.5 px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0B111A] font-semibold text-sm transition-colors cursor-pointer"
          >
            Profili Kaydet
          </button>
        </form>

        {/* Account Session & Career Reset */}
        <div className="bg-[#121A26] border border-[#243247] rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <h3 className="font-display font-bold text-white text-base">
              Hesap Durumu
            </h3>

            {authEmail || authPhone ? (
              <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/35 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] text-emerald-300/80 uppercase tracking-wider font-bold">
                      Bağlı Hesap
                    </div>
                    <div className="text-sm font-bold text-white truncate mt-0.5">
                      {authEmail || authPhone}
                    </div>
                  </div>
                  {onSignOut && (
                    <button
                      type="button"
                      onClick={onSignOut}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-200 font-semibold shrink-0 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Çıkış Yap</span>
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-emerald-100/80">
                  Kadro, bütçe ve tüm sezon ilerlemeniz bu hesapla her cihazda otomatik korunur.
                </p>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-[#0B111A] border border-[#243247] text-xs text-slate-300">
                İlerlemenizi tüm cihazlarda korumak için Google hesabınızla giriş yapabilirsiniz.
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-[#243247]">
            {!confirmReset ? (
              <button
                onClick={() => setConfirmReset(true)}
                className="w-full py-2.5 px-4 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 text-sm font-semibold transition-colors cursor-pointer"
              >
                Yeni Kariyer Başlat (Tüm Kaydı Sıfırla)
              </button>
            ) : (
              <div className="bg-rose-500/12 border border-rose-500/40 rounded-lg p-3 space-y-2.5">
                <div className="flex items-center gap-2 text-xs text-rose-200 font-medium">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  Mevcut kariyeriniz silinip takım seçim ekranına dönülecek. Emin misiniz?
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      setConfirmReset(false);
                      onResetCareer();
                    }}
                    className="flex-1 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    Evet, Sıfırla
                  </button>
                  <button
                    onClick={() => setConfirmReset(false)}
                    className="flex-1 py-2 rounded-lg bg-[#182232] text-slate-300 text-xs font-semibold cursor-pointer"
                  >
                    Vazgeç
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Friend Invite System + WhatsApp Live Support */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-[#121A26] border border-emerald-500/35 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display font-bold text-white text-base flex items-center gap-2">
              <Gift className="w-5 h-5 text-amber-400" />
              Arkadaşını Davet Et &amp; Kasa Desteği
            </h3>
            <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-mono-num text-[11px] font-bold">
              {inviteRewardCount}/5 Davet
            </span>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            Davet kodunla katılan her arkadaşın için hesabına{' '}
            <strong className="text-emerald-300">₺250.000 + 5 Sağlık Kiti + 5 Moral Kiti</strong> eklenir (en fazla 5 davet; elmas verilmez).
          </p>

          {inviteCode && (
            <div className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg bg-[#0B111A] border border-[#243247]">
              <div>
                <div className="text-[10px] text-slate-400">Senin Davet Kodun</div>
                <div className="font-mono-num font-extrabold text-amber-300 text-sm tracking-wider">
                  {inviteCode}
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopyInvite}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500 hover:text-[#0B111A] border border-emerald-500/45 text-emerald-300 text-xs font-bold cursor-pointer"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedCode ? 'Kopyalandı' : 'Kopyala'}
              </button>
            </div>
          )}

          {onRedeemInviteCode && (
            redeemedInviteCode ? (
              <div className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/35 rounded-lg px-3 py-2">
                Kullanılan arkadaş kodu: <strong className="font-mono-num">{redeemedInviteCode}</strong>
              </div>
            ) : (
              <form onSubmit={handleRedeem} className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={24}
                  value={friendCodeInput}
                  onChange={(e) => setFriendCodeInput(e.target.value)}
                  placeholder="Arkadaşının davet kodunu gir..."
                  className="flex-1 px-3 py-2 rounded-lg bg-[#0B111A] border border-[#243247] text-xs font-mono-num text-white uppercase"
                />
                <button
                  type="submit"
                  disabled={!friendCodeInput.trim() || redeeming}
                  className="px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-[#0B111A] font-bold text-xs cursor-pointer"
                >
                  {redeeming ? 'Kontrol...' : 'Kodu Kullan'}
                </button>
              </form>
            )
          )}
        </div>

        <div className="bg-gradient-to-br from-[#0B251B] to-[#121A26] border border-[#16A34A]/45 rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <h3 className="font-display font-bold text-white text-base flex items-center gap-2">
              <MessageCircle className="w-5 h-5 text-[#22C55E]" />
              WhatsApp Canlı Destek Hattı
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Hesap, lig odası veya teknik sorularınız için doğrudan destek ekibimize ulaşabilirsiniz.
            </p>
          </div>

          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm transition-colors shadow-lg"
          >
            <MessageCircle className="w-4 h-4" />
            WhatsApp Canlı Destek&apos;e Bağlan
          </a>
        </div>
      </div>

      {/* Stadium Corner Digital Banners Management */}
      <div className="bg-[#121A26] border border-[#243247] rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="font-display font-bold text-white text-base flex items-center gap-2">
              <MonitorPlay className="w-5 h-5 text-amber-400" />
              Stadyum Köşe Panoları
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label className="flex items-center gap-2 text-xs text-slate-300 bg-[#0B111A] border border-[#243247] rounded-lg px-2.5 py-1.5">
              <span>Değişim Süresi:</span>
              <input
                type="number"
                min={3}
                max={20}
                value={bannerCfg.rotationSeconds}
                onChange={(e) => {
                  const val = Math.max(3, Math.min(20, Number(e.target.value) || 6));
                  persistBannerCfg({ ...bannerCfg, rotationSeconds: val }, `Süre ${val} sn olarak ayarlandı.`);
                }}
                className="w-12 px-1.5 py-0.5 rounded bg-[#182232] border border-[#243247] text-center font-mono-num text-emerald-300 font-bold"
              />
              <span className="text-slate-400">sn</span>
            </label>
            <button
              type="button"
              onClick={handleAddSlide}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0B111A] font-bold text-xs cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Pano Ekle
            </button>
            <button
              type="button"
              onClick={handleResetBanners}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#182232] hover:bg-[#243247] border border-[#243247] text-slate-300 text-xs font-semibold cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Varsayılan
            </button>
          </div>
        </div>

        {bannerSavedMsg && (
          <div className="px-3 py-2 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-semibold">
            {bannerSavedMsg}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {bannerCfg.slides.map((slide, idx) => (
            <div
              key={slide.id}
              className={`rounded-xl border p-3.5 space-y-2.5 transition-colors ${
                slide.enabled
                  ? 'bg-[#0B111A] border-[#243247]'
                  : 'bg-[#0B111A]/50 border-[#1E293B] opacity-65'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[11px] font-mono-num text-slate-400 font-bold">#{idx + 1}</span>
                  <select
                    value={slide.category}
                    onChange={(e) => handleUpdateSlide(slide.id, { category: e.target.value as BannerCategory })}
                    className="px-2 py-1 rounded bg-[#182232] border border-[#243247] text-[11px] font-semibold text-white"
                  >
                    <option value="sponsor">Sponsor</option>
                    <option value="vip">VIP Duyuru</option>
                    <option value="brand">Anlaşmalı Marka</option>
                  </select>
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={slide.enabled}
                      onChange={(e) => handleUpdateSlide(slide.id, { enabled: e.target.checked })}
                      className="accent-emerald-500"
                    />
                    Aktif
                  </label>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <input
                    type="color"
                    value={slide.bgColor}
                    onChange={(e) => handleUpdateSlide(slide.id, { bgColor: e.target.value })}
                    title="Arka Plan Rengi"
                    className="w-6 h-6 rounded border border-[#243247] bg-transparent cursor-pointer"
                  />
                  <input
                    type="color"
                    value={slide.accentColor}
                    onChange={(e) => handleUpdateSlide(slide.id, { accentColor: e.target.value })}
                    title="Vurgu Rengi"
                    className="w-6 h-6 rounded border border-[#243247] bg-transparent cursor-pointer"
                  />
                  {bannerCfg.slides.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleDeleteSlide(slide.id)}
                      title="Panoyu Sil"
                      className="p-1 rounded bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  maxLength={24}
                  value={slide.badge}
                  onChange={(e) => handleUpdateSlide(slide.id, { badge: e.target.value })}
                  placeholder="Etiket (Örn: ANA SPONSOR)"
                  className="px-2.5 py-1.5 rounded-lg bg-[#121A26] border border-[#243247] text-xs text-amber-300 font-bold"
                />
                <input
                  type="text"
                  maxLength={36}
                  value={slide.title}
                  onChange={(e) => handleUpdateSlide(slide.id, { title: e.target.value })}
                  placeholder="Başlık"
                  className="px-2.5 py-1.5 rounded-lg bg-[#121A26] border border-[#243247] text-xs text-white font-bold"
                />
              </div>

              <input
                type="text"
                maxLength={64}
                value={slide.subtitle}
                onChange={(e) => handleUpdateSlide(slide.id, { subtitle: e.target.value })}
                placeholder="Alt açıklama metni"
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#121A26] border border-[#243247] text-xs text-slate-300"
              />

              <input
                type="url"
                value={slide.imageUrl ?? ''}
                onChange={(e) =>
                  handleUpdateSlide(slide.id, { imageUrl: e.target.value.trim() ? e.target.value.trim() : undefined })
                }
                placeholder="Opsiyonel Sponsor Logo / Görsel URL (https://...)"
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#121A26] border border-[#243247] text-[11px] text-slate-400"
              />
            </div>
          ))}
        </div>
      </div>

      {club && onRenameClub && (
        <ClubRenameModal
          open={renameOpen}
          club={club}
          diamonds={diamonds}
          vipActive={vipActive}
          onClose={() => setRenameOpen(false)}
          onConfirmRename={onRenameClub}
        />
      )}
    </div>
  );
};
