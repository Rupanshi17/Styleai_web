export type AppView =
  | 'home'
  | 'wardrobe'
  | 'outfits'
  | 'planner'
  | 'try-on'
  | 'assistant'
  | 'profile';

export type ClothingCategory =
  | 'Top'
  | 'Bottom'
  | 'Dress'
  | 'Outerwear'
  | 'Footwear'
  | 'Accessory';

export type GarmentStatus = 'Ready' | 'In Laundry' | 'Borrowed';

export type BudgetTier =
  | 'Thrift & Mindful'
  | 'Mid-Range'
  | 'Contemporary'
  | 'Luxury';

export type PlanTier = 'Studio Free' | 'Atelier Pro';

export type OutfitFeedback = 'liked' | 'disliked' | 'neutral';

export type NotificationKind =
  | 'weather'
  | 'event'
  | 'laundry'
  | 'suggestion'
  | 'plan';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  city: string;
  topSize?: string;
  bottomSize?: string;
  shoeSize?: string;
  preferredColors?: string[];
  fashionStyles?: string[];
  preferredOccasions?: string[];
  budgetTier: BudgetTier;
  planTier: PlanTier;
  repetitionLimitDays: number;
  theme: 'light' | 'dark';
  notifyDaily: boolean;
  notifyWeather: boolean;
  notifyLaundry: boolean;
  notifyEvents: boolean;
  privacyPublicLookbook: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WardrobeItem {
  id: string;
  ownerId: string;
  name: string;
  category: ClothingCategory;
  color: string;
  secondaryColor?: string;
  pattern: string;
  style: string;
  seasons: string[];
  occasions: string[];
  brand?: string;
  size?: string;
  status: GarmentStatus;
  isFavorite: boolean;
  imageUrl: string;
  imageHash?: string;
  careNotes?: string;
  wearCount: number;
  lastWornDate?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Outfit {
  id: string;
  ownerId: string;
  title: string;
  occasion: string;
  season: string;
  rationale: string;
  colorHarmony?: string;
  weatherTag?: string;
  itemIds: string[];
  feedback: OutfitFeedback;
  saved: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GapSuggestion {
  itemType: string;
  reason: string;
  searchQuery: string;
}

export interface PlannerEvent {
  id: string;
  ownerId: string;
  date: string; // YYYY-MM-DD
  title: string;
  occasion: string;
  outfitId: string;
  reminderEnabled: boolean;
  reminderTime?: string;
  notes?: string;
  worn: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TryOnResult {
  id: string;
  ownerId: string;
  garmentItemId?: string;
  garmentName: string;
  garmentImageUrl: string;
  resultImageUrl: string;
  modelPreset: string;
  studioSetting: string;
  prompt: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatMessage {
  id: string;
  ownerId: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt?: unknown;
}

export interface AppNotification {
  id: string;
  ownerId: string;
  kind: NotificationKind;
  title: string;
  body: string;
  read: boolean;
  actionView?: string;
  createdAt?: unknown;
}

export interface WeatherSnapshot {
  city: string;
  region?: string;
  country?: string;
  temperatureC: number;
  feelsLikeC: number;
  humidity: number;
  windKph: number;
  precipitationMm: number;
  condition: string;
  styleTip: string;
  forecast: Array<{
    date: string;
    minC: number;
    maxC: number;
    condition: string;
    precipProb: number;
  }>;
}
