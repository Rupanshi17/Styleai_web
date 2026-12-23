import { useMemo, useRef, useState } from 'react';
import {
  Camera,
  Heart,
  Pencil,
  Search,
  Shirt,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { getAuthHeader } from '../firebase.ts';
import type {
  ClothingCategory,
  GarmentStatus,
  WardrobeItem,
} from '../types.ts';
import {
  cacheImageLocally,
  compressImageFile,
  computeImageHash,
  fileFromVideoFrame,
  hammingDistance,
} from '../utils/image.ts';
import { SafeImage } from './SafeImage.tsx';

interface WardrobeViewProps {
  items: WardrobeItem[];
  signedIn: boolean;
  onRequireAuth: (reason: string) => void;
  onAdd: (
    item: Omit<WardrobeItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
  ) => Promise<WardrobeItem | null>;
  onUpdate: (id: string, patch: Partial<WardrobeItem>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onLoadStarter: () => Promise<void>;
  onSendToTryOn: (item: WardrobeItem) => void;
}

const CATEGORIES: Array<'All' | ClothingCategory> = [
  'All',
  'Top',
  'Bottom',
  'Dress',
  'Outerwear',
  'Footwear',
  'Accessory',
];

const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
const OCCASIONS = ['Work', 'Smart Casual', 'Dinner', 'Weekend', 'Travel', 'Event', 'Sport'];

export function WardrobeView({
  items,
  signedIn,
  onRequireAuth,
  onAdd,
  onUpdate,
  onDelete,
  onLoadStarter,
  onSendToTryOn,
}: WardrobeViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [categoryFilter, setCategoryFilter] = useState<'All' | ClothingCategory>('All');
  const [seasonFilter, setSeasonFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | GarmentStatus>('All');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'name' | 'wears'>('newest');

  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadStatus, setUploadStatus] = useState('');
  const [error, setError] = useState('');
  const [duplicateWarning, setDuplicateWarning] = useState<{
    pendingDataUrl: string;
    hash: string;
    existing: WardrobeItem;
  } | null>(null);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [editing, setEditing] = useState<WardrobeItem | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = items.filter((item) => {
      if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
      if (seasonFilter !== 'All' && !item.seasons.includes(seasonFilter)) return false;
      if (statusFilter !== 'All' && item.status !== statusFilter) return false;
      if (favoritesOnly && !item.isFavorite) return false;
      if (q) {
        const hay = `${item.name} ${item.color} ${item.style} ${item.brand || ''} ${item.pattern}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'wears') return (b.wearCount || 0) - (a.wearCount || 0);
      return 0;
    });
  }, [items, categoryFilter, seasonFilter, statusFilter, favoritesOnly, search, sortBy]);

  async function processSingleDataUrl(dataUrl: string, hash: string, skipDupCheck = false) {
    if (!skipDupCheck && hash) {
      const match = items.find((it) => hammingDistance(it.imageHash, hash) <= 6);
      if (match) {
        setDuplicateWarning({ pendingDataUrl: dataUrl, hash, existing: match });
        return;
      }
    }

    setUploadBusy(true);
    setError('');
    setUploadStatus('Analyzing garment details…');
    try {
      const headers = {
        'Content-Type': 'application/json',
        ...(await getAuthHeader()),
      };

      const [uploadRes, analyzeRes] = await Promise.all([
        fetch('/api/uploads', {
          method: 'POST',
          headers,
          body: JSON.stringify({ dataUrl, prefix: 'garment' }),
        }),
        fetch('/api/wardrobe/analyze', {
          method: 'POST',
          headers,
          body: JSON.stringify({ dataUrl }),
        }),
      ]);

      if (!uploadRes.ok) {
        const err = (await uploadRes.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || 'Could not upload garment image.');
      }
      const { imageUrl } = (await uploadRes.json()) as { imageUrl: string };
      await cacheImageLocally(imageUrl, dataUrl);

      let tags: Partial<WardrobeItem> = {
        name: 'New Garment',
        category: 'Top',
        color: 'Neutral',
        pattern: 'Solid',
        style: 'Minimalist',
        seasons: ['Spring', 'Autumn'],
        occasions: ['Smart Casual'],
      };

      if (analyzeRes.ok) {
        tags = (await analyzeRes.json()) as Partial<WardrobeItem>;
      } else {
        const aErr = (await analyzeRes.json().catch(() => ({}))) as { error?: string };
        if (aErr.error) {
          setError(`Saved image, though auto-tagging reported: ${aErr.error}`);
        }
      }

      await onAdd({
        name: tags.name || 'New Garment',
        category: (tags.category as ClothingCategory) || 'Top',
        color: tags.color || 'Neutral',
        secondaryColor: tags.secondaryColor,
        pattern: tags.pattern || 'Solid',
        style: tags.style || 'Minimalist',
        seasons: Array.isArray(tags.seasons) && tags.seasons.length > 0 ? tags.seasons.slice(0, 4) : ['Spring', 'Autumn'],
        occasions: Array.isArray(tags.occasions) && tags.occasions.length > 0 ? tags.occasions.slice(0, 6) : ['Smart Casual'],
        status: 'Ready',
        isFavorite: false,
        imageUrl,
        imageHash: hash,
        careNotes: tags.careNotes,
        wearCount: 0,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploadBusy(false);
      setUploadStatus('');
    }
  }

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    if (!signedIn) {
      onRequireAuth('Sign in to upload and auto-tag garments in your private wardrobe.');
      return;
    }
    const files = Array.from(fileList).slice(0, 6);
    for (let i = 0; i < files.length; i++) {
      setUploadStatus(`Processing ${i + 1} of ${files.length}…`);
      try {
        const compressed = await compressImageFile(files[i]);
        const hash = await computeImageHash(compressed);
        await processSingleDataUrl(compressed, hash);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not read image.');
      }
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  async function openCamera() {
    if (!signedIn) {
      onRequireAuth('Sign in to capture garments using your camera.');
      return;
    }
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraOpen(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setError('Camera permission was unavailable. Use Upload Photo to pick from your gallery.');
    }
  }

  function closeCamera() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraOpen(false);
  }

  async function captureCameraSnapshot() {
    if (!videoRef.current) return;
    try {
      const dataUrl = await fileFromVideoFrame(videoRef.current);
      const hash = await computeImageHash(dataUrl);
      closeCamera();
      await processSingleDataUrl(dataUrl, hash);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Snapshot failed.');
    }
  }

  return (
    <div className="max-w-[1360px] mx-auto px-5 md:px-10 py-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[#1D221A]/10 dark:border-white/10">
        <div>
          <p className="font-mono text-xs text-[#626A5B] dark:text-[#A4ACA0]">
            Wardrobe · {items.length} pieces
          </p>
          <h1 className="mt-2 font-serif text-3xl md:text-4xl font-normal text-[#1D221A] dark:text-[#F2F1EC]">
            Digital Closet
          </h1>
          <p className="mt-2 text-sm text-[#4F574A] dark:text-[#B8BDB2] max-w-[56ch]">
            Upload multiple photos or capture from your camera. StyleAI classifies category,
            color, pattern, season, and detects duplicates automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            onChange={(e) => handleFiles(e.target.files)}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploadBusy}
            onClick={() => {
              if (!signedIn) {
                onRequireAuth('Sign in to upload garments.');
                return;
              }
              fileInputRef.current?.click();
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-[#3E4A35] text-white hover:bg-[#2C3427] dark:bg-[#E7E5DC] dark:text-[#141712] dark:hover:bg-white transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            Upload Photos
          </button>
          <button
            type="button"
            disabled={uploadBusy}
            onClick={openCamera}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg glass-panel text-[#1D221A] dark:text-[#F2F1EC] hover:bg-white/90 dark:hover:bg-white/10 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Camera className="w-4 h-4" />
            Camera
          </button>
        </div>
      </div>

      {uploadStatus && (
        <div className="mt-5 p-3.5 rounded-xl glass-panel text-sm text-[#3E4A35] dark:text-[#E2B474]">
          {uploadStatus}
        </div>
      )}

      {error && (
        <div className="mt-5 p-3.5 rounded-xl border border-red-500/25 bg-red-500/10 text-sm text-red-800 dark:text-red-200 flex items-center justify-between gap-4">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filter & Search Toolbar */}
      <div className="mt-6 flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#1D221A]/[0.05] dark:bg-white/[0.06] rounded-xl w-fit max-w-full overflow-x-auto">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                categoryFilter === cat
                  ? 'bg-white dark:bg-[#252A22] text-[#1D221A] dark:text-[#F2F1EC] shadow-sm'
                  : 'text-[#5C6457] dark:text-[#A8AFA2] hover:text-[#1D221A] dark:hover:text-white'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#6B7364]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search color, fabric, style…"
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg glass-panel text-[#1D221A] dark:text-[#F2F1EC] placeholder:text-[#6B7364]/80"
            />
          </div>

          <select
            value={seasonFilter}
            onChange={(e) => setSeasonFilter(e.target.value)}
            aria-label="Filter by season"
            className="px-3 py-2 text-sm rounded-lg glass-panel text-[#1D221A] dark:text-[#F2F1EC]"
          >
            <option value="All">All Seasons</option>
            {SEASONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'All' | GarmentStatus)}
            aria-label="Filter by availability"
            className="px-3 py-2 text-sm rounded-lg glass-panel text-[#1D221A] dark:text-[#F2F1EC]"
          >
            <option value="All">All Statuses</option>
            <option value="Ready">Ready</option>
            <option value="In Laundry">In Laundry</option>
            <option value="Borrowed">Borrowed</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'newest' | 'name' | 'wears')}
            aria-label="Sort garments"
            className="px-3 py-2 text-sm rounded-lg glass-panel text-[#1D221A] dark:text-[#F2F1EC]"
          >
            <option value="newest">Sort: Newest</option>
            <option value="name">Sort: A–Z</option>
            <option value="wears">Sort: Most Worn</option>
          </select>

          <button
            type="button"
            onClick={() => setFavoritesOnly((v) => !v)}
            className={`px-3 py-2 text-sm rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
              favoritesOnly
                ? 'border-[#3E4A35] bg-[#3E4A35]/10 text-[#3E4A35] dark:border-[#C69352] dark:text-[#E2B474]'
                : 'border-[#1D221A]/10 dark:border-white/10 text-[#4F574A] dark:text-[#B8BDB2]'
            }`}
          >
            Favorites
          </button>
        </div>
      </div>

      {/* Empty State */}
      {items.length === 0 ? (
        <div className="mt-10 glass-panel rounded-2xl p-10 md:p-14 text-center">
          <Shirt className="w-8 h-8 mx-auto text-[#626A5B] dark:text-[#A4ACA0]" strokeWidth={1.4} />
          <h2 className="mt-4 font-serif text-2xl text-[#1D221A] dark:text-[#F2F1EC]">
            Your wardrobe rail is empty
          </h2>
          <p className="mt-2 text-sm text-[#4F574A] dark:text-[#B8BDB2] max-w-md mx-auto">
            Upload photographs from your device or load our 5-piece studio starter capsule
            to test outfit generation, planning, and virtual try-on right away.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (!signedIn) {
                  onRequireAuth('Sign in to load the starter studio capsule.');
                  return;
                }
                onLoadStarter();
              }}
              className="px-5 py-2.5 text-sm font-medium rounded-lg bg-[#3E4A35] text-white hover:bg-[#2C3427] dark:bg-[#E7E5DC] dark:text-[#141712] transition-colors cursor-pointer"
            >
              Load Starter Capsule
            </button>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <p className="mt-10 text-sm text-[#626A5B] dark:text-[#A4ACA0] text-center py-12">
          No garments match your current filters.
        </p>
      ) : (
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {filtered.map((item) => (
            <article
              key={item.id}
              className="glass-panel rounded-2xl overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5"
            >
              <div className="relative aspect-[4/3] bg-[#EAE8E0] dark:bg-[#1A1E18] overflow-hidden">
                <SafeImage
                  src={item.imageUrl}
                  alt={item.name}
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => onUpdate(item.id, { isFavorite: !item.isFavorite })}
                  aria-label={item.isFavorite ? 'Remove favorite' : 'Favorite item'}
                  className="absolute top-3 right-3 p-2 rounded-full bg-white/85 dark:bg-[#141712]/80 text-[#1D221A] dark:text-[#F2F1EC] hover:scale-105 transition-transform cursor-pointer"
                >
                  <Heart
                    className={`w-4 h-4 ${
                      item.isFavorite ? 'fill-[#A67432] text-[#A67432]' : ''
                    }`}
                  />
                </button>
              </div>

              <div className="p-4 flex flex-col flex-1">
                <p className="text-[11px] font-mono text-[#626A5B] dark:text-[#A4ACA0]">
                  {item.category} · {item.color} · {item.status}
                </p>
                <h3 className="mt-1 text-base font-medium text-[#1D221A] dark:text-[#F2F1EC] leading-snug">
                  {item.name}
                </h3>
                <p className="mt-1 text-xs text-[#5C6457] dark:text-[#A8AFA2]">
                  {item.style} · {item.seasons.slice(0, 3).join(', ')}
                </p>
                <p className="mt-1 text-xs font-mono tabular-nums text-[#6B7364] dark:text-[#98A093]">
                  Worn {item.wearCount || 0}×
                  {item.lastWornDate ? ` · Last ${item.lastWornDate}` : ''}
                </p>

                <div className="mt-4 pt-3 border-t border-[#1D221A]/8 dark:border-white/8 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdate(item.id, {
                          status: item.status === 'In Laundry' ? 'Ready' : 'In Laundry',
                        })
                      }
                      className="font-medium text-[#3E4A35] dark:text-[#E2B474] hover:underline cursor-pointer"
                    >
                      {item.status === 'In Laundry' ? 'Mark Ready' : 'Send Laundry'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onSendToTryOn(item)}
                      className="text-[#4F574A] dark:text-[#B8BDB2] hover:text-[#1D221A] dark:hover:text-white cursor-pointer"
                    >
                      Try On
                    </button>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setEditing(item)}
                      aria-label={`Edit ${item.name}`}
                      className="p-1.5 rounded hover:bg-[#1D221A]/5 dark:hover:bg-white/10 text-[#5C6457] dark:text-[#A8AFA2] cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(item.id)}
                      aria-label={`Delete ${item.name}`}
                      className="p-1.5 rounded hover:bg-red-500/10 text-[#5C6457] hover:text-red-700 dark:hover:text-red-300 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Duplicate Warning Modal */}
      {duplicateWarning && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="glass-panel bg-[#FAF9F6] dark:bg-[#181C16] max-w-md w-full rounded-2xl p-6">
            <h3 className="font-serif text-xl text-[#1D221A] dark:text-[#F2F1EC]">
              Possible duplicate garment
            </h3>
            <p className="mt-2 text-sm text-[#4F574A] dark:text-[#B8BDB2]">
              This photograph looks very similar to{' '}
              <strong>{duplicateWarning.existing.name}</strong> already in your closet.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <SafeImage
                src={duplicateWarning.existing.imageUrl}
                alt={duplicateWarning.existing.name}
                className="aspect-[4/3] w-full object-cover rounded-lg"
              />
              <img
                src={duplicateWarning.pendingDataUrl}
                alt="Pending upload"
                className="aspect-[4/3] w-full object-cover rounded-lg"
              />
            </div>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setDuplicateWarning(null)}
                className="px-4 py-2 text-sm rounded-lg border border-[#1D221A]/15 dark:border-white/15 cursor-pointer"
              >
                Skip Upload
              </button>
              <button
                type="button"
                onClick={async () => {
                  const { pendingDataUrl, hash } = duplicateWarning;
                  setDuplicateWarning(null);
                  await processSingleDataUrl(pendingDataUrl, hash, true);
                }}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-[#3E4A35] text-white cursor-pointer"
              >
                Add Anyway
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Camera Modal */}
      {cameraOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="glass-panel bg-[#141712] text-white max-w-lg w-full rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-serif text-lg">Capture Garment</h3>
              <button type="button" onClick={closeCamera} className="p-1.5 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <video
              ref={videoRef}
              playsInline
              muted
              className="w-full aspect-[4/3] rounded-xl object-cover bg-black"
            />
            <div className="mt-4 flex justify-end gap-3">
              <button
                type="button"
                onClick={closeCamera}
                className="px-4 py-2 text-sm rounded-lg border border-white/20 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={captureCameraSnapshot}
                className="px-5 py-2 text-sm font-medium rounded-lg bg-[#E7E5DC] text-[#141712] cursor-pointer"
              >
                Take Photo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Garment Modal */}
      {editing && (
        <EditGarmentModal
          item={editing}
          onClose={() => setEditing(null)}
          onSave={async (patch) => {
            await onUpdate(editing.id, patch);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

function EditGarmentModal({
  item,
  onClose,
  onSave,
}: {
  item: WardrobeItem;
  onClose: () => void;
  onSave: (patch: Partial<WardrobeItem>) => Promise<void>;
}) {
  const [name, setName] = useState(item.name);
  const [category, setCategory] = useState<ClothingCategory>(item.category);
  const [color, setColor] = useState(item.color);
  const [pattern, setPattern] = useState(item.pattern);
  const [style, setStyle] = useState(item.style);
  const [brand, setBrand] = useState(item.brand || '');
  const [size, setSize] = useState(item.size || '');
  const [status, setStatus] = useState<GarmentStatus>(item.status);
  const [seasons, setSeasons] = useState<string[]>(item.seasons);
  const [occasions, setOccasions] = useState<string[]>(item.occasions);
  const [careNotes, setCareNotes] = useState(item.careNotes || '');
  const [saving, setSaving] = useState(false);

  const toggleArr = (arr: string[], val: string, max: number) =>
    arr.includes(val) ? arr.filter((x) => x !== val) : arr.length < max ? [...arr, val] : arr;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
      <div className="bg-[#FAF9F6] dark:bg-[#181C16] border border-[#1D221A]/10 dark:border-white/10 max-w-lg w-full rounded-2xl p-6 my-8">
        <div className="flex items-center justify-between">
          <h3 className="font-serif text-xl text-[#1D221A] dark:text-[#F2F1EC]">
            Edit Garment Details
          </h3>
          <button type="button" onClick={onClose} className="p-1.5 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setSaving(true);
            await onSave({
              name,
              category,
              color,
              pattern,
              style,
              brand,
              size,
              status,
              seasons,
              occasions,
              careNotes,
            });
            setSaving(false);
          }}
          className="mt-4 space-y-3.5 text-sm"
        >
          <label className="block">
            <span className="text-xs text-[#626A5B] dark:text-[#A4ACA0]">Name</span>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full px-3 py-2 rounded-lg border border-[#1D221A]/15 dark:border-white/15 bg-transparent"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs text-[#626A5B] dark:text-[#A4ACA0]">Category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ClothingCategory)}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-[#1D221A]/15 dark:border-white/15 bg-transparent"
              >
                {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs text-[#626A5B] dark:text-[#A4ACA0]">Availability</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as GarmentStatus)}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-[#1D221A]/15 dark:border-white/15 bg-transparent"
              >
                <option value="Ready">Ready</option>
                <option value="In Laundry">In Laundry</option>
                <option value="Borrowed">Borrowed</option>
              </select>
            </label>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <label className="block">
              <span className="text-xs text-[#626A5B] dark:text-[#A4ACA0]">Color</span>
              <input
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-[#1D221A]/15 dark:border-white/15 bg-transparent"
              />
            </label>
            <label className="block">
              <span className="text-xs text-[#626A5B] dark:text-[#A4ACA0]">Pattern</span>
              <input
                value={pattern}
                onChange={(e) => setPattern(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-[#1D221A]/15 dark:border-white/15 bg-transparent"
              />
            </label>
            <label className="block">
              <span className="text-xs text-[#626A5B] dark:text-[#A4ACA0]">Size</span>
              <input
                value={size}
                onChange={(e) => setSize(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-[#1D221A]/15 dark:border-white/15 bg-transparent"
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs text-[#626A5B] dark:text-[#A4ACA0]">Style</span>
              <input
                value={style}
                onChange={(e) => setStyle(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-[#1D221A]/15 dark:border-white/15 bg-transparent"
              />
            </label>
            <label className="block">
              <span className="text-xs text-[#626A5B] dark:text-[#A4ACA0]">Brand</span>
              <input
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-[#1D221A]/15 dark:border-white/15 bg-transparent"
              />
            </label>
          </div>
          <div>
            <span className="text-xs text-[#626A5B] dark:text-[#A4ACA0]">Seasons</span>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {SEASONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSeasons(toggleArr(seasons, s, 4))}
                  className={`px-3 py-1 text-xs rounded-md border cursor-pointer ${
                    seasons.includes(s)
                      ? 'bg-[#3E4A35] text-white border-[#3E4A35]'
                      : 'border-[#1D221A]/15 dark:border-white/15'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
          <div>
            <span className="text-xs text-[#626A5B] dark:text-[#A4ACA0]">Occasions</span>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {OCCASIONS.map((o) => (
                <button
                  key={o}
                  type="button"
                  onClick={() => setOccasions(toggleArr(occasions, o, 6))}
                  className={`px-3 py-1 text-xs rounded-md border cursor-pointer ${
                    occasions.includes(o)
                      ? 'bg-[#3E4A35] text-white border-[#3E4A35]'
                      : 'border-[#1D221A]/15 dark:border-white/15'
                  }`}
                >
                  {o}
                </button>
              ))}
            </div>
          </div>
          <label className="block">
            <span className="text-xs text-[#626A5B] dark:text-[#A4ACA0]">Care notes</span>
            <input
              value={careNotes}
              onChange={(e) => setCareNotes(e.target.value)}
              className="mt-1 w-full px-3 py-2 rounded-lg border border-[#1D221A]/15 dark:border-white/15 bg-transparent"
            />
          </label>
          <div className="pt-3 flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm rounded-lg border border-[#1D221A]/15 dark:border-white/15 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-medium rounded-lg bg-[#3E4A35] text-white cursor-pointer"
            >
              {saving ? 'Saving…' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
