import {
  Club,
  Formation,
  FormationSlot,
  MarketPlayer,
  Player,
  PlayerAttributes,
  PositionCode,
  PositionGroup,
  TacticPreset,
  TacticPresetId,
} from '../types';

export const LEAGUE_NAME = 'Anadolu Ligi';

export const POSITION_GROUP_MAP: Record<PositionCode, PositionGroup> = {
  KL: 'GK',
  SLB: 'DEF',
  STP: 'DEF',
  SĞB: 'DEF',
  MDO: 'MID',
  MO: 'MID',
  MOO: 'MID',
  SLK: 'FWD',
  SĞK: 'FWD',
  SNT: 'FWD',
};

export const POSITION_BADGE_CLASSES: Record<PositionGroup, string> = {
  GK: 'bg-amber-600 text-white',
  DEF: 'bg-blue-600 text-white',
  MID: 'bg-emerald-600 text-white',
  FWD: 'bg-rose-600 text-white',
};

export const TACTIC_PRESETS: TacticPreset[] = [
  {
    id: 'asiri_hucum',
    name: 'Aşırı Hücum (4-2-4)',
    shortName: 'Aşırı Hücum',
    formation: '4-2-4',
    description: '4 forvetle önde ağır pres, yüksek şut sıklığı ve doğrudan hücum.',
    pressDistance: 0.84,
    attackPush: 0.16,
    defendLine: 0.08,
    shootTendency: 1.38,
    passTendency: 2,
  },
  {
    id: 'hucum',
    name: 'Hücum (4-3-3)',
    shortName: 'Hücum',
    formation: '4-3-3',
    description: 'Kanat bindirmeleri, yüksek topa sahip olma ve agresif pres.',
    pressDistance: 0.72,
    attackPush: 0.1,
    defendLine: 0.04,
    shootTendency: 1.18,
    passTendency: 3,
  },
  {
    id: 'dengeli',
    name: 'Dengeli (4-4-2)',
    shortName: 'Dengeli',
    formation: '4-4-2',
    description: 'Klasik çift forvet dengesi, disiplinli orta saha ve kontrollü pas.',
    pressDistance: 0.56,
    attackPush: 0.03,
    defendLine: 0.0,
    shootTendency: 1.0,
    passTendency: 4,
  },
  {
    id: 'kontra_atak',
    name: 'Kontra Atak (4-2-3-1)',
    shortName: 'Kontra Atak',
    formation: '4-2-3-1',
    description: 'Derinde bekleyip topu kazanınca hızlı paslarla rakip kaleye çıkış.',
    pressDistance: 0.44,
    attackPush: 0.07,
    defendLine: -0.06,
    shootTendency: 1.1,
    passTendency: 2,
  },
  {
    id: 'kati_savunma',
    name: 'Katı Savunma (5-3-2)',
    shortName: 'Katı Savunma',
    formation: '5-3-2',
    description: '5’li savunma bloğu, dar alan markajı ve sabırlı paslaşma.',
    pressDistance: 0.34,
    attackPush: -0.06,
    defendLine: -0.12,
    shootTendency: 0.76,
    passTendency: 5,
  },
];

export const TACTIC_PRESET_MAP: Record<TacticPresetId, TacticPreset> = TACTIC_PRESETS.reduce(
  (acc, preset) => {
    acc[preset.id] = preset;
    return acc;
  },
  {} as Record<TacticPresetId, TacticPreset>
);

