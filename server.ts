import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { GoogleGenAI } from '@google/genai';
import { initializeApp as initAdminApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const UPLOADS_DIR = path.resolve(__dirname, 'uploads');
const PUBLIC_ASSETS_DIR = path.resolve(__dirname, 'src/assets/images');
const DIST_ASSETS_DIR = path.resolve(__dirname, 'dist/src/assets/images');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const adminApp =
  getApps().length > 0
    ? getApp()
    : initAdminApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAdminAuth(adminApp);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

const app = express();
app.use(express.json({ limit: '16mb' }));

interface AuthedRequest extends Request {
  uid?: string;
  userEmail?: string;
}

async function requireAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Please sign in with Google to use AI studio features.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.uid = decoded.uid;
    req.userEmail = decoded.email;
    next();
  } catch (err) {
    console.error('Auth verification failed:', err instanceof Error ? err.message : err);
    res.status(401).json({ error: 'Your session expired. Please sign in again.' });
  }
}

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

function parseDataUrl(dataUrl: string): { mimeType: string; buffer: Buffer } {
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(
    dataUrl.trim()
  );
  if (!match) {
    throw new Error('Unsupported image format. Please upload JPG, PNG, or WebP.');
  }
  const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length > 8 * 1024 * 1024) {
    throw new Error('Image exceeds the 8MB upload limit.');
  }
  return { mimeType, buffer };
}

function saveImageBuffer(buffer: Buffer, mimeType: string, prefix = 'garment'): string {
  const ext = MIME_TO_EXT[mimeType] || 'png';
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'img';
  const filename = `${safePrefix}-${crypto.randomUUID()}.${ext}`;
  fs.writeFileSync(path.join(UPLOADS_DIR, filename), buffer);
  return `/api/uploads/${filename}`;
}

function loadLocalImage(imageUrl: string): { base64: string; mimeType: string } | null {
  if (imageUrl.startsWith('/api/uploads/')) {
    const filename = path.basename(imageUrl.slice('/api/uploads/'.length));
    if (!/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/.test(filename)) return null;
    const target = path.join(UPLOADS_DIR, filename);
    if (!fs.existsSync(target)) return null;
    const ext = filename.split('.').pop()?.toLowerCase() || 'png';
    return {
      base64: fs.readFileSync(target).toString('base64'),
      mimeType: EXT_TO_MIME[ext] || 'image/png',
    };
  }
  if (imageUrl.startsWith('/src/assets/images/')) {
    const filename = path.basename(imageUrl.slice('/src/assets/images/'.length));
    if (!/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/.test(filename)) return null;
    const devPath = path.join(PUBLIC_ASSETS_DIR, filename);
    const prodPath = path.join(DIST_ASSETS_DIR, filename);
    const target = fs.existsSync(devPath) ? devPath : fs.existsSync(prodPath) ? prodPath : '';
    if (!target) return null;
    const ext = filename.split('.').pop()?.toLowerCase() || 'jpg';
    return {
      base64: fs.readFileSync(target).toString('base64'),
      mimeType: EXT_TO_MIME[ext] || 'image/jpeg',
    };
  }
  return null;
}

function wmoToCondition(code: number): string {
  if (code === 0) return 'Clear';
  if (code === 1 || code === 2) return 'Partly cloudy';
  if (code === 3) return 'Overcast';
  if (code === 45 || code === 48) return 'Fog';
  if (code >= 51 && code <= 57) return 'Light drizzle';
  if (code >= 61 && code <= 67) return 'Rain';
  if (code >= 71 && code <= 77) return 'Snow';
  if (code >= 80 && code <= 82) return 'Showers';
  if (code >= 95) return 'Thunderstorm';
  return 'Mild';
}

