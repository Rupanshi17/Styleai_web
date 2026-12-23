import type { ClothingCategory, GarmentStatus } from '../types.ts';

export const STUDIO_ASSETS = {
  heroEditorial: '/src/assets/images/hero_olive_editorial_1798043742331.jpg',
  tryOnSample: '/src/assets/images/tryon_studio_dress_1798043742480.jpg',
  creamBlazer: '/src/assets/images/garment_cream_blazer_1798043743556.jpg',
  oliveTrousers: '/src/assets/images/garment_olive_trousers_1798043744058.jpg',
  silkDress: '/src/assets/images/garment_silk_dress_1798043743574.jpg',
  leatherLoafers: '/src/assets/images/garment_leather_loafers_1798043744210.jpg',
} as const;

export interface StarterGarment {
  name: string;
  category: ClothingCategory;
  color: string;
  secondaryColor?: string;
  pattern: string;
  style: string;
  seasons: string[];
  occasions: string[];
  brand: string;
  size: string;
  status: GarmentStatus;
  isFavorite: boolean;
  imageUrl: string;
  imageHash: string;
  careNotes: string;
}

export const STARTER_CAPSULE: StarterGarment[] = [
  {
    name: 'Single-Breasted Ivory Wool Blazer',
    category: 'Outerwear',
    color: 'Ivory',
    secondaryColor: 'Tortoiseshell',
    pattern: 'Solid',
    style: 'Tailored Minimalist',
    seasons: ['Spring', 'Autumn', 'Winter'],
    occasions: ['Work', 'Dinner', 'Smart Casual'],
    brand: 'Studio Archive',
    size: 'M',
    status: 'Ready',
    isFavorite: true,
    imageUrl: STUDIO_ASSETS.creamBlazer,
    imageHash: 'starter-ivory-blazer',
    careNotes: 'Dry clean only; steam lightly after wear.',
  },
  {
    name: 'Pleated Dark Olive Wide-Leg Trousers',
    category: 'Bottom',
    color: 'Olive',
    secondaryColor: 'Moss',
    pattern: 'Solid',
    style: 'Architectural',
    seasons: ['Spring', 'Summer', 'Autumn'],
    occasions: ['Work', 'Smart Casual', 'Gallery'],
    brand: 'Studio Archive',
    size: 'M',
    status: 'Ready',
    isFavorite: true,
    imageUrl: STUDIO_ASSETS.oliveTrousers,
    imageHash: 'starter-olive-trousers',
    careNotes: 'Cold gentle wash or dry clean; hang by waist.',
  },
  {
    name: 'Bias-Cut Champagne Silk Slip Dress',
    category: 'Dress',
    color: 'Champagne',
    secondaryColor: 'Sand',
    pattern: 'Solid',
    style: 'Refined Evening',
    seasons: ['Spring', 'Summer', 'Autumn'],
    occasions: ['Dinner', 'Event', 'Weekend'],
    brand: 'Studio Archive',
    size: 'S',
    status: 'Ready',
    isFavorite: true,
    imageUrl: STUDIO_ASSETS.silkDress,
    imageHash: 'starter-champagne-slip',
    careNotes: 'Hand wash cold with silk soap; lay flat in shade.',
  },
  {
    name: 'Espresso Leather Penny Loafers',
    category: 'Footwear',
    color: 'Espresso',
    secondaryColor: 'Brass',
    pattern: 'Solid',
    style: 'Classic',
    seasons: ['Spring', 'Autumn', 'Winter'],
    occasions: ['Work', 'Smart Casual', 'Travel'],
    brand: 'Studio Archive',
    size: '39',
    status: 'Ready',
    isFavorite: false,
    imageUrl: STUDIO_ASSETS.leatherLoafers,
    imageHash: 'starter-espresso-loafers',
    careNotes: 'Use cedar shoe trees; condition quarterly.',
  },
  {
    name: 'Draped Olive Linen Midi Dress',
    category: 'Dress',
    color: 'Olive',
    pattern: 'Solid',
    style: 'Editorial Resort',
    seasons: ['Spring', 'Summer'],
    occasions: ['Weekend', 'Dinner', 'Travel'],
    brand: 'Studio Archive',
    size: 'M',
    status: 'Ready',
    isFavorite: true,
    imageUrl: STUDIO_ASSETS.tryOnSample,
    imageHash: 'starter-olive-dress',
    careNotes: 'Wash cold inside out; embrace soft linen crease.',
  },
];