export const FORMATIONS: Record<Formation, FormationSlot[]> = {
  '4-2-4': [
    { label: 'KL', group: 'GK', x: 0.06, y: 0.5, tx: 0.5, ty: 0.92 },
    { label: 'SLB', group: 'DEF', x: 0.22, y: 0.16, tx: 0.16, ty: 0.76 },
    { label: 'STP', group: 'DEF', x: 0.18, y: 0.39, tx: 0.39, ty: 0.8 },
    { label: 'STP', group: 'DEF', x: 0.18, y: 0.61, tx: 0.61, ty: 0.8 },
    { label: 'SĞB', group: 'DEF', x: 0.22, y: 0.84, tx: 0.84, ty: 0.76 },
    { label: 'MDO', group: 'MID', x: 0.34, y: 0.36, tx: 0.36, ty: 0.56 },
    { label: 'MO', group: 'MID', x: 0.34, y: 0.64, tx: 0.64, ty: 0.56 },
    { label: 'SLK', group: 'FWD', x: 0.45, y: 0.16, tx: 0.16, ty: 0.26 },
    { label: 'SNT', group: 'FWD', x: 0.47, y: 0.39, tx: 0.39, ty: 0.18 },
    { label: 'SNT', group: 'FWD', x: 0.47, y: 0.61, tx: 0.61, ty: 0.18 },
    { label: 'SĞK', group: 'FWD', x: 0.45, y: 0.84, tx: 0.84, ty: 0.26 },
  ],
  '4-3-3': [
    { label: 'KL', group: 'GK', x: 0.06, y: 0.5, tx: 0.5, ty: 0.92 },
    { label: 'SLB', group: 'DEF', x: 0.2, y: 0.16, tx: 0.16, ty: 0.76 },
    { label: 'STP', group: 'DEF', x: 0.17, y: 0.39, tx: 0.39, ty: 0.8 },
    { label: 'STP', group: 'DEF', x: 0.17, y: 0.61, tx: 0.61, ty: 0.8 },
    { label: 'SĞB', group: 'DEF', x: 0.2, y: 0.84, tx: 0.84, ty: 0.76 },
    { label: 'MDO', group: 'MID', x: 0.29, y: 0.5, tx: 0.5, ty: 0.6 },
    { label: 'MO', group: 'MID', x: 0.35, y: 0.3, tx: 0.3, ty: 0.47 },
    { label: 'MOO', group: 'MID', x: 0.35, y: 0.7, tx: 0.7, ty: 0.47 },
    { label: 'SLK', group: 'FWD', x: 0.44, y: 0.2, tx: 0.2, ty: 0.24 },
    { label: 'SĞK', group: 'FWD', x: 0.44, y: 0.8, tx: 0.8, ty: 0.24 },
    { label: 'SNT', group: 'FWD', x: 0.47, y: 0.5, tx: 0.5, ty: 0.16 },
  ],
  '4-4-2': [
    { label: 'KL', group: 'GK', x: 0.06, y: 0.5, tx: 0.5, ty: 0.92 },
    { label: 'SLB', group: 'DEF', x: 0.2, y: 0.16, tx: 0.16, ty: 0.76 },
    { label: 'STP', group: 'DEF', x: 0.17, y: 0.39, tx: 0.39, ty: 0.8 },
    { label: 'STP', group: 'DEF', x: 0.17, y: 0.61, tx: 0.61, ty: 0.8 },
    { label: 'SĞB', group: 'DEF', x: 0.2, y: 0.84, tx: 0.84, ty: 0.76 },
    { label: 'SLK', group: 'MID', x: 0.34, y: 0.18, tx: 0.18, ty: 0.5 },
    { label: 'MDO', group: 'MID', x: 0.31, y: 0.4, tx: 0.4, ty: 0.54 },
    { label: 'MO', group: 'MID', x: 0.31, y: 0.6, tx: 0.6, ty: 0.54 },
    { label: 'SĞK', group: 'MID', x: 0.34, y: 0.82, tx: 0.82, ty: 0.5 },
    { label: 'SNT', group: 'FWD', x: 0.45, y: 0.38, tx: 0.38, ty: 0.2 },
    { label: 'SNT', group: 'FWD', x: 0.45, y: 0.62, tx: 0.62, ty: 0.2 },
  ],
  '4-2-3-1': [
    { label: 'KL', group: 'GK', x: 0.06, y: 0.5, tx: 0.5, ty: 0.92 },
    { label: 'SLB', group: 'DEF', x: 0.19, y: 0.16, tx: 0.16, ty: 0.76 },
    { label: 'STP', group: 'DEF', x: 0.16, y: 0.39, tx: 0.39, ty: 0.8 },
    { label: 'STP', group: 'DEF', x: 0.16, y: 0.61, tx: 0.61, ty: 0.8 },
    { label: 'SĞB', group: 'DEF', x: 0.19, y: 0.84, tx: 0.84, ty: 0.76 },
    { label: 'MDO', group: 'MID', x: 0.28, y: 0.36, tx: 0.36, ty: 0.59 },
    { label: 'MDO', group: 'MID', x: 0.28, y: 0.64, tx: 0.64, ty: 0.59 },
    { label: 'SLK', group: 'FWD', x: 0.38, y: 0.2, tx: 0.2, ty: 0.37 },
    { label: 'MOO', group: 'MID', x: 0.38, y: 0.5, tx: 0.5, ty: 0.38 },
    { label: 'SĞK', group: 'FWD', x: 0.38, y: 0.8, tx: 0.8, ty: 0.37 },
    { label: 'SNT', group: 'FWD', x: 0.46, y: 0.5, tx: 0.5, ty: 0.17 },
  ],
  '5-3-2': [
    { label: 'KL', group: 'GK', x: 0.055, y: 0.5, tx: 0.5, ty: 0.93 },
    { label: 'SLB', group: 'DEF', x: 0.19, y: 0.12, tx: 0.12, ty: 0.74 },
    { label: 'STP', group: 'DEF', x: 0.145, y: 0.31, tx: 0.31, ty: 0.82 },
    { label: 'STP', group: 'DEF', x: 0.135, y: 0.5, tx: 0.5, ty: 0.84 },
    { label: 'STP', group: 'DEF', x: 0.145, y: 0.69, tx: 0.69, ty: 0.82 },
    { label: 'SĞB', group: 'DEF', x: 0.19, y: 0.88, tx: 0.88, ty: 0.74 },
    { label: 'MDO', group: 'MID', x: 0.28, y: 0.5, tx: 0.5, ty: 0.58 },
    { label: 'MO', group: 'MID', x: 0.31, y: 0.28, tx: 0.28, ty: 0.51 },
    { label: 'MO', group: 'MID', x: 0.31, y: 0.72, tx: 0.72, ty: 0.51 },
    { label: 'SNT', group: 'FWD', x: 0.43, y: 0.38, tx: 0.38, ty: 0.24 },
    { label: 'SNT', group: 'FWD', x: 0.43, y: 0.62, tx: 0.62, ty: 0.24 },
  ],
};

interface ClubSeed {
  id: string;
  name: string;
  shortName: string;
  shortCode: string;
  city: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  crestStyle: Club['crestStyle'];
  budget: number;
  reputation: number;
  stadiumName: string;
  stadiumCapacity: number;
  stadiumLevel: number;
  ticketPrice: number;
  defaultTactic: TacticPresetId;
}