function buildStyleTip(tempC: number, precipMm: number, windKph: number): string {
  if (precipMm > 0.5) {
    return 'Wet conditions ahead—favor water-resistant outerwear and dark leather footwear.';
  }
  if (tempC <= 8) {
    return 'Crisp cold air—anchor your look with a structured wool coat and warm knit layering.';
  }
  if (tempC <= 16) {
    return 'Transitional weather—a tailored blazer over breathable cotton or silk works well.';
  }
  if (tempC <= 24) {
    return windKph > 20
      ? 'Mild but breezy—pair draped silhouettes with a light structured layer.'
      : 'Comfortable gallery weather—lightweight linen, pleated trousers, or midi silhouettes shine.';
  }
  return 'Warm daylight—reach for airy linen, unlined silk, and minimal sandals.';
}

function extractGeminiError(err: unknown): { status: number; code: string; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      code: 'QUOTA_EXCEEDED',
      message:
        'AI quota reached on the current API key. For Studio Virtual Try-On image generation, attach a billing-enabled key in Settings > Secrets.',
    };
  }
  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      code: 'API_KEY_INVALID',
      message: 'Please check your GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 404,
      code: 'MODEL_NOT_FOUND',
      message: 'Requested Gemini model is temporarily unavailable. Please try again.',
    };
  }
  return {
    status: 500,
    code: 'AI_ERROR',
    message: raw.slice(0, 260) || 'AI request failed. Please try again.',
  };
}

// Health
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'styleai-api' });
});

// Secure Upload Serve
app.get('/api/uploads/:filename', (req, res) => {
  const filename = req.params.filename;
  if (!/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/.test(filename)) {
    res.status(400).json({ error: 'Invalid filename.' });
    return;
  }
  const target = path.resolve(UPLOADS_DIR, filename);
  if (!target.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(target)) {
    res.status(404).json({ error: 'Image not found.' });
    return;
  }
  const ext = filename.split('.').pop()?.toLowerCase() || 'png';
  res.setHeader('Content-Type', EXT_TO_MIME[ext] || 'application/octet-stream');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  fs.createReadStream(target).pipe(res);
});

// Authenticated Image Upload
const UploadSchema = z.object({
  dataUrl: z.string().min(30),
  prefix: z.string().max(16).optional(),
});

app.post('/api/uploads', requireAuth, (req: AuthedRequest, res: Response) => {
  const parsed = UploadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid upload payload.' });
    return;
  }
  try {
    const { mimeType, buffer } = parseDataUrl(parsed.data.dataUrl);
    const imageUrl = saveImageBuffer(buffer, mimeType, parsed.data.prefix || 'garment');
    res.json({ imageUrl });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Upload failed.' });
  }
});

// Real Weather API via Open-Meteo (no API key required)
app.get('/api/weather', async (req: Request, res: Response) => {
  const cityRaw = String(req.query.city || 'London').trim().slice(0, 80);
  if (!cityRaw) {
    res.status(400).json({ error: 'City is required.' });
    return;
  }
  try {
    const geoRes = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
        cityRaw
      )}&count=1&language=en&format=json`
    );
    if (!geoRes.ok) {
      throw new Error(`Geocoding failed (${geoRes.status})`);
    }
    const geoData = (await geoRes.json()) as {
      results?: Array<{
        name: string;
        admin1?: string;
        country?: string;
        latitude: number;
        longitude: number;
      }>;
    };
    const place = geoData.results?.[0];
    if (!place) {
      res.status(404).json({ error: `Could not locate "${cityRaw}".` });
      return;
    }

    const forecastRes = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=4&timezone=auto`
    );
    if (!forecastRes.ok) {
      throw new Error(`Weather lookup failed (${forecastRes.status})`);
    }
    const weather = (await forecastRes.json()) as {
      current: {
        temperature_2m: number;
        apparent_temperature: number;
        relative_humidity_2m: number;
        precipitation: number;
        weather_code: number;
        wind_speed_10m: number;
      };
      daily: {
        time: string[];
        weather_code: number[];
        temperature_2m_max: number[];
        temperature_2m_min: number[];
        precipitation_probability_max: number[];
      };
    };

    const tempC = Math.round(weather.current.temperature_2m);
    const precipMm = weather.current.precipitation || 0;
    const windKph = Math.round(weather.current.wind_speed_10m || 0);

    res.json({
      city: place.name,
      region: place.admin1,
      country: place.country,
      temperatureC: tempC,
      feelsLikeC: Math.round(weather.current.apparent_temperature),
      humidity: Math.round(weather.current.relative_humidity_2m),
      windKph,
      precipitationMm: precipMm,
      condition: wmoToCondition(weather.current.weather_code),
      styleTip: buildStyleTip(tempC, precipMm, windKph),
      forecast: weather.daily.time.slice(0, 4).map((date, idx) => ({
        date,
        minC: Math.round(weather.daily.temperature_2m_min[idx]),
        maxC: Math.round(weather.daily.temperature_2m_max[idx]),
        condition: wmoToCondition(weather.daily.weather_code[idx]),
        precipProb: Math.round(weather.daily.precipitation_probability_max[idx] || 0),
      })),
    });
  } catch (err) {
    console.error('Weather API error:', err);
    res.status(502).json({ error: 'Unable to fetch live weather right now.' });
  }
});

