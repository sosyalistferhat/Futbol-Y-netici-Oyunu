// Configurable rotating digital banner system for upper stadium stand corners.
// Editable via Account & Settings ("Yönetim Paneli / Ayarlar") and persisted locally.

export type BannerCategory = 'sponsor' | 'vip' | 'brand';

export interface StadiumBannerSlide {
  id: string;
  category: BannerCategory;
  badge: string;
  title: string;
  subtitle: string;
  bgColor: string;
  accentColor: string;
  textColor: string;
  imageUrl?: string;
  enabled: boolean;
}

export interface StadiumBannerConfig {
  rotationSeconds: number;
  slides: StadiumBannerSlide[];
}

const STORAGE_KEY = 'mk_stadium_corner_banners_v1';
export const STADIUM_BANNERS_UPDATED_EVENT = 'mk-stadium-banners-updated';

export const DEFAULT_STADIUM_BANNER_CONFIG: StadiumBannerConfig = {
  rotationSeconds: 6,
  slides: [
    {
      id: 'vip_club',
      category: 'vip',
      badge: 'VIP DUYURU',
      title: 'VIP MENAJER KULÜBÜ',
      subtitle: 'Haftalık Ücretsiz 80+ Elit Scout · +%20 Gelişim',
      bgColor: '#064E3B',
      accentColor: '#FACC15',
      textColor: '#FFFFFF',
      enabled: true,
    },
    {
      id: 'sponsor_atlas',
      category: 'sponsor',
      badge: 'ANA SPONSOR',
      title: 'ATLAS SPOR GİYİM',
      subtitle: 'Resmi Forma, Krampon & Antrenman Ekipmanları',
      bgColor: '#0F172A',
      accentColor: '#38BDF8',
      textColor: '#F8FAFC',
      enabled: true,
    },
    {
      id: 'brand_bank',
      category: 'brand',
      badge: 'ANLAŞMALI MARKA',
      title: 'ANADOLU SPOR BANK',
      subtitle: 'Kulüp Finansmanı & Tribün Kart Avantajları',
      bgColor: '#1E1B4B',
      accentColor: '#34D399',
      textColor: '#FFFFFF',
      enabled: true,
    },
    {
      id: 'brand_energy',
      category: 'brand',
      badge: 'RESMİ İÇECEK',
      title: 'VİTALİS İZOTONİK',
      subtitle: '90 Dakika Maksimum Kondisyon Desteği',
      bgColor: '#3F1D0B',
      accentColor: '#FB923C',
      textColor: '#FFF7ED',
      enabled: true,
    },
    {
      id: 'vip_rewards',
      category: 'vip',
      badge: 'VIP & ÖDÜL',
      title: 'ELMAS & HAZİNE MERKEZİ',
      subtitle: 'Mağaza & Ödüllü Video ile Anında Takviye',
      bgColor: '#172554',
      accentColor: '#FBBF24',
      textColor: '#FFFFFF',
      enabled: true,
    },
  ],
};

function cloneDefaults(): StadiumBannerConfig {
  return {
    rotationSeconds: DEFAULT_STADIUM_BANNER_CONFIG.rotationSeconds,
    slides: DEFAULT_STADIUM_BANNER_CONFIG.slides.map((s) => ({ ...s })),
  };
}

export function loadStadiumBannerConfig(): StadiumBannerConfig {
  if (typeof window === 'undefined') return cloneDefaults();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return cloneDefaults();
    const parsed = JSON.parse(raw) as Partial<StadiumBannerConfig>;
    const slides = Array.isArray(parsed.slides) && parsed.slides.length > 0
      ? parsed.slides.map((s, idx) => ({
          id: typeof s.id === 'string' && s.id ? s.id : `slide_${idx}`,
          category: (s.category === 'vip' || s.category === 'brand' || s.category === 'sponsor'
            ? s.category
            : 'sponsor') as BannerCategory,
          badge: typeof s.badge === 'string' && s.badge.trim() ? s.badge.trim() : 'SPONSOR',
          title: typeof s.title === 'string' && s.title.trim() ? s.title.trim() : 'KULÜP SPONSORU',
          subtitle: typeof s.subtitle === 'string' ? s.subtitle.trim() : '',
          bgColor: typeof s.bgColor === 'string' && s.bgColor.startsWith('#') ? s.bgColor : '#0F172A',
          accentColor:
            typeof s.accentColor === 'string' && s.accentColor.startsWith('#') ? s.accentColor : '#FACC15',
          textColor: typeof s.textColor === 'string' && s.textColor.startsWith('#') ? s.textColor : '#FFFFFF',
          imageUrl: typeof s.imageUrl === 'string' && s.imageUrl.trim() ? s.imageUrl.trim() : undefined,
          enabled: s.enabled !== false,
        }))
      : cloneDefaults().slides;

    const rotationSeconds =
      typeof parsed.rotationSeconds === 'number' && Number.isFinite(parsed.rotationSeconds)
        ? Math.max(3, Math.min(20, Math.round(parsed.rotationSeconds)))
        : 6;
    return { rotationSeconds, slides };
  } catch {
    return cloneDefaults();
  }
}

export function saveStadiumBannerConfig(config: StadiumBannerConfig): void {
  if (typeof window === 'undefined') return;
  try {
    const normalized: StadiumBannerConfig = {
      rotationSeconds: Math.max(3, Math.min(20, Math.round(config.rotationSeconds || 6))),
      slides: config.slides.length > 0 ? config.slides : cloneDefaults().slides,
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    window.dispatchEvent(new CustomEvent(STADIUM_BANNERS_UPDATED_EVENT, { detail: normalized }));
  } catch {
    // ignore storage quota errors
  }
}

export function getActiveBannerSlides(config?: StadiumBannerConfig): StadiumBannerSlide[] {
  const cfg = config ?? loadStadiumBannerConfig();
  const active = cfg.slides.filter((s) => s.enabled);
  return active.length > 0 ? active : DEFAULT_STADIUM_BANNER_CONFIG.slides;
}