/** 100% original, copyright-free fictional Anadolu Ligi clubs */
export const CLUB_SEEDS: ClubSeed[] = [
  {
    id: 'kizilkaya',
    name: 'Kızılkaya Spor',
    shortName: 'Kızılkaya',
    shortCode: 'KZK',
    city: 'Kuzeykent',
    primaryColor: '#9F1239',
    secondaryColor: '#F59E0B',
    accentColor: '#FDE68A',
    crestStyle: 'halves',
    budget: 28_500_000,
    reputation: 92,
    stadiumName: 'Kızıltepe Arena',
    stadiumCapacity: 51800,
    stadiumLevel: 4,
    ticketPrice: 480,
    defaultTactic: 'hucum',
  },
  {
    id: 'marmarakartali',
    name: 'Marmara Kartalı SK',
    shortName: 'Marmara',
    shortCode: 'MRM',
    city: 'Lodoskent',
    primaryColor: '#1E3A8A',
    secondaryColor: '#38BDF8',
    accentColor: '#BAE6FD',
    crestStyle: 'stripes',
    budget: 27_000_000,
    reputation: 91,
    stadiumName: 'Mavi Rüzgar Stadyumu',
    stadiumCapacity: 48200,
    stadiumLevel: 4,
    ticketPrice: 460,
    defaultTactic: 'asiri_hucum',
  },
  {
    id: 'demirspor',
    name: 'Demiryaka Gücü',
    shortName: 'Demiryaka',
    shortCode: 'DMY',
    city: 'Bakırhisar',
    primaryColor: '#1F2937',
    secondaryColor: '#E5E7EB',
    accentColor: '#10B981',
    crestStyle: 'chevron',
    budget: 19_500_000,
    reputation: 86,
    stadiumName: 'Çelik Vadi Parkı',
    stadiumCapacity: 42600,
    stadiumLevel: 3,
    ticketPrice: 420,
    defaultTactic: 'dengeli',
  },
  {
    id: 'karafirtina',
    name: 'Karafırtına FK',
    shortName: 'Karafırtına',
    shortCode: 'KRF',
    city: 'Dalgaşehir',
    primaryColor: '#0F766E',
    secondaryColor: '#FDE047',
    accentColor: '#99F6E4',
    crestStyle: 'halves',
    budget: 14_500_000,
    reputation: 81,
    stadiumName: 'Poyraz Kıyısı Stadyumu',
    stadiumCapacity: 39400,
    stadiumLevel: 3,
    ticketPrice: 340,
    defaultTactic: 'kontra_atak',
  },
  {
    id: 'torosyildizi',
    name: 'Toros Yıldızı SK',
    shortName: 'Toros Yıldızı',
    shortCode: 'TYZ',
    city: 'Çamlıova',
    primaryColor: '#C2410C',
    secondaryColor: '#0F172A',
    accentColor: '#FDBA74',
    crestStyle: 'diamond',
    budget: 12_000_000,
    reputation: 77,
    stadiumName: 'Sedir Tepesi Stadyumu',
    stadiumCapacity: 24500,
    stadiumLevel: 2,
    ticketPrice: 280,
    defaultTactic: 'dengeli',
  },
  {
    id: 'egepoyraz',
    name: 'Ege Poyrazspor',
    shortName: 'Ege Poyraz',
    shortCode: 'EPZ',
    city: 'Zeytinli',
    primaryColor: '#4F46E5',
    secondaryColor: '#FACC15',
    accentColor: '#C7D2FE',
    crestStyle: 'shield',
    budget: 8_500_000,
    reputation: 71,
    stadiumName: 'Güneş Körfezi Parkı',
    stadiumCapacity: 28900,
    stadiumLevel: 2,
    ticketPrice: 240,
    defaultTactic: 'kontra_atak',
  },
  {
    id: 'bozkirbeyleri',
    name: 'Bozkır Beyleri FK',
    shortName: 'Bozkır Beyleri',
    shortCode: 'BZB',
    city: 'Akbozkır',
    primaryColor: '#15803D',
    secondaryColor: '#F8FAFC',
    accentColor: '#86EFAC',
    crestStyle: 'cross',
    budget: 7_800_000,
    reputation: 69,
    stadiumName: 'Altın Başak Arena',
    stadiumCapacity: 33200,
    stadiumLevel: 2,
    ticketPrice: 220,
    defaultTactic: 'kati_savunma',
  },
  {
    id: 'yesildag',
    name: 'Yeşildağ İdman Yurdu',
    shortName: 'Yeşildağ',
    shortCode: 'YSD',
    city: 'Gürgenköy',
    primaryColor: '#6D28D9',
    secondaryColor: '#E2E8F0',
    accentColor: '#DDD6FE',
    crestStyle: 'stripes',
    budget: 6_500_000,
    reputation: 66,
    stadiumName: 'Çamlık Vadisi Stadyumu',
    stadiumCapacity: 22400,
    stadiumLevel: 2,
    ticketPrice: 190,
    defaultTactic: 'kati_savunma',
  },
  {
    id: 'akdenizgucu',
    name: 'Akdeniz Gücü FK',
    shortName: 'Akdeniz Gücü',
    shortCode: 'AKG',
    city: 'Turkuazkent',
    primaryColor: '#DC2626',
    secondaryColor: '#FFFFFF',
    accentColor: '#FCA5A5',
    crestStyle: 'diamond',
    budget: 11_200_000,
    reputation: 75,
    stadiumName: 'Liman Arenası',
    stadiumCapacity: 31500,
    stadiumLevel: 3,
    ticketPrice: 260,
    defaultTactic: 'hucum',
  },
  {
    id: 'erciyesspor',
    name: 'Erciyes Doruk SK',
    shortName: 'Erciyes',
    shortCode: 'ERC',
    city: 'Buztepe',
    primaryColor: '#B45309',
    secondaryColor: '#FEF3C7',
    accentColor: '#FCD34D',
    crestStyle: 'chevron',
    budget: 9_800_000,
    reputation: 74,
    stadiumName: 'Zirve Stadyumu',
    stadiumCapacity: 30800,
    stadiumLevel: 2,
    ticketPrice: 250,
    defaultTactic: 'dengeli',
  },
  {
    id: 'bakirkent',
    name: 'Bakırkent Yıldızları',
    shortName: 'Bakırkent',
    shortCode: 'BKR',
    city: 'Bakırkent',
    primaryColor: '#7C2D12',
    secondaryColor: '#FDE68A',
    accentColor: '#FDBA74',
    crestStyle: 'shield',
    budget: 9_200_000,
    reputation: 73,
    stadiumName: 'Demirhan Arena',
    stadiumCapacity: 29200,
    stadiumLevel: 2,
    ticketPrice: 240,
    defaultTactic: 'kontra_atak',
  },
  {
    id: 'caykent',
    name: 'Çaykent Martıları',
    shortName: 'Çaykent',
    shortCode: 'CYK',
    city: 'Yağmurkent',
    primaryColor: '#047857',
    secondaryColor: '#1D4ED8',
    accentColor: '#6EE7B7',
    crestStyle: 'stripes',
    budget: 8_200_000,
    reputation: 70,
    stadiumName: 'Zümrüt Kıyı Stadyumu',
    stadiumCapacity: 19800,
    stadiumLevel: 2,
    ticketPrice: 220,
    defaultTactic: 'dengeli',
  },
  {
    id: 'cukurovaspor',
    name: 'Çukurova Şahinleri',
    shortName: 'Çukurova',
    shortCode: 'CKR',
    city: 'Pamukova',
    primaryColor: '#1D4ED8',
    secondaryColor: '#0F172A',
    accentColor: '#93C5FD',
    crestStyle: 'halves',
    budget: 10_500_000,
    reputation: 76,
    stadiumName: 'Güney Rüzgarı Arena',
    stadiumCapacity: 33400,
    stadiumLevel: 3,
    ticketPrice: 270,
    defaultTactic: 'hucum',
  },
  {
    id: 'halicspor',
    name: 'Haliç Rovers SK',
    shortName: 'Haliç',
    shortCode: 'HLC',
    city: 'Surlar',
    primaryColor: '#0369A1',
    secondaryColor: '#F8FAFC',
    accentColor: '#7DD3FC',
    crestStyle: 'cross',
    budget: 8_800_000,
    reputation: 72,
    stadiumName: 'Altın Köprü Parkı',
    stadiumCapacity: 18500,
    stadiumLevel: 2,
    ticketPrice: 230,
    defaultTactic: 'dengeli',
  },
  {
    id: 'defnespor',
    name: 'Defne Vadi FK',
    shortName: 'Defne Vadi',
    shortCode: 'DFN',
    city: 'Defneköy',
    primaryColor: '#881337',
    secondaryColor: '#F1F5F9',
    accentColor: '#FDA4AF',
    crestStyle: 'shield',
    budget: 7_200_000,
    reputation: 68,
    stadiumName: 'Zeytinlik Stadyumu',
    stadiumCapacity: 24000,
    stadiumLevel: 2,
    ticketPrice: 210,
    defaultTactic: 'kati_savunma',
  },
  {
    id: 'altinboynuz',
    name: 'Altınboynuz İdman',
    shortName: 'Altınboynuz',
    shortCode: 'ATB',
    city: 'Pera',
    primaryColor: '#4338CA',
    secondaryColor: '#FBBF24',
    accentColor: '#A5B4FC',
    crestStyle: 'diamond',
    budget: 13_400_000,
    reputation: 79,
    stadiumName: 'Kubbe Stadyumu',
    stadiumCapacity: 26800,
    stadiumLevel: 3,
    ticketPrice: 310,
    defaultTactic: 'kontra_atak',
  },
  {
    id: 'korfezspor',
    name: 'Körfez Fırtınası',
    shortName: 'Körfez',
    shortCode: 'KRFZ',
    city: 'Gündoğdu',
    primaryColor: '#0E7490',
    secondaryColor: '#FDE047',
    accentColor: '#67E8F9',
    crestStyle: 'chevron',
    budget: 6_200_000,
    reputation: 65,
    stadiumName: 'Yarımada Arena',
    stadiumCapacity: 17600,
    stadiumLevel: 1,
    ticketPrice: 185,
    defaultTactic: 'kati_savunma',
  },
  {
    id: 'anadolugucu',
    name: 'Anadolu Çelik FK',
    shortName: 'Anadolu Çelik',
    shortCode: 'ACL',
    city: 'Taşova',
    primaryColor: '#991B1B',
    secondaryColor: '#E2E8F0',
    accentColor: '#FCA5A5',
    crestStyle: 'stripes',
    budget: 7_400_000,
    reputation: 69,
    stadiumName: 'Yayla Stadyumu',
    stadiumCapacity: 25600,
    stadiumLevel: 2,
    ticketPrice: 215,
    defaultTactic: 'kontra_atak',
  },
];

