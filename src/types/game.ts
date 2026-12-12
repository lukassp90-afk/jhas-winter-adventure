export type GamePhase = 'title' | 'creator' | 'village' | 'cablecar' | 'skiing' | 'lodge';

export type ShopId = 'alpine-couture' | 'peak-optics' | 'glacier-lab' | 'cafe';

export type HairStyleId =
  | 'box-braids'
  | 'sleek-bun'
  | 'sleek-straight'
  | 'high-braid-bun'
  | 'soft-waves';

export type HairColorId = 'espresso' | 'honey-ombre' | 'dark-chocolate' | 'chestnut-glow';

export type CasualTopId =
  | 'sky-cable-knit'
  | 'vienna-shearling'
  | 'espresso-scoop'
  | 'city-puffer'
  | 'sage-overshirt';

export type CasualBottomId = 'black-flare' | 'indigo-denim' | 'olive-wide' | 'cream-knit';

export type CasualAccessoryId = 'none' | 'glasses' | 'sunglasses' | 'colon-cap' | 'knit-scarf';

export type CasualShoeId = 'white-runners' | 'black-trainers' | 'shearling-boots';

export type PoseId = 'idle' | 'wave' | 'model' | 'ski-ready' | 'celebrate';

export type MusicStation = 'latin-alpine' | 'alpine-xmas' | 'off';

export interface AppearanceConfig {
  hairStyle: HairStyleId;
  hairColor: HairColorId;
  casualTop: CasualTopId;
  casualBottom: CasualBottomId;
  casualAccessory: CasualAccessoryId;
  casualShoe: CasualShoeId;
  goldHoops: boolean;
}

export interface SkiGearSelection {
  jacketId: string | null;
  pantsId: string | null;
  glovesId: string | null;
  helmetId: string | null;
  gogglesId: string | null;
  skisId: string | null;
  skisMode: 'buy' | 'rent' | null;
  bootsId: string | null;
  bootsMode: 'buy' | 'rent' | null;
}

export interface CatalogItemBase {
  id: string;
  brand: string;
  model: string;
  collection: string;
  colorName: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  price: number;
  rentPrice?: number;
  specs: string;
  finish?: 'matte' | 'glossy' | 'metallic' | 'quilted';
  pattern?: 'solid' | 'colorblock' | 'stripe' | 'chevron' | 'floral';
  stats?: {
    speed: number;
    carve: number;
    comfort: number;
  };
}

export interface CafeItem {
  id: string;
  name: string;
  subtitle: string;
  price: number;
  warmthGain: number;
  moodGain: number;
  cupColor: string;
  liquidColor: string;
  isGlass?: boolean;
  emoji: string;
}

export interface FloatingFeedback {
  id: number;
  text: string;
  tone: 'money' | 'mood' | 'warmth' | 'simlish' | 'bonus';
}

export interface SkiRunStats {
  score: number;
  timeSeconds: number;
  gatesCleared: number;
  totalGates: number;
  starsCollected: number;
  maxSpeedKmh: number;
  tricksLanded: number;
  bestCombo: number;
}

export interface SkiLiveTelemetry {
  speedKmh: number;
  score: number;
  combo: number;
  distanceRemaining: number;
  progress: number;
  callout: string | null;
  calloutId: number;
  airborne: boolean;
}