// AI Wardrobe Auto-Tagging (Gemini Vision)
const AnalyzeSchema = z.object({
  dataUrl: z.string().min(30),
});

app.post('/api/wardrobe/analyze', requireAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = AnalyzeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid image data is required.' });
    return;
  }
  try {
    const { mimeType, buffer } = parseDataUrl(parsed.data.dataUrl);
    const base64Data = buffer.toString('base64');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are an expert fashion archivist. Inspect the uploaded garment image accurately and return concise, realistic metadata.',
      input: [
        {
          type: 'image',
          mime_type: mimeType,
          data: base64Data,
        },
        {
          type: 'text',
          text: 'Analyze this garment photo. Return its concise title (max 6 words), exact category (Top, Bottom, Dress, Outerwear, Footwear, or Accessory), primary color, optional secondary color, pattern, style descriptor, applicable seasons (from Spring, Summer, Autumn, Winter), best occasions (from Work, Smart Casual, Dinner, Weekend, Travel, Event, Sport), and brief care advice.',
        },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            category: {
              type: 'string',
              enum: ['Top', 'Bottom', 'Dress', 'Outerwear', 'Footwear', 'Accessory'],
            },
            color: { type: 'string' },
            secondaryColor: { type: 'string' },
            pattern: { type: 'string' },
            style: { type: 'string' },
            seasons: { type: 'array', items: { type: 'string' } },
            occasions: { type: 'array', items: { type: 'string' } },
            careNotes: { type: 'string' },
          },
          required: ['name', 'category', 'color', 'pattern', 'style', 'seasons', 'occasions'],
        },
      },
      store: false,
    });

    const jsonText = interaction.output_text?.trim() || '{}';
    const result = JSON.parse(jsonText);
    res.json(result);
  } catch (err) {
    const mapped = extractGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
  }
});

// AI Outfit Generator (strictly using user's existing Ready wardrobe)
const OutfitGenSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        category: z.string(),
        color: z.string(),
        pattern: z.string(),
        style: z.string(),
        seasons: z.array(z.string()),
        occasions: z.array(z.string()),
        status: z.string(),
      })
    )
    .min(2)
    .max(80),
  occasion: z.string().max(60).default('Smart Casual'),
  season: z.string().max(40).default('All Seasons'),
  preferences: z
    .object({
      preferredColors: z.array(z.string()).optional(),
      fashionStyles: z.array(z.string()).optional(),
      budgetTier: z.string().optional(),
      weatherSummary: z.string().optional(),
    })
    .optional(),
});