/** Mapping from legacy real-club IDs so older localStorage saves migrate seamlessly to copyright-free clubs */
export const LEGACY_CLUB_ID_MAP: Record<string, string> = {
  galatasaray: 'kizilkaya',
  fenerbahce: 'marmarakartali',
  besiktas: 'demirspor',
  trabzonspor: 'karafirtina',
  basaksehir: 'torosyildizi',
  samsunspor: 'egepoyraz',
  goztepe: 'bozkirbeyleri',
  konyaspor: 'yesildag',
};

/** Entirely fictional Turkish first & last names */
const FICTIONAL_FIRST_NAMES = [
  'Alparslan', 'Bora', 'Cihangir', 'Demirhan', 'Ertuğ', 'Ferman', 'Gökhan', 'Haluk',
  'Ilgaz', 'Kıvanç', 'Levent', 'Miran', 'Noyan', 'Oktay', 'Pekin', 'Rafet',
  'Sarp', 'Taner', 'Umutcan', 'Volkan', 'Yalın', 'Zafer', 'Atabey', 'Barkın',
  'Çağlar', 'Doruk', 'Eymen', 'Göktürk', 'İnanç', 'Kartal', 'Mertcan', 'Orçun',
  'Pars', 'Rüzgar', 'Seyhan', 'Tuğrul', 'Uygar', 'Yaman', 'Aras', 'Bilgehan',
  'Cenkay', 'Dinçer', 'Erkin', 'Ferhat', 'Güney', 'İlker', 'Koral', 'Nadir',
];