export const MODEL_PRESETS = [
  { id: 'editorial-neutral', label: 'Editorial Neutral', detail: 'Poised full-length, natural expression' },
  { id: 'studio-minimal', label: 'Minimalist Lookbook', detail: 'Relaxed stance, clean catalog silhouette' },
  { id: 'architectural-tall', label: 'Architectural High-Fashion', detail: 'Structured posture, gallery poise' },
  { id: 'curvy-tailored', label: 'Curvy Studio', detail: 'Full-figure tailoring, natural drape' },
  { id: 'athletic-modern', label: 'Athletic Modern', detail: 'Balanced shoulders, crisp motion' },
  { id: 'menswear-editorial', label: 'Menswear Studio', detail: 'Clean tailoring, relaxed collar line' },
];

export const STUDIO_SETTINGS = [
  { id: 'alabaster-cyc', label: 'Alabaster Cyclorama', detail: 'Seamless warm white studio backdrop' },
  { id: 'olive-plaster', label: 'Olive Plaster Studio', detail: 'Soft matte olive wall, north daylight' },
  { id: 'raw-travertine', label: 'Travertine Gallery', detail: 'Minimal stone plinth, editorial shadow' },
  { id: 'pure-white', label: 'Pure Seamless White', detail: 'High-key e-commerce catalog lighting' },
];

export const LANDING_FRAMES = [
  {
    frame: '01',
    chapter: '01. Digital Wardrobe',
    title: 'Photograph once, index every fiber.',
    copy: 'Capture pieces via gallery or live camera. Gemini Vision reads garment category, primary color, pattern, style, and season automatically—flagging duplicate uploads before they clutter your rail.',
    metric: 'Auto-tag · Color · Duplicate guard',
    image: STUDIO_ASSETS.creamBlazer,
    target: 'wardrobe' as const,
    cta: 'Open Wardrobe',
  },
  {
    frame: '09',
    chapter: '02. Outfit Intelligence',
    title: 'Wear what already hangs inside.',
    copy: 'Generate cohesive combinations using exclusively your available garments. Swap individual pieces, balance color harmony, respond to live weather, and spot subtle wardrobe gaps without impulsive shopping.',
    metric: 'Weather-aware · Swap items · Saved lookbooks',
    image: STUDIO_ASSETS.oliveTrousers,
    target: 'outfits' as const,
    cta: 'Generate Outfits',
  },
  {
    frame: '18',
    chapter: '03. Weekly Planner',
    title: 'Every morning, calmly decided.',
    copy: 'Schedule outfits across daily, weekly, and monthly views. StyleAI detects laundry conflicts, prevents excessive repetition, and tracks wear frequency so your entire closet circulates.',
    metric: 'Day / Week / Month · Conflict alerts',
    image: STUDIO_ASSETS.leatherLoafers,
    target: 'planner' as const,
    cta: 'Plan Your Week',
  },
  {
    frame: '27',
    chapter: '04. Virtual Try-On',
    title: 'Upload a garment. Step into the studio.',
    copy: 'Directed by natural language like a modern agent studio—no external try-on keys required. Upload a hanger shot or mention any wardrobe item to render it on a model in crisp studio light.',
    metric: 'Studio presets · Compare slider · Refine',
    image: STUDIO_ASSETS.tryOnSample,
    target: 'try-on' as const,
    cta: 'Launch Try-On Studio',
  },
  {
    frame: '36',
    chapter: '05. Private Stylist',
    title: 'A quiet stylist who knows every shelf.',
    copy: 'Ask about event dress codes, packing capsules, or color pairing. Conversations read your live closet, laundry status, calendar plans, and local weather for grounded advice.',
    metric: 'Closet-aware · Multi-turn · Persistent',
    image: STUDIO_ASSETS.silkDress,
    target: 'assistant' as const,
    cta: 'Ask Stylist',
  },
];