app.post('/api/outfits/generate', requireAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = OutfitGenSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Add at least two available wardrobe items first.' });
    return;
  }
  const availableItems = parsed.data.items.filter((i) => i.status === 'Ready');
  if (availableItems.length < 2) {
    res.status(400).json({ error: 'At least two items must be marked Ready (not in laundry).' });
    return;
  }
  const validIds = new Set(availableItems.map((i) => i.id));

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are StyleAI, a quiet-luxury personal stylist. Compose cohesive outfits using ONLY item IDs from the provided Ready wardrobe list. Never invent garment IDs. Also provide up to 2 optional wardrobe gap suggestions if a missing staple would expand outfit versatility.',
      input: JSON.stringify({
        occasion: parsed.data.occasion,
        season: parsed.data.season,
        preferences: parsed.data.preferences || {},
        availableWardrobe: availableItems,
      }),
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            outfits: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  occasion: { type: 'string' },
                  season: { type: 'string' },
                  rationale: { type: 'string' },
                  colorHarmony: { type: 'string' },
                  weatherTag: { type: 'string' },
                  itemIds: { type: 'array', items: { type: 'string' } },
                },
                required: ['title', 'occasion', 'season', 'rationale', 'colorHarmony', 'itemIds'],
              },
            },
            gapSuggestions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  itemType: { type: 'string' },
                  reason: { type: 'string' },
                  searchQuery: { type: 'string' },
                },
                required: ['itemType', 'reason', 'searchQuery'],
              },
            },
          },
          required: ['outfits', 'gapSuggestions'],
        },
      },
      store: false,
    });

    const raw = JSON.parse(interaction.output_text?.trim() || '{}') as {
      outfits?: Array<{
        title: string;
        occasion: string;
        season: string;
        rationale: string;
        colorHarmony: string;
        weatherTag?: string;
        itemIds: string[];
      }>;
      gapSuggestions?: Array<{ itemType: string; reason: string; searchQuery: string }>;
    };

    const sanitizedOutfits = (raw.outfits || [])
      .slice(0, 4)
      .map((o) => ({
        ...o,
        itemIds: (o.itemIds || []).filter((id) => validIds.has(id)).slice(0, 8),
      }))
      .filter((o) => o.itemIds.length >= 2);

    if (sanitizedOutfits.length === 0) {
      res.status(502).json({
        error: 'Could not build valid outfits from the current wardrobe. Try adding more categories.',
      });
      return;
    }

    res.json({
      outfits: sanitizedOutfits,
      gapSuggestions: (raw.gapSuggestions || []).slice(0, 3),
    });
  } catch (err) {
    const mapped = extractGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
  }
});

// AI Virtual Try-On Studio (Fashn-style agent workflow powered by Gemini image generation)
const TryOnSchema = z.object({
  garmentDataUrl: z.string().optional(),
  garmentImageUrl: z.string().optional(),
  garmentName: z.string().max(120).default('Selected garment'),
  modelPreset: z.string().max(100).default('Editorial Neutral'),
  studioSetting: z.string().max(100).default('Alabaster Cyclorama'),
  prompt: z.string().max(500).default(''),
});