const FICTIONAL_LAST_NAMES = [
  'Akbay', 'Boztepe', 'Çınarlı', 'Dağdelen', 'Erentürk', 'Fırtına', 'Gündoğan', 'Hisarlı',
  'Işıklar', 'Karadağ', 'Kıyıboyu', 'Maviş', 'Ormancı', 'Pala', 'Rüzgarlı', 'Sancak',
  'Taşkent', 'Ulucan', 'Vardar', 'Yelken', 'Zeytinli', 'Altınok', 'Başaran', 'Cebeci',
  'Demirören', 'Ersoy', 'Gökbayrak', 'Harman', 'İnal', 'Kızıltaş', 'Kuzeyli', 'Öztürk',
  'Poyraz', 'Sağlam', 'Tuncer', 'Uzun', 'Yağmur', 'Akarsu', 'Bayındır', 'Çeltik',
];

/** Entirely fictional international names */
const FICTIONAL_FOREIGN_NAMES: Array<{ first: string; last: string; nat: string }> = [
  { first: 'Caio', last: 'Bandeira', nat: 'Brezilya' },
  { first: 'Renato', last: 'Alvarez', nat: 'Arjantin' },
  { first: 'Chinedu', last: 'Bello', nat: 'Nijerya' },
  { first: 'Davor', last: 'Horvat', nat: 'Hırvatistan' },
  { first: 'Lamine', last: 'Sarr', nat: 'Senegal' },
  { first: 'Tiago', last: 'Ferreira', nat: 'Portekiz' },
  { first: 'Milan', last: 'Radović', nat: 'Karadağ' },
  { first: 'Jaromír', last: 'Novák', nat: 'Çekya' },
  { first: 'Henrik', last: 'Lindholm', nat: 'İsveç' },
  { first: 'Alvaro', last: 'Cuesta', nat: 'İspanya' },
  { first: 'Bilal', last: 'Benali', nat: 'Fas' },
  { first: 'Jakub', last: 'Baláž', nat: 'Slovakya' },
  { first: 'Bartek', last: 'Kowalski', nat: 'Polonya' },
  { first: 'Camilo', last: 'Orozco', nat: 'Kolombiya' },
  { first: 'Lukas', last: 'Bauer', nat: 'İsviçre' },
  { first: 'Mikkel', last: 'Solberg', nat: 'Norveç' },
  { first: 'Facundo', last: 'Núñez', nat: 'Uruguay' },
  { first: 'Théo', last: 'Marchand', nat: 'Fransa' },
  { first: 'Levan', last: 'Beridze', nat: 'Gürcistan' },
  { first: 'Ognjen', last: 'Marković', nat: 'Sırbistan' },
  { first: 'Kwame', last: 'Mensah', nat: 'Gana' },
  { first: 'Ignacio', last: 'Ferreyra', nat: 'Arjantin' },
  { first: 'Jonas', last: 'Krämer', nat: 'Almanya' },
  { first: 'Matteo', last: 'Bellini', nat: 'İtalya' },
  { first: 'Karim', last: 'Haddad', nat: 'Cezayir' },
  { first: 'Fabian', last: 'Gruber', nat: 'Avusturya' },
  { first: 'Radim', last: 'Dvořák', nat: 'Çekya' },
  { first: 'Vlad', last: 'Ionescu', nat: 'Romanya' },
  { first: 'Bram', last: 'De Vries', nat: 'Belçika' },
  { first: 'Felipe', last: 'Nogueira', nat: 'Brezilya' },
];

