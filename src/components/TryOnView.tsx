import { useEffect, useRef, useState } from 'react';
import {
  Download,
  RefreshCw,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  MODEL_PRESETS,
  STUDIO_ASSETS,
  STUDIO_SETTINGS,
} from '../data/capsule.ts';
import { getAuthHeader } from '../firebase.ts';
import type { TryOnResult, WardrobeItem } from '../types.ts';
import { cacheImageLocally, compressImageFile } from '../utils/image.ts';
import { SafeImage } from './SafeImage.tsx';

interface TryOnViewProps {
  wardrobe: WardrobeItem[];
  tryOns: TryOnResult[];
  signedIn: boolean;
  initialGarment: WardrobeItem | null;
  onClearInitialGarment: () => void;
  onRequireAuth: (reason: string) => void;
  onSaveTryOn: (
    entry: Omit<TryOnResult, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
  ) => Promise<TryOnResult | null>;
  onDeleteTryOn: (id: string) => Promise<void>;
}

export function TryOnView({
  wardrobe,
  tryOns,
  signedIn,
  initialGarment,
  onClearInitialGarment,
  onRequireAuth,
  onSaveTryOn,
  onDeleteTryOn,
}: TryOnViewProps) {
  const fileRef = useRef<HTMLInputElement>(null);

  const [garmentName, setGarmentName] = useState(
    initialGarment?.name || 'Draped Olive Linen Midi Dress'
  );
  const [garmentItemId, setGarmentItemId] = useState<string | undefined>(
    initialGarment?.id
  );
  const [garmentImageUrl, setGarmentImageUrl] = useState(
    initialGarment?.imageUrl || STUDIO_ASSETS.silkDress
  );
  const [garmentDataUrl, setGarmentDataUrl] = useState<string | null>(null);

  const [modelPreset, setModelPreset] = useState(MODEL_PRESETS[0].label);
  const [studioSetting, setStudioSetting] = useState(STUDIO_SETTINGS[0].label);
  const [prompt, setPrompt] = useState(
    'Put this garment on a model in a clean studio setting, full-length front view, natural drape.'
  );

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [activeResult, setActiveResult] = useState<{
    garmentUrl: string;
    resultUrl: string;
    prompt: string;
    garmentName: string;
    modelPreset: string;
    studioSetting: string;
    savedId?: string;
    isExample?: boolean;
  }>({
    garmentUrl: initialGarment?.imageUrl || STUDIO_ASSETS.oliveTrousers,
    resultUrl: STUDIO_ASSETS.tryOnSample,
    prompt: 'Studio preview — upload or select a garment and click Generate to render a new look.',
    garmentName: initialGarment?.name || 'Studio Sample Dress',
    modelPreset: MODEL_PRESETS[0].label,
    studioSetting: STUDIO_SETTINGS[0].label,
    isExample: true,
  });

  const [compareSplit, setCompareSplit] = useState(100);
  const [showCompare, setShowCompare] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    if (initialGarment) {
      setGarmentName(initialGarment.name);
      setGarmentItemId(initialGarment.id);
      setGarmentImageUrl(initialGarment.imageUrl);
      setGarmentDataUrl(null);
      onClearInitialGarment();
    }
  }, [initialGarment, onClearInitialGarment]);

  async function handleUpload(file: File | undefined) {
    if (!file) return;
    setError('');
    try {
      const compressed = await compressImageFile(file, 1100, 0.86);
      setGarmentDataUrl(compressed);
      setGarmentImageUrl(compressed);
      setGarmentItemId(undefined);
      setGarmentName(file.name.replace(/\.[^.]+$/, '').replace(/[-_]/g, ' ').slice(0, 60) || 'Uploaded Garment');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read image.');
    }
  }

  async function runTryOn(extraDirection?: string) {
    if (!signedIn) {
      onRequireAuth('Sign in to generate studio virtual try-on photos.');
      return;
    }
    setBusy(true);
    setError('');
    setStatusMsg('Rendering garment on studio model…');
    const directive = extraDirection ? `${prompt.trim()} ${extraDirection}`.trim() : prompt.trim();
    try {
      const res = await fetch('/api/try-on/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(await getAuthHeader()),
        },
        body: JSON.stringify({
          garmentDataUrl: garmentDataUrl || undefined,
          garmentImageUrl: garmentDataUrl ? undefined : garmentImageUrl,
          garmentName,
          modelPreset,
          studioSetting,
          prompt: directive,
        }),
      });
      const data = (await res.json()) as {
        garmentImageUrl?: string;
        resultImageUrl?: string;
        promptUsed?: string;
        error?: string;
      };
      if (!res.ok || !data.resultImageUrl) {
        throw new Error(data.error || 'Virtual try-on generation failed.');
      }

      const finalGarmentUrl = data.garmentImageUrl || garmentImageUrl;
      if (garmentDataUrl && data.garmentImageUrl) {
        await cacheImageLocally(data.garmentImageUrl, garmentDataUrl);
      }

      setActiveResult({
        garmentUrl: finalGarmentUrl,
        resultUrl: data.resultImageUrl,
        prompt: directive,
        garmentName,
        modelPreset,
        studioSetting,
        isExample: false,
      });
      setShowCompare(false);
      setCompareSplit(100);
      setStatusMsg('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Virtual try-on failed.');
      setStatusMsg('');
    } finally {
      setBusy(false);
    }
  }

  async function saveCurrentResult() {
    if (!signedIn) {
      onRequireAuth('Sign in to save studio try-on photos to your gallery.');
      return;
    }
    if (activeResult.isExample || activeResult.savedId) return;
    const saved = await onSaveTryOn({
      garmentItemId,
      garmentName: activeResult.garmentName,
      garmentImageUrl: activeResult.garmentUrl,
      resultImageUrl: activeResult.resultUrl,
      modelPreset: activeResult.modelPreset,
      studioSetting: activeResult.studioSetting,
      prompt: activeResult.prompt,
    });
    if (saved) {
      setActiveResult((prev) => ({ ...prev, savedId: saved.id }));
      setStatusMsg('Saved to your Studio Gallery.');
      setTimeout(() => setStatusMsg(''), 2500);
    }
  }

  function downloadResult() {
    const a = document.createElement('a');
    a.href = activeResult.resultUrl;
    a.download = `styleai-tryon-${Date.now()}.png`;
    a.click();
  }

  return (
    <div className="max-w-[1360px] mx-auto px-5 md:px-10 py-10">
      <div className="pb-8 border-b border-[#1D221A]/10 dark:border-white/10">
        <p className="font-mono text-xs text-[#626A5B] dark:text-[#A4ACA0]">
          Studio · Natural-language virtual try-on
        </p>
        <h1 className="mt-2 font-serif text-3xl md:text-4xl font-normal text-[#1D221A] dark:text-[#F2F1EC]">
          AI Virtual Try-On Studio
        </h1>
        <p className="mt-2 text-sm text-[#4F574A] dark:text-[#B8BDB2] max-w-[60ch]">
          Upload any garment photo or pick a piece from your closet. Direct the studio model,
          lighting, and pose in plain language to preview the garment in a clean studio setting.
        </p>
      </div>

      {/* Agent Split Workspace */}
      <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Composer */}
        <div className="lg:col-span-5 space-y-5">
          {/* Garment Input */}
          <div className="glass-panel rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#1D221A] dark:text-[#F2F1EC]">
                1. Garment Reference
              </h2>
              <div className="flex items-center gap-2 text-xs">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => handleUpload(e.target.files?.[0])}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-1 font-medium text-[#3E4A35] dark:text-[#E2B474] hover:underline cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Upload
                </button>
                <span aria-hidden="true" className="text-[#6B7364]">·</span>
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="font-medium text-[#4F574A] dark:text-[#B8BDB2] hover:text-[#1D221A] dark:hover:text-white cursor-pointer"
                >
                  From Closet
                </button>
              </div>
            </div>

            <div className="mt-4 flex items-center gap-4">
              <div className="w-24 h-28 rounded-xl overflow-hidden bg-[#EAE8E0] dark:bg-[#1A1E18] shrink-0">
                <SafeImage
                  src={garmentImageUrl}
                  alt={garmentName}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0 flex-1">
                <input
                  type="text"
                  value={garmentName}
                  onChange={(e) => setGarmentName(e.target.value)}
                  aria-label="Garment name"
                  className="w-full px-3 py-1.5 text-sm rounded-lg border border-[#1D221A]/12 dark:border-white/12 bg-transparent text-[#1D221A] dark:text-[#F2F1EC]"
                />
                <p className="mt-2 text-xs text-[#626A5B] dark:text-[#A4ACA0] leading-relaxed">
                  Works best with clean flat-lays, hanger shots, or clear front-facing garment photos.
                </p>
              </div>
            </div>
          </div>

          {/* Model & Studio Presets */}
          <div className="glass-panel rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[#1D221A] dark:text-[#F2F1EC]">
              2. Model &amp; Studio Direction
            </h2>
            <label className="block">
              <span className="text-xs text-[#626A5B] dark:text-[#A4ACA0]">Model persona</span>
              <select
                value={modelPreset}
                onChange={(e) => setModelPreset(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-[#1D221A]/15 dark:border-white/15 bg-transparent text-[#1D221A] dark:text-[#F2F1EC]"
              >
                {MODEL_PRESETS.map((m) => (
                  <option key={m.id} value={m.label}>
                    {m.label} — {m.detail}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs text-[#626A5B] dark:text-[#A4ACA0]">Studio backdrop</span>
              <select
                value={studioSetting}
                onChange={(e) => setStudioSetting(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-[#1D221A]/15 dark:border-white/15 bg-transparent text-[#1D221A] dark:text-[#F2F1EC]"
              >
                {STUDIO_SETTINGS.map((s) => (
                  <option key={s.id} value={s.label}>
                    {s.label} — {s.detail}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs text-[#626A5B] dark:text-[#A4ACA0]">
                Studio agent prompt
              </span>
              <textarea
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Describe pose, framing, footwear pairing, or lighting…"
                className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-[#1D221A]/15 dark:border-white/15 bg-transparent text-[#1D221A] dark:text-[#F2F1EC] resize-none"
              />
            </label>

            <div className="flex flex-wrap gap-2">
              {[
                'Three-quarter editorial angle',
                'Pair with minimalist leather sandals',
                'Crisp softbox front lighting',
              ].map((tip) => (
                <button
                  key={tip}
                  type="button"
                  onClick={() => setPrompt(tip)}
                  className="px-2.5 py-1 text-[11px] rounded-md border border-[#1D221A]/12 dark:border-white/12 text-[#4F574A] dark:text-[#B8BDB2] hover:bg-[#1D221A]/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  {tip}
                </button>
              ))}
            </div>

            {error && (
              <p className="text-xs text-red-700 dark:text-red-300 bg-red-500/10 border border-red-500/20 rounded-lg p-3 leading-relaxed">
                {error}
              </p>
            )}
            {statusMsg && (
              <p className="text-xs text-[#3E4A35] dark:text-[#E2B474]">{statusMsg}</p>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={() => runTryOn()}
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-sm font-medium rounded-lg bg-[#3E4A35] text-white hover:bg-[#2C3427] dark:bg-[#E7E5DC] dark:text-[#141712] dark:hover:bg-white transition-colors disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
              {busy ? 'Generating Studio Shot…' : 'Generate Studio Try-On'}
            </button>
          </div>
        </div>

        {/* Right Result Canvas */}
        <div className="lg:col-span-7">
          <div className="glass-panel rounded-2xl p-4 md:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#1D221A]/8 dark:border-white/8">
              <div>
                <p className="text-[11px] font-mono text-[#626A5B] dark:text-[#A4ACA0]">
                  {activeResult.isExample ? 'Studio Preview' : 'Generated Result'} ·{' '}
                  {activeResult.modelPreset}
                </p>
                <h3 className="font-serif text-lg text-[#1D221A] dark:text-[#F2F1EC]">
                  {activeResult.garmentName}
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowCompare((v) => !v);
                    setCompareSplit(50);
                  }}
                  className="px-3 py-1.5 text-xs rounded-lg border border-[#1D221A]/15 dark:border-white/15 cursor-pointer"
                >
                  {showCompare ? 'Hide Compare' : 'Compare'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => runTryOn('Slightly adjust posture for a fresh angle.')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border border-[#1D221A]/15 dark:border-white/15 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Regenerate
                </button>
                {!activeResult.isExample && !activeResult.savedId && (
                  <button
                    type="button"
                    onClick={saveCurrentResult}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#3E4A35] text-white cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Save
                  </button>
                )}
                <button
                  type="button"
                  onClick={downloadResult}
                  aria-label="Download image"
                  className="p-1.5 rounded-lg border border-[#1D221A]/15 dark:border-white/15 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="mt-4 relative aspect-[3/4] max-h-[640px] mx-auto rounded-xl overflow-hidden bg-[#ECEAE3] dark:bg-[#191D17]">
              <SafeImage
                src={activeResult.resultUrl}
                alt={`Model wearing ${activeResult.garmentName}`}
                className="w-full h-full object-cover"
              />
              {showCompare && (
                <>
                  <div
                    className="absolute inset-0"
                    style={{ clipPath: `inset(0 ${100 - compareSplit}% 0 0)` }}
                  >
                    <SafeImage
                      src={activeResult.garmentUrl}
                      alt={`Original garment ${activeResult.garmentName}`}
                      className="w-full h-full object-cover bg-[#ECEAE3] dark:bg-[#191D17]"
                    />
                  </div>
                  <div
                    aria-hidden="true"
                    className="absolute inset-y-0 w-[2px] bg-white/95 shadow-sm pointer-events-none"
                    style={{ left: `${compareSplit}%` }}
                  />
                </>
              )}
            </div>

            {showCompare && (
              <div className="mt-3 flex items-center gap-3 text-xs text-[#626A5B] dark:text-[#A4ACA0]">
                <span>Garment</span>
                <input
                  type="range"
                  min={5}
                  max={95}
                  value={compareSplit}
                  onChange={(e) => setCompareSplit(Number(e.target.value))}
                  aria-label="Before and after comparison slider"
                  className="flex-1 accent-[#3E4A35]"
                />
                <span>Studio Model</span>
              </div>
            )}

            <p className="mt-3 text-xs text-[#626A5B] dark:text-[#A4ACA0]">
              {activeResult.prompt}
            </p>
          </div>
        </div>
      </div>

      {/* Saved Studio Gallery */}
      <section className="mt-14 pt-8 border-t border-[#1D221A]/10 dark:border-white/10">
        <div className="flex items-center justify-between">
          <div>
            <p className="font-mono text-xs text-[#626A5B] dark:text-[#A4ACA0]">
              Archive · {tryOns.length} saved renders
            </p>
            <h2 className="mt-1 font-serif text-2xl text-[#1D221A] dark:text-[#F2F1EC]">
              Saved Try-On Gallery
            </h2>
          </div>
        </div>

        {tryOns.length === 0 ? (
          <p className="mt-6 text-sm text-[#626A5B] dark:text-[#A4ACA0]">
            Generated renders you save will appear here for easy comparison, download, or deletion.
          </p>
        ) : (
          <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5">
            {tryOns.map((entry) => (
              <article
                key={entry.id}
                className="glass-panel rounded-2xl overflow-hidden flex flex-col"
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveResult({
                      garmentUrl: entry.garmentImageUrl,
                      resultUrl: entry.resultImageUrl,
                      prompt: entry.prompt,
                      garmentName: entry.garmentName,
                      modelPreset: entry.modelPreset,
                      studioSetting: entry.studioSetting,
                      savedId: entry.id,
                      isExample: false,
                    });
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="aspect-[3/4] w-full bg-[#EAE8E0] dark:bg-[#1A1E18] overflow-hidden cursor-pointer"
                >
                  <SafeImage
                    src={entry.resultImageUrl}
                    alt={entry.garmentName}
                    className="w-full h-full object-cover"
                  />
                </button>
                <div className="p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#1D221A] dark:text-[#F2F1EC] truncate">
                      {entry.garmentName}
                    </p>
                    <p className="text-[11px] text-[#626A5B] dark:text-[#A4ACA0] truncate">
                      {entry.studioSetting}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteTryOn(entry.id)}
                    aria-label="Delete try-on photo"
                    className="p-1.5 rounded text-[#6B7364] hover:text-red-700 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Pick From Closet Modal */}
      {pickerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-[#FAF9F6] dark:bg-[#181C16] border border-[#1D221A]/10 dark:border-white/10 max-w-2xl w-full rounded-2xl p-6 max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-xl text-[#1D221A] dark:text-[#F2F1EC]">
                Select Garment From Wardrobe
              </h3>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="p-1.5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {wardrobe.length === 0 ? (
              <p className="mt-6 text-sm text-[#626A5B] dark:text-[#A4ACA0]">
                Your wardrobe is empty. Upload a garment directly or add items in Wardrobe.
              </p>
            ) : (
              <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 gap-4">
                {wardrobe.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setGarmentName(item.name);
                      setGarmentItemId(item.id);
                      setGarmentImageUrl(item.imageUrl);
                      setGarmentDataUrl(null);
                      setPickerOpen(false);
                    }}
                    className="text-left group cursor-pointer"
                  >
                    <div className="aspect-[4/3] rounded-xl overflow-hidden bg-[#EAE8E0] dark:bg-[#1A1E18]">
                      <SafeImage
                        src={item.imageUrl}
                        alt={item.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                    </div>
                    <p className="mt-1.5 text-xs font-medium text-[#1D221A] dark:text-[#F2F1EC] line-clamp-1">
                      {item.name}
                    </p>
                    <p className="text-[11px] text-[#626A5B] dark:text-[#A4ACA0]">
                      {item.category} · {item.color}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
