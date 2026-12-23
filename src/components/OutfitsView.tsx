import { useState } from 'react';
import {
  Bookmark,
  CalendarPlus,
  ExternalLink,
  RefreshCw,
  Share2,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import { getAuthHeader } from '../firebase.ts';
import type {
  GapSuggestion,
  Outfit,
  UserProfile,
  WardrobeItem,
  WeatherSnapshot,
} from '../types.ts';
import { SafeImage } from './SafeImage.tsx';

interface OutfitsViewProps {
  wardrobe: WardrobeItem[];
  outfits: Outfit[];
  profile: UserProfile | null;
  weather: WeatherSnapshot | null;
  signedIn: boolean;
  onRequireAuth: (reason: string) => void;
  onSaveOutfit: (
    outfit: Omit<Outfit, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
  ) => Promise<Outfit | null>;
  onUpdateOutfit: (id: string, patch: Partial<Outfit>) => Promise<void>;
  onDeleteOutfit: (id: string) => Promise<void>;
  onScheduleOutfit: (outfit: Outfit) => void;
  onTryOnItem: (item: WardrobeItem) => void;
}

const OCCASIONS = ['Smart Casual', 'Work', 'Dinner', 'Weekend', 'Travel', 'Event'];
const SEASONS = ['All Seasons', 'Spring', 'Summer', 'Autumn', 'Winter'];

export function OutfitsView({
  wardrobe,
  outfits,
  profile,
  weather,
  signedIn,
  onRequireAuth,
  onSaveOutfit,
  onUpdateOutfit,
  onDeleteOutfit,
  onScheduleOutfit,
  onTryOnItem,
}: OutfitsViewProps) {
  const [occasion, setOccasion] = useState('Smart Casual');
  const [season, setSeason] = useState('All Seasons');
  const [tab, setTab] = useState<'generated' | 'saved'>('generated');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [gaps, setGaps] = useState<GapSuggestion[]>([]);
  const [replaceTarget, setReplaceTarget] = useState<{
    outfit: Outfit;
    oldItemId: string;
  } | null>(null);

  const readyItems = wardrobe.filter((w) => w.status === 'Ready');
  const shownOutfits =
    tab === 'saved' ? outfits.filter((o) => o.saved) : outfits;

  async function generateOutfits() {
    if (!signedIn) {
      onRequireAuth('Sign in to generate personalized outfits from your closet.');
      return;
    }
    if (readyItems.length < 2) {
      setError('Add at least two available (Ready) wardrobe items before generating outfits.');
      return;
    }
    setGenerating(true);
    setError('');
    try {
      const res = await fetch('/api/outfits/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(await getAuthHeader()),
        },
        body: JSON.stringify({
          items: readyItems.map((i) => ({
            id: i.id,
            name: i.name,
            category: i.category,
            color: i.color,
            pattern: i.pattern,
            style: i.style,
            seasons: i.seasons,
            occasions: i.occasions,
            status: i.status,
          })),
          occasion,
          season,
          preferences: {
            preferredColors: profile?.preferredColors,
            fashionStyles: profile?.fashionStyles,
            budgetTier: profile?.budgetTier,
            weatherSummary: weather
              ? `${weather.city}: ${weather.temperatureC}°C, ${weather.condition}. ${weather.styleTip}`
              : undefined,
          },
        }),
      });
      const data = (await res.json()) as {
        outfits?: Array<{
          title: string;
          occasion: string;
          season: string;
          rationale: string;
          colorHarmony: string;
          weatherTag?: string;
          itemIds: string[];
        }>;
        gapSuggestions?: GapSuggestion[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Could not generate outfits.');
      }
      for (const o of data.outfits || []) {
        await onSaveOutfit({
          title: o.title,
          occasion: o.occasion || occasion,
          season: o.season || season,
          rationale: o.rationale,
          colorHarmony: o.colorHarmony,
          weatherTag:
            o.weatherTag ||
            (weather ? `${weather.temperatureC}°C ${weather.condition}` : undefined),
          itemIds: o.itemIds,
          feedback: 'neutral',
          saved: false,
        });
      }
      setGaps(data.gapSuggestions || []);
      setTab('generated');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Generation failed.');
    } finally {
      setGenerating(false);
    }
  }

  async function shareOutfit(o: Outfit) {
    const pieceNames = o.itemIds
      .map((id) => wardrobe.find((w) => w.id === id)?.name)
      .filter(Boolean)
      .join(', ');
    const text = `StyleAI Outfit — ${o.title} (${o.occasion}): ${pieceNames}. ${o.rationale}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: o.title, text });
        return;
      } catch {
        // user canceled or unsupported
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      setToast('Outfit summary copied to clipboard.');
      setTimeout(() => setToast(''), 2500);
    } catch {
      setToast('Select and copy the outfit description to share.');
    }
  }

  return (
    <div className="max-w-[1360px] mx-auto px-5 md:px-10 py-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[#1D221A]/10 dark:border-white/10">
        <div>
          <p className="font-mono text-xs text-[#626A5B] dark:text-[#A4ACA0]">
            Outfit Studio · {readyItems.length} Ready garments
          </p>
          <h1 className="mt-2 font-serif text-3xl md:text-4xl font-normal text-[#1D221A] dark:text-[#F2F1EC]">
            AI Outfit Generator
          </h1>
          <p className="mt-2 text-sm text-[#4F574A] dark:text-[#B8BDB2] max-w-[58ch]">
            Every look is built strictly from available pieces in your wardrobe, harmonized
            around color, occasion, and live weather. Click any piece to swap it.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={occasion}
            onChange={(e) => setOccasion(e.target.value)}
            aria-label="Occasion"
            className="px-3.5 py-2.5 text-sm rounded-lg glass-panel text-[#1D221A] dark:text-[#F2F1EC]"
          >
            {OCCASIONS.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
          <select
            value={season}
            onChange={(e) => setSeason(e.target.value)}
            aria-label="Season"
            className="px-3.5 py-2.5 text-sm rounded-lg glass-panel text-[#1D221A] dark:text-[#F2F1EC]"
          >
            {SEASONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={generating}
            onClick={generateOutfits}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-[#3E4A35] text-white hover:bg-[#2C3427] dark:bg-[#E7E5DC] dark:text-[#141712] transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${generating ? 'animate-spin' : ''}`} />
            {generating ? 'Composing…' : 'Generate Looks'}
          </button>
        </div>
      </div>

      {weather && (
        <div className="mt-5 p-4 rounded-xl glass-panel flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <span className="font-mono text-[#626A5B] dark:text-[#A4ACA0]">
            {weather.city} · {weather.temperatureC}°C ({weather.condition})
          </span>
          <span className="text-[#4F574A] dark:text-[#B8BDB2]">{weather.styleTip}</span>
        </div>
      )}

      {error && (
        <p className="mt-4 text-sm text-red-700 dark:text-red-300 bg-red-500/10 border border-red-500/20 rounded-xl p-3.5">
          {error}
        </p>
      )}
      {toast && (
        <p className="mt-4 text-sm text-[#3E4A35] dark:text-[#E2B474] glass-panel rounded-xl p-3.5">
          {toast}
        </p>
      )}

      {/* Segmented View Tabs */}
      <div className="mt-6 flex items-center gap-1 p-1 bg-[#1D221A]/[0.05] dark:bg-white/[0.06] rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setTab('generated')}
          className={`px-4 py-1.5 text-xs font-medium rounded-lg cursor-pointer ${
            tab === 'generated'
              ? 'bg-white dark:bg-[#252A22] text-[#1D221A] dark:text-[#F2F1EC] shadow-sm'
              : 'text-[#5C6457] dark:text-[#A8AFA2]'
          }`}
        >
          All Looks ({outfits.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('saved')}
          className={`px-4 py-1.5 text-xs font-medium rounded-lg cursor-pointer ${
            tab === 'saved'
              ? 'bg-white dark:bg-[#252A22] text-[#1D221A] dark:text-[#F2F1EC] shadow-sm'
              : 'text-[#5C6457] dark:text-[#A8AFA2]'
          }`}
        >
          Saved Lookbook ({outfits.filter((o) => o.saved).length})
        </button>
      </div>

      {shownOutfits.length === 0 ? (
        <div className="mt-8 glass-panel rounded-2xl p-12 text-center">
          <h2 className="font-serif text-2xl text-[#1D221A] dark:text-[#F2F1EC]">
            No outfits yet
          </h2>
          <p className="mt-2 text-sm text-[#4F574A] dark:text-[#B8BDB2]">
            {tab === 'saved'
              ? 'Bookmark your favorite generated outfits to curate a reusable lookbook.'
              : 'Choose an occasion and click Generate Looks to style pieces directly from your wardrobe.'}
          </p>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-2 gap-6">
          {shownOutfits.map((outfit) => {
            const pieces = outfit.itemIds
              .map((id) => wardrobe.find((w) => w.id === id))
              .filter((x): x is WardrobeItem => Boolean(x));
            const laundryHit = pieces.some((p) => p.status !== 'Ready');

            return (
              <article
                key={outfit.id}
                className="glass-panel rounded-2xl p-5 flex flex-col gap-4"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-[11px] font-mono text-[#626A5B] dark:text-[#A4ACA0]">
                      {outfit.occasion} · {outfit.season}
                      {outfit.weatherTag ? ` · ${outfit.weatherTag}` : ''}
                    </p>
                    <h3 className="mt-1 font-serif text-xl text-[#1D221A] dark:text-[#F2F1EC]">
                      {outfit.title}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteOutfit(outfit.id)}
                    aria-label="Delete outfit"
                    className="p-2 rounded-lg text-[#6B7364] hover:text-red-700 dark:hover:text-red-300 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {laundryHit && (
                  <p className="text-xs text-[#8A5A1A] dark:text-[#E2B474] bg-[#A67432]/10 rounded-lg px-3 py-2">
                    Availability notice: one or more pieces are currently in laundry or borrowed.
                  </p>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {pieces.map((item) => (
                    <div key={item.id} className="group relative">
                      <button
                        type="button"
                        onClick={() =>
                          setReplaceTarget({ outfit, oldItemId: item.id })
                        }
                        title="Click to replace this piece"
                        className="w-full text-left cursor-pointer"
                      >
                        <div className="aspect-[4/3] rounded-xl overflow-hidden bg-[#EAE8E0] dark:bg-[#1A1E18]">
                          <SafeImage
                            src={item.imageUrl}
                            alt={item.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        </div>
                        <p className="mt-1.5 text-xs font-medium text-[#1D221A] dark:text-[#F2F1EC] line-clamp-1">
                          {item.name}
                        </p>
                        <p className="text-[11px] text-[#626A5B] dark:text-[#A4ACA0]">
                          {item.status === 'Ready' ? 'Replace piece' : item.status}
                        </p>
                      </button>
                      {(item.category === 'Dress' ||
                        item.category === 'Top' ||
                        item.category === 'Outerwear') && (
                        <button
                          type="button"
                          onClick={() => onTryOnItem(item)}
                          className="mt-0.5 text-[11px] text-[#3E4A35] dark:text-[#E2B474] hover:underline cursor-pointer"
                        >
                          Try on
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <p className="text-sm leading-relaxed text-[#4F574A] dark:text-[#B8BDB2]">
                  {outfit.rationale}
                </p>
                {outfit.colorHarmony && (
                  <p className="text-xs font-mono text-[#626A5B] dark:text-[#A4ACA0]">
                    Palette: {outfit.colorHarmony}
                  </p>
                )}

                <div className="pt-3 border-t border-[#1D221A]/8 dark:border-white/8 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateOutfit(outfit.id, {
                          feedback: outfit.feedback === 'liked' ? 'neutral' : 'liked',
                        })
                      }
                      aria-label="Like outfit"
                      className={`p-2 rounded-lg cursor-pointer ${
                        outfit.feedback === 'liked'
                          ? 'bg-[#3E4A35]/15 text-[#3E4A35] dark:text-[#E2B474]'
                          : 'text-[#5C6457] dark:text-[#A8AFA2] hover:bg-[#1D221A]/5'
                      }`}
                    >
                      <ThumbsUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateOutfit(outfit.id, {
                          feedback:
                            outfit.feedback === 'disliked' ? 'neutral' : 'disliked',
                        })
                      }
                      aria-label="Dislike outfit"
                      className={`p-2 rounded-lg cursor-pointer ${
                        outfit.feedback === 'disliked'
                          ? 'bg-red-500/15 text-red-700 dark:text-red-300'
                          : 'text-[#5C6457] dark:text-[#A8AFA2] hover:bg-[#1D221A]/5'
                      }`}
                    >
                      <ThumbsDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateOutfit(outfit.id, { saved: !outfit.saved })}
                      aria-label={outfit.saved ? 'Remove from saved' : 'Save outfit'}
                      className={`p-2 rounded-lg cursor-pointer ${
                        outfit.saved
                          ? 'bg-[#3E4A35]/15 text-[#3E4A35] dark:text-[#E2B474]'
                          : 'text-[#5C6457] dark:text-[#A8AFA2] hover:bg-[#1D221A]/5'
                      }`}
                    >
                      <Bookmark
                        className={`w-4 h-4 ${outfit.saved ? 'fill-current' : ''}`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => shareOutfit(outfit)}
                      aria-label="Share outfit"
                      className="p-2 rounded-lg text-[#5C6457] dark:text-[#A8AFA2] hover:bg-[#1D221A]/5 cursor-pointer"
                    >
                      <Share2 className="w-4 h-4" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onScheduleOutfit(outfit)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#3E4A35] dark:text-[#E2B474] hover:underline cursor-pointer"
                  >
                    <CalendarPlus className="w-3.5 h-3.5" />
                    Schedule Look
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Optional Affiliate Gap Suggestions */}
      {gaps.length > 0 && (
        <section className="mt-12 pt-8 border-t border-[#1D221A]/10 dark:border-white/10">
          <p className="font-mono text-xs text-[#626A5B] dark:text-[#A4ACA0]">
            Optional Wardrobe Additions
          </p>
          <h2 className="mt-1 font-serif text-2xl text-[#1D221A] dark:text-[#F2F1EC]">
            Versatility suggestions
          </h2>
          <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4">
            {gaps.map((g, idx) => (
              <div key={idx} className="glass-panel rounded-xl p-5 flex flex-col justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-[#1D221A] dark:text-[#F2F1EC]">
                    {g.itemType}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#4F574A] dark:text-[#B8BDB2]">
                    {g.reason}
                  </p>
                </div>
                <a
                  href={`https://www.google.com/search?tbm=shop&q=${encodeURIComponent(
                    `${g.searchQuery} ${profile?.budgetTier || ''}`
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-[#3E4A35] dark:text-[#E2B474] hover:underline"
                >
                  Browse options
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Replace Individual Item Modal */}
      {replaceTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-[#FAF9F6] dark:bg-[#181C16] border border-[#1D221A]/10 dark:border-white/10 max-w-2xl w-full rounded-2xl p-6 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-xl text-[#1D221A] dark:text-[#F2F1EC]">
                Swap Garment
              </h3>
              <button
                type="button"
                onClick={() => setReplaceTarget(null)}
                className="p-1.5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-4">
              {wardrobe
                .filter((w) => w.id !== replaceTarget.oldItemId)
                .map((candidate) => (
                  <button
                    key={candidate.id}
                    type="button"
                    onClick={async () => {
                      const nextIds = replaceTarget.outfit.itemIds.map((id) =>
                        id === replaceTarget.oldItemId ? candidate.id : id
                      );
                      await onUpdateOutfit(replaceTarget.outfit.id, { itemIds: nextIds });
                      setReplaceTarget(null);
                    }}
                    className="text-left group cursor-pointer"
                  >
                    <div className="aspect-[4/3] rounded-xl overflow-hidden bg-[#EAE8E0] dark:bg-[#1A1E18]">
                      <SafeImage
                        src={candidate.imageUrl}
                        alt={candidate.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                    </div>
                    <p className="mt-1.5 text-xs font-medium text-[#1D221A] dark:text-[#F2F1EC] line-clamp-1">
                      {candidate.name}
                    </p>
                    <p className="text-[11px] text-[#626A5B] dark:text-[#A4ACA0]">
                      {candidate.category} · {candidate.status}
                    </p>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