/** Entirely fictional origin clubs for transfer market players */
const FICTIONAL_EXTERNAL_CLUBS = [
  'Kuzey Yıldızı FK', 'Mavi Liman SK', 'Sarı Çayır Gücü', 'Atlas Kıyıspor',
  'Kıyıboyu Akademi', 'Fırtına Limanı', 'Bakırtepe SK', 'Gümüşova Spor',
  'Yüksekova Birliği', 'Dalgakıran FK', 'Kızılkule SC', 'Çamlıca Gücü',
  'Boreal Liman', 'Vadi Spor', 'Palmiye Kıyı', 'Rüzgar Gülü FK',
  'Kartal Yuvası', 'Mermerkent SK', 'Yıldıztepe FK', 'Demirköprü Spor',
  'Altınköprü FK', 'Aktepe İdman',
];

let uidCounter = 1;
export function nextId(prefix: string): string {
  uidCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${uidCounter}`;
}

export function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function calculateMarketValue(rating: number, age: number): number {
  const base = Math.pow(Math.max(50, rating) - 48, 2.35) * 4200;
  const ageFactor =
    age <= 20 ? 1.45 : age <= 24 ? 1.25 : age <= 28 ? 1.0 : age <= 31 ? 0.68 : 0.42;
  const raw = Math.round((base * ageFactor) / 50000) * 50000;
  return Math.max(250_000, raw);
}

export function calculateWage(rating: number): number {
  return Math.max(40_000, Math.round((Math.pow(rating - 50, 1.9) * 520) / 10000) * 10000);
}

export function generateFictionalName(
  usedNames: Set<string>,
  forceTurkish = false
): { name: string; nationality: string } {
  for (let attempt = 0; attempt < 25; attempt++) {
    const useForeign = !forceTurkish && Math.random() < 0.34;
    let name: string;
    let nationality: string;
    if (useForeign) {
      const f = pick(FICTIONAL_FOREIGN_NAMES);
      name = `${f.first} ${f.last}`;
      nationality = f.nat;
    } else {
      name = `${pick(FICTIONAL_FIRST_NAMES)} ${pick(FICTIONAL_LAST_NAMES)}`;
      nationality = 'Türkiye';
    }
    if (!usedNames.has(name)) {
      usedNames.add(name);
      return { name, nationality };
    }
  }
  const fallback = `${pick(FICTIONAL_FIRST_NAMES)} ${pick(FICTIONAL_LAST_NAMES)} ${randInt(2, 9)}`;
  usedNames.add(fallback);
  return { name: fallback, nationality: 'Türkiye' };
}

export function getRandomExternalClub(): string {
  return pick(FICTIONAL_EXTERNAL_CLUBS);
}

const BENCH_POSITIONS: PositionCode[] = [
  'KL', 'STP', 'SLB', 'SĞB', 'MDO', 'MO', 'MOO', 'SLK', 'SNT',
];

export function createRegenPlayer(
  position: PositionCode,
  usedNames: Set<string>,
  minRating = 59,
  maxRating = 67,
  shirtNumber = 31
): Player {
  const { name, nationality } = generateFictionalName(usedNames, true);
  const rating = randInt(minRating, maxRating);
  const potential = Math.min(94, rating + randInt(16, 26));
  const marketValue = calculateMarketValue(rating, 17);
  return {
    id: nextId('plr'),
    name,
    age: 17,
    nationality,
    position,
    group: POSITION_GROUP_MAP[position],
    shirtNumber,
    rating,
    potential,
    fitness: 100,
    form: randInt(68, 82),
    morale: 85,
    marketValue,
    wage: calculateWage(rating),
    contractYears: 4,
    isStarter: false,
    slotIndex: null,
    goals: 0,
    assists: 0,
    yellowCards: 0,
    devProgress: randInt(10, 40),
    isRegen: true,
  };
}

export function createMarketRegen(usedNames: Set<string>): MarketPlayer {
  const positions: PositionCode[] = ['KL', 'STP', 'SLB', 'SĞB', 'MDO', 'MO', 'MOO', 'SLK', 'SĞK', 'SNT'];
  const position = pick(positions);
  const { name, nationality } = generateFictionalName(usedNames, Math.random() < 0.65);
  const rating = randInt(60, 68);
  const potential = Math.min(95, rating + randInt(18, 25));
  return {
    id: nextId('mkt'),
    name,
    age: 17,
    nationality,
    position,
    group: POSITION_GROUP_MAP[position],
    rating,
    potential,
    askingPrice: Math.round((calculateMarketValue(rating, 17) * 1.15) / 50000) * 50000,
    wage: calculateWage(rating),
    contractYears: 4,
    originClub: `${pick(FICTIONAL_EXTERNAL_CLUBS)} U19`,
    isRegen: true,
    bid: null,
  };
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Generates consistent, realistic 6 core attributes (Hız, Şut, Pas, Top Sürme, Defans, Fizik)
 * tailored to position group, rating, and age. Works both on new players and legacy saves.
 */
export function computePlayerAttributes(
  seedKey: string,
  rating: number,
  group: PositionGroup,
  age: number,
  existing?: PlayerAttributes
): PlayerAttributes {
  if (existing) return existing;
  const h = hashString(seedKey);
  const jitter = (offset: number, span = 9) => ((h >> (offset * 3)) % (span * 2 + 1)) - span;
  const agePaceMod = age <= 22 ? 4 : age <= 26 ? 2 : age >= 31 ? -7 : 0;
  const agePhysMod = age >= 31 ? -4 : age <= 20 ? -2 : 2;
  const clamp = (v: number) => Math.max(32, Math.min(99, Math.round(v)));

  if (group === 'GK') {
    return {
      pace: clamp(rating - 22 + jitter(1, 5) + agePaceMod),
      shooting: clamp(rating - 34 + jitter(2, 5)),
      passing: clamp(rating - 10 + jitter(3, 7)),
      dribbling: clamp(rating - 24 + jitter(4, 6)),
      defending: clamp(rating + 2 + jitter(5, 6)),
      physical: clamp(rating - 3 + jitter(6, 6) + agePhysMod),
    };
  }
  if (group === 'DEF') {
    return {
      pace: clamp(rating - 4 + jitter(1, 8) + agePaceMod),
      shooting: clamp(rating - 20 + jitter(2, 7)),
      passing: clamp(rating - 8 + jitter(3, 8)),
      dribbling: clamp(rating - 12 + jitter(4, 8)),
      defending: clamp(rating + 4 + jitter(5, 5)),
      physical: clamp(rating + 3 + jitter(6, 6) + agePhysMod),
    };
  }
  if (group === 'MID') {
    return {
      pace: clamp(rating - 2 + jitter(1, 7) + agePaceMod),
      shooting: clamp(rating - 6 + jitter(2, 8)),
      passing: clamp(rating + 4 + jitter(3, 5)),
      dribbling: clamp(rating + 2 + jitter(4, 6)),
      defending: clamp(rating - 8 + jitter(5, 9)),
      physical: clamp(rating - 3 + jitter(6, 7) + agePhysMod),
    };
  }
  // FWD
  return {
    pace: clamp(rating + 3 + jitter(1, 6) + agePaceMod),
    shooting: clamp(rating + 4 + jitter(2, 5)),
    passing: clamp(rating - 6 + jitter(3, 7)),
    dribbling: clamp(rating + 2 + jitter(4, 6)),
    defending: clamp(rating - 28 + jitter(5, 8)),
    physical: clamp(rating - 1 + jitter(6, 7) + agePhysMod),
  };
}

export function generateClubSquad(
  reputation: number,
  formation: Formation,
  usedNames: Set<string>
): Player[] {
  const baseRating = Math.round(62 + (reputation - 60) * 0.56);
  const slots = FORMATIONS[formation];
  const usedNumbers = new Set<number>();

  const pickNumber = (pos: PositionCode, isStarter: boolean): number => {
    const preferred =
      pos === 'KL'
        ? isStarter
          ? [1]
          : [12, 23, 30, 34]
        : pos === 'SLB'
          ? [3, 6, 13, 19, 25]
          : pos === 'STP'
            ? [4, 5, 14, 15, 22, 24]
            : pos === 'SĞB'
              ? [2, 16, 21, 26]
              : pos === 'MDO'
                ? [6, 5, 16, 28]
                : pos === 'MO'
                  ? [8, 18, 20, 27]
                  : pos === 'MOO'
                    ? [10, 20, 14, 33]
                    : pos === 'SLK'
                      ? [7, 11, 17, 29]
                      : pos === 'SĞK'
                        ? [11, 7, 17, 27]
                        : [9, 19, 29, 45];
    for (const n of preferred) {
      if (!usedNumbers.has(n)) {
        usedNumbers.add(n);
        return n;
      }
    }
    for (let n = 2; n <= 99; n++) {
      if (!usedNumbers.has(n)) {
        usedNumbers.add(n);
        return n;
      }
    }
    return 99;
  };

  const starters: Player[] = slots.map((slot, idx) => {
    const { name, nationality } = generateFictionalName(usedNames);
    const age = randInt(20, 32);
    const rating = Math.max(62, Math.min(89, baseRating + randInt(-3, 5)));
    const potential = Math.max(rating, Math.min(93, rating + (age < 24 ? randInt(5, 13) : randInt(0, 4))));
    const id = nextId('plr');
    return {
      id,
      name,
      age,
      nationality,
      position: slot.label,
      group: slot.group,
      shirtNumber: pickNumber(slot.label, true),
      rating,
      potential,
      fitness: randInt(91, 100),
      form: randInt(68, 86),
      morale: randInt(72, 92),
      marketValue: calculateMarketValue(rating, age),
      wage: calculateWage(rating),
      contractYears: randInt(1, 5),
      isStarter: true,
      slotIndex: idx,
      goals: 0,
      assists: 0,
      yellowCards: 0,
      devProgress: randInt(5, 45),
      attributes: computePlayerAttributes(`${name}_${slot.label}`, rating, slot.group, age),
    };
  });

  const bench: Player[] = BENCH_POSITIONS.map((pos) => {
    const { name, nationality } = generateFictionalName(usedNames);
    const isYoung = Math.random() < 0.38;
    const age = isYoung ? randInt(17, 21) : randInt(22, 33);
    const rating = Math.max(58, Math.min(82, baseRating + randInt(-9, -1)));
    const potential = Math.max(rating, Math.min(91, rating + (isYoung ? randInt(10, 20) : randInt(1, 5))));
    const group = POSITION_GROUP_MAP[pos];
    return {
      id: nextId('plr'),
      name,
      age,
      nationality,
      position: pos,
      group,
      shirtNumber: pickNumber(pos, false),
      rating,
      potential,
      fitness: randInt(90, 100),
      form: randInt(62, 78),
      morale: randInt(65, 86),
      marketValue: calculateMarketValue(rating, age),
      wage: calculateWage(rating),
      contractYears: randInt(1, 5),
      isStarter: false,
      slotIndex: null,
      goals: 0,
      assists: 0,
      yellowCards: 0,
      devProgress: randInt(5, 40),
      attributes: computePlayerAttributes(`${name}_${pos}`, rating, group, age),
    };
  });

  return [...starters, ...bench];
}

const FICTIONAL_SPONSORS = [
  'Anadolu Enerji',
  'Marmara Telekom',
  'Kuzey Finans',
  'Bozkır Lojistik',
  'Poyraz Otomotiv',
  'Yıldız Tekstil',
  'Çelik Yapı',
  'Ege Denizcilik',
  'Turkuaz Sigorta',
  'Zirve İnşaat',
  'Bakır Holding',
  'Zümrüt Gıda',
];

export function createClubFromSeed(seed: ClubSeed, idx: number, usedNames: Set<string>): Club {
  const preset = TACTIC_PRESET_MAP[seed.defaultTactic];
  const baseFacility = seed.reputation >= 85 ? 3 : seed.reputation >= 74 ? 2 : 1;
  const sponsorWeekly = Math.round((seed.reputation * 5200) / 10000) * 10000;
  return {
    id: seed.id,
    name: seed.name,
    shortName: seed.shortName,
    shortCode: seed.shortCode,
    city: seed.city,
    primaryColor: seed.primaryColor,
    secondaryColor: seed.secondaryColor,
    accentColor: seed.accentColor,
    crestStyle: seed.crestStyle,
    budget: seed.budget,
    reputation: seed.reputation,
    stadiumName: seed.stadiumName,
    stadiumCapacity: seed.stadiumCapacity,
    stadiumLevel: seed.stadiumLevel,
    ticketPrice: seed.ticketPrice,
    formation: preset.formation,
    tacticPreset: seed.defaultTactic,
    customPositions: {},
    players: generateClubSquad(seed.reputation, preset.formation, usedNames),
    academyLevel: baseFacility,
    medicalLevel: baseFacility,
    trainingLevel: baseFacility,
    sponsorName: FICTIONAL_SPONSORS[idx % FICTIONAL_SPONSORS.length],
    sponsorWeekly,
    winStreak: 0,
  };
}

export function createInitialClubs(): Club[] {
  const usedNames = new Set<string>();
  return CLUB_SEEDS.map((seed, idx) => createClubFromSeed(seed, idx, usedNames));
}

export function generateMarketPlayer(existingNames: Set<string>): MarketPlayer {
  const positions: PositionCode[] = [
    'KL', 'STP', 'STP', 'SLB', 'SĞB', 'MDO', 'MO', 'MOO', 'SLK', 'SĞK', 'SNT', 'SNT',
  ];
  const position = pick(positions);
  const { name, nationality } = generateFictionalName(existingNames, Math.random() < 0.42);
  const isWonderkid = Math.random() < 0.22;
  const age = isWonderkid ? randInt(17, 20) : randInt(21, 31);
  const rating = isWonderkid ? randInt(63, 73) : randInt(67, 84);
  const potential = Math.max(rating, Math.min(94, rating + (isWonderkid ? randInt(12, 22) : randInt(1, 6))));
  const baseVal = calculateMarketValue(rating, age);
  const askingPrice = Math.round((baseVal * (0.95 + Math.random() * 0.35)) / 50000) * 50000;

  const group = POSITION_GROUP_MAP[position];
  return {
    id: nextId('mkt'),
    name,
    age,
    nationality,
    position,
    group,
    rating,
    potential,
    askingPrice: Math.max(400_000, askingPrice),
    wage: calculateWage(rating),
    contractYears: randInt(2, 4),
    originClub: pick(FICTIONAL_EXTERNAL_CLUBS),
    isRegen: age === 17,
    attributes: computePlayerAttributes(`${name}_${position}`, rating, group, age),
    bid: null,
  };
}

export function generateMarketPlayers(count: number, clubs: Club[]): MarketPlayer[] {
  const usedNames = new Set<string>();
  clubs.forEach((c) => c.players.forEach((p) => usedNames.add(p.name)));
  const list: MarketPlayer[] = [];
  for (let i = 0; i < count; i++) {
    list.push(generateMarketPlayer(usedNames));
  }
  return list;
}

/**
 * Refreshes the transfer market while STRICTLY preserving players who have active bids.
 */
export function refreshMarketPreservingBids(
  currentMarket: MarketPlayer[],
  clubs: Club[],
  targetCount = 15
): { updated: MarketPlayer[]; keptCount: number; refreshedCount: number } {
  const protectedPlayers = currentMarket.filter((mp) => mp.bid !== null && mp.bid.status === 'negotiating');
  const usedNames = new Set<string>();
  clubs.forEach((c) => c.players.forEach((p) => usedNames.add(p.name)));
  protectedPlayers.forEach((p) => usedNames.add(p.name));

  const newPlayers: MarketPlayer[] = [...protectedPlayers];
  let refreshedCount = 0;
  let guard = 0;
  const maxIter = Math.max(20, targetCount * 3);
  while (newPlayers.length < targetCount && guard < maxIter) {
    guard += 1;
    newPlayers.push(generateMarketPlayer(usedNames));
    refreshedCount += 1;
  }

  return {
    updated: newPlayers,
    keptCount: protectedPlayers.length,
    refreshedCount,
  };
}