app.post('/api/try-on/generate', requireAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = TryOnSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please select or upload a garment photograph.' });
    return;
  }

  let garmentBase64 = '';
  let garmentMime = 'image/jpeg';
  let savedGarmentUrl = parsed.data.garmentImageUrl || '';

  try {
    if (parsed.data.garmentDataUrl) {
      const { mimeType, buffer } = parseDataUrl(parsed.data.garmentDataUrl);
      garmentBase64 = buffer.toString('base64');
      garmentMime = mimeType;
      savedGarmentUrl = saveImageBuffer(buffer, mimeType, 'garment');
    } else if (parsed.data.garmentImageUrl) {
      const loaded = loadLocalImage(parsed.data.garmentImageUrl);
      if (!loaded) {
        res.status(400).json({ error: 'Could not read the selected garment image. Please re-upload it.' });
        return;
      }
      garmentBase64 = loaded.base64;
      garmentMime = loaded.mimeType;
    } else {
      res.status(400).json({ error: 'Upload a garment image or pick an item from your wardrobe.' });
      return;
    }

    const direction = [
      'Create a high-resolution, photorealistic commercial fashion studio photograph showing a fashion model wearing the EXACT garment depicted in the reference image.',
      `Preserve the garment's exact color, fabric texture, cut, neckline, sleeves, buttons, drape, and any patterns or details faithfully (${parsed.data.garmentName}).`,
      `Model direction: ${parsed.data.modelPreset}, full-length standing editorial pose facing the camera cleanly, realistic skin texture and natural proportions.`,
      `Studio setting: ${parsed.data.studioSetting}, crisp softbox diffused lighting, subtle realistic floor shadow, clean uncluttered backdrop.`,
      parsed.data.prompt ? `Additional styling instruction: ${parsed.data.prompt}.` : '',
      'Do not add text, watermarks, UI overlays, or brand logos.',
    ]
      .filter(Boolean)
      .join(' ');

    const interaction = await ai.interactions.create({
      model: 'gemini-3.1-flash-lite-image',
      input: [
        {
          type: 'image',
          data: garmentBase64,
          mime_type: garmentMime,
        },
        {
          type: 'text',
          text: direction,
        },
      ],
      response_format: {
        type: 'image',
        aspect_ratio: '3:4',
      },
      store: false,
    });

    const img = interaction.output_image;
    if (!img?.data) {
      res.status(502).json({
        error: 'The studio renderer did not return an image. Please try refining your prompt.',
      });
      return;
    }

    const outMime = img.mime_type || 'image/png';
    const outBuffer = Buffer.from(img.data, 'base64');
    const resultImageUrl = saveImageBuffer(outBuffer, outMime, 'tryon');

    res.json({
      garmentImageUrl: savedGarmentUrl,
      resultImageUrl,
      promptUsed: parsed.data.prompt || direction,
    });
  } catch (err) {
    const mapped = extractGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
  }
});

// AI Fashion Assistant (grounded in user's actual closet + weather + calendar)
const ChatSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(4000),
      })
    )
    .min(1)
    .max(24),
  context: z
    .object({
      wardrobeSummary: z.string().max(6000).optional(),
      weatherSummary: z.string().max(500).optional(),
      upcomingEvents: z.string().max(1500).optional(),
      preferencesSummary: z.string().max(800).optional(),
    })
    .optional(),
});

app.post('/api/assistant/chat', requireAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = ChatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid chat message.' });
    return;
  }

  const systemInstruction = [
    'You are StyleAI, a calm, observant, taste-driven personal wardrobe stylist.',
    'Give clear, practical, specific fashion advice grounded in the garments the user ACTUALLY owns.',
    'Flag any laundry conflicts if they ask about wearing an item marked In Laundry.',
    'Keep formatting crisp with short paragraphs and concise bullet points (no noisy emojis).',
    parsed.data.context?.preferencesSummary
      ? `User preferences: ${parsed.data.context.preferencesSummary}`
      : '',
    parsed.data.context?.weatherSummary
      ? `Live weather: ${parsed.data.context.weatherSummary}`
      : '',
    parsed.data.context?.upcomingEvents
      ? `Upcoming outfit plans: ${parsed.data.context.upcomingEvents}`
      : '',
    parsed.data.context?.wardrobeSummary
      ? `Current wardrobe:\n${parsed.data.context.wardrobeSummary}`
      : 'The user has not uploaded wardrobe items yet—offer thoughtful general guidance and invite them to upload pieces to Wardrobe.',
  ]
    .filter(Boolean)
    .join('\n\n');

  const inputSteps = parsed.data.messages.map((m) =>
    m.role === 'user'
      ? { type: 'user_input' as const, content: [{ type: 'text' as const, text: m.content }] }
      : { type: 'model_output' as const, content: [{ type: 'text' as const, text: m.content }] }
  );

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input: inputSteps,
      store: false,
    });

    const reply = interaction.output_text?.trim();
    if (!reply) {
      res.status(502).json({ error: 'Stylist returned an empty reply. Please try again.' });
      return;
    }
    res.json({ reply });
  } catch (err) {
    const mapped = extractGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
  }
});

// Vite middleware in dev, static dist in production
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`StyleAI server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start StyleAI server:', err);
  process.exit(1);
});
