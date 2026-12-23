import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type {
  Outfit,
  PlannerEvent,
  UserProfile,
  WardrobeItem,
} from '../types.ts';
import { SafeImage } from './SafeImage.tsx';

interface PlannerViewProps {
  events: PlannerEvent[];
  outfits: Outfit[];
  wardrobe: WardrobeItem[];
  profile: UserProfile | null;
  signedIn: boolean;
  initialOutfitId?: string | null;
  onClearInitialOutfit: () => void;
  onRequireAuth: (reason: string) => void;
  onSaveEvent: (
    ev: Omit<PlannerEvent, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
  ) => Promise<PlannerEvent | null>;
  onUpdateEvent: (id: string, patch: Partial<PlannerEvent>) => Promise<void>;
  onDeleteEvent: (id: string) => Promise<void>;
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function daysBetween(a: string, b: string): number {
  const da = new Date(`${a}T12:00:00`).getTime();
  const db = new Date(`${b}T12:00:00`).getTime();
  return Math.round(Math.abs(da - db) / 86_400_000);
}

export function PlannerView({
  events,
  outfits,
  wardrobe,
  profile,
  signedIn,
  initialOutfitId,
  onClearInitialOutfit,
  onRequireAuth,
  onSaveEvent,
  onUpdateEvent,
  onDeleteEvent,
}: PlannerViewProps) {
  const [mode, setMode] = useState<'day' | 'week' | 'month'>('week');
  const [anchor, setAnchor] = useState(() => new Date());
  const [modalOpen, setModalOpen] = useState(Boolean(initialOutfitId));

  const [formDate, setFormDate] = useState(toIsoDate(new Date()));
  const [formTitle, setFormTitle] = useState('');
  const [formOccasion, setFormOccasion] = useState('Work');
  const [formOutfitId, setFormOutfitId] = useState(
    initialOutfitId || outfits[0]?.id || ''
  );
  const [formReminder, setFormReminder] = useState(true);
  const [formTime, setFormTime] = useState('08:00');
  const [formNotes, setFormNotes] = useState('');

  useEffect(() => {
    if (initialOutfitId) {
      setFormOutfitId(initialOutfitId);
      setModalOpen(true);
    }
  }, [initialOutfitId]);

  const repeatLimit = profile?.repetitionLimitDays || 7;

  const conflictMap = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const ev of events) {
      const reasons: string[] = [];
      const outfit = outfits.find((o) => o.id === ev.outfitId);
      if (outfit) {
        const unavailable = outfit.itemIds
          .map((id) => wardrobe.find((w) => w.id === id))
          .filter((w): w is WardrobeItem => Boolean(w && w.status !== 'Ready'));
        if (unavailable.length > 0) {
          reasons.push(
            `Unavailable: ${unavailable.map((u) => `${u.name} (${u.status})`).join(', ')}`
          );
        }
        const repeatEv = events.find(
          (other) =>
            other.id !== ev.id &&
            other.outfitId === ev.outfitId &&
            daysBetween(other.date, ev.date) <= repeatLimit
        );
        if (repeatEv) {
          reasons.push(`Repeat within ${repeatLimit} days (also on ${repeatEv.date})`);
        }
      }
      if (reasons.length > 0) map.set(ev.id, reasons);
    }
    return map;
  }, [events, outfits, wardrobe, repeatLimit]);

  const weekDays = useMemo(() => {
    const start = new Date(anchor);
    const day = start.getDay();
    const diff = (day === 0 ? -6 : 1) - day;
    start.setDate(start.getDate() + diff);
    return Array.from({ length: 7 }).map((_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [anchor]);

  const monthDays = useMemo(() => {
    const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
    const last = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
    const padStart = first.getDay() === 0 ? 6 : first.getDay() - 1;
    const cells: Array<Date | null> = Array.from({ length: padStart }).map(() => null);
    for (let day = 1; day <= last.getDate(); day++) {
      cells.push(new Date(anchor.getFullYear(), anchor.getMonth(), day));
    }
    return cells;
  }, [anchor]);

  function stepDate(direction: -1 | 1) {
    const next = new Date(anchor);
    if (mode === 'day') next.setDate(next.getDate() + direction);
    if (mode === 'week') next.setDate(next.getDate() + direction * 7);
    if (mode === 'month') next.setMonth(next.getMonth() + direction);
    setAnchor(next);
  }

  function openNewFor(dateStr: string) {
    if (!signedIn) {
      onRequireAuth('Sign in to schedule outfits on your personal calendar.');
      return;
    }
    setFormDate(dateStr);
    setFormOutfitId(initialOutfitId || outfits[0]?.id || '');
    setModalOpen(true);
  }

  return (
    <div className="max-w-[1360px] mx-auto px-5 md:px-10 py-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[#1D221A]/10 dark:border-white/10">
        <div>
          <p className="font-mono text-xs text-[#626A5B] dark:text-[#A4ACA0]">
            Calendar · {events.length} scheduled plans
          </p>
          <h1 className="mt-2 font-serif text-3xl md:text-4xl font-normal text-[#1D221A] dark:text-[#F2F1EC]">
            Outfit Planner
          </h1>
          <p className="mt-2 text-sm text-[#4F574A] dark:text-[#B8BDB2] max-w-[56ch]">
            Plan ahead by day, week, or month with automatic laundry conflict warnings and
            a {repeatLimit}-day outfit repetition guard.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#1D221A]/[0.05] dark:bg-white/[0.06] rounded-xl">
            {(['day', 'week', 'month'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg capitalize cursor-pointer ${
                  mode === m
                    ? 'bg-white dark:bg-[#252A22] text-[#1D221A] dark:text-[#F2F1EC] shadow-sm'
                    : 'text-[#5C6457] dark:text-[#A8AFA2]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => openNewFor(toIsoDate(anchor))}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-[#3E4A35] text-white hover:bg-[#2C3427] dark:bg-[#E7E5DC] dark:text-[#141712] whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Schedule Outfit
          </button>
        </div>
      </div>

      {/* Period Navigation */}
      <div className="mt-6 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => stepDate(-1)}
            aria-label="Previous period"
            className="p-2 rounded-lg glass-panel cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setAnchor(new Date())}
            className="px-3 py-1.5 text-xs font-medium rounded-lg glass-panel cursor-pointer"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => stepDate(1)}
            aria-label="Next period"
            className="p-2 rounded-lg glass-panel cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
        <h2 className="font-serif text-xl text-[#1D221A] dark:text-[#F2F1EC]">
          {anchor.toLocaleDateString('en-US', {
            month: 'long',
            year: 'numeric',
            ...(mode === 'day' ? { day: 'numeric' } : {}),
          })}
        </h2>
      </div>

      {/* Day View */}
      {mode === 'day' && (
        <div className="mt-6 space-y-4">
          {events.filter((e) => e.date === toIsoDate(anchor)).length === 0 ? (
            <div className="glass-panel rounded-2xl p-10 text-center text-sm text-[#626A5B] dark:text-[#A4ACA0]">
              Nothing scheduled for {toIsoDate(anchor)}.
            </div>
          ) : (
            events
              .filter((e) => e.date === toIsoDate(anchor))
              .map((ev) => (
                <EventCard
                  key={ev.id}
                  ev={ev}
                  outfit={outfits.find((o) => o.id === ev.outfitId)}
                  wardrobe={wardrobe}
                  conflicts={conflictMap.get(ev.id) || []}
                  onToggleWorn={() => onUpdateEvent(ev.id, { worn: !ev.worn })}
                  onDelete={() => onDeleteEvent(ev.id)}
                />
              ))
          )}
        </div>
      )}

      {/* Week View */}
      {mode === 'week' && (
        <div className="mt-6 grid grid-cols-1 md:grid-cols-7 gap-3">
          {weekDays.map((d) => {
            const iso = toIsoDate(d);
            const dayEvents = events.filter((e) => e.date === iso);
            const isToday = iso === toIsoDate(new Date());
            return (
              <div
                key={iso}
                className={`glass-panel rounded-2xl p-3.5 min-h-[210px] flex flex-col ${
                  isToday ? 'ring-1 ring-[#3E4A35] dark:ring-[#C69352]' : ''
                }`}
              >
                <div className="flex items-center justify-between pb-2 border-b border-[#1D221A]/8 dark:border-white/8">
                  <span className="text-xs font-mono text-[#626A5B] dark:text-[#A4ACA0]">
                    {d.toLocaleDateString('en-US', { weekday: 'short' })}
                  </span>
                  <span className="text-sm font-mono tabular-nums font-medium text-[#1D221A] dark:text-[#F2F1EC]">
                    {d.getDate()}
                  </span>
                </div>
                <div className="mt-2.5 space-y-2 flex-1">
                  {dayEvents.map((ev) => {
                    const warnings = conflictMap.get(ev.id) || [];
                    return (
                      <div
                        key={ev.id}
                        className="p-2.5 rounded-lg bg-[#1D221A]/[0.04] dark:bg-white/[0.05] text-xs"
                      >
                        <p className="font-medium text-[#1D221A] dark:text-[#F2F1EC] line-clamp-1">
                          {ev.title}
                        </p>
                        <p className="text-[11px] text-[#626A5B] dark:text-[#A4ACA0] mt-0.5">
                          {ev.occasion}
                          {ev.worn ? ' · Worn' : ''}
                        </p>
                        {warnings.length > 0 && (
                          <p className="mt-1 text-[11px] text-[#8A5A1A] dark:text-[#E2B474] flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3 shrink-0" />
                            Conflict
                          </p>
                        )}
                        <div className="mt-1.5 flex items-center gap-2 text-[11px]">
                          <button
                            type="button"
                            onClick={() => onUpdateEvent(ev.id, { worn: !ev.worn })}
                            className="text-[#3E4A35] dark:text-[#E2B474] cursor-pointer"
                          >
                            {ev.worn ? 'Undo' : 'Mark worn'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteEvent(ev.id)}
                            className="text-[#6B7364] hover:text-red-700 cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => openNewFor(iso)}
                  className="mt-2 text-[11px] text-[#5C6457] dark:text-[#A8AFA2] hover:text-[#1D221A] dark:hover:text-white text-left cursor-pointer"
                >
                  + Add look
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Month View */}
      {mode === 'month' && (
        <div className="mt-6">
          <div className="grid grid-cols-7 gap-2 text-center text-xs font-mono text-[#626A5B] dark:text-[#A4ACA0] mb-2">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((w) => (
              <div key={w}>{w}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-2">
            {monthDays.map((d, idx) => {
              if (!d) return <div key={`empty-${idx}`} />;
              const iso = toIsoDate(d);
              const dayEvents = events.filter((e) => e.date === iso);
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => openNewFor(iso)}
                  className="glass-panel rounded-xl p-2 min-h-[82px] text-left flex flex-col hover:bg-white/90 dark:hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <span className="text-xs font-mono tabular-nums text-[#1D221A] dark:text-[#F2F1EC]">
                    {d.getDate()}
                  </span>
                  <div className="mt-1 space-y-0.5">
                    {dayEvents.slice(0, 2).map((ev) => (
                      <p
                        key={ev.id}
                        className={`text-[10px] truncate ${
                          (conflictMap.get(ev.id)?.length || 0) > 0
                            ? 'text-[#A67432]'
                            : 'text-[#3E4A35] dark:text-[#B8BDB2]'
                        }`}
                      >
                        {ev.title}
                      </p>
                    ))}
                    {dayEvents.length > 2 && (
                      <p className="text-[10px] text-[#6B7364]">
                        +{dayEvents.length - 2} more
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Schedule Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-[#FAF9F6] dark:bg-[#181C16] border border-[#1D221A]/10 dark:border-white/10 max-w-md w-full rounded-2xl p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-xl text-[#1D221A] dark:text-[#F2F1EC]">
                Schedule Outfit
              </h3>
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false);
                  onClearInitialOutfit();
                }}
                className="p-1.5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onSaveEvent({
                  date: formDate,
                  title: formTitle.trim() || `${formOccasion} Look`,
                  occasion: formOccasion,
                  outfitId: formOutfitId,
                  reminderEnabled: formReminder,
                  reminderTime: formTime,
                  notes: formNotes,
                  worn: false,
                });
                setFormTitle('');
                setFormNotes('');
                setModalOpen(false);
                onClearInitialOutfit();
              }}
              className="mt-4 space-y-3.5 text-sm"
            >
              <label className="block">
                <span className="text-xs text-[#626A5B] dark:text-[#A4ACA0]">Event title</span>
                <input
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="Client dinner, studio presentation…"
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-[#1D221A]/15 dark:border-white/15 bg-transparent"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs text-[#626A5B] dark:text-[#A4ACA0]">Date</span>
                  <input
                    type="date"
                    required
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-[#1D221A]/15 dark:border-white/15 bg-transparent"
                  />
                </label>
                <label className="block">
                  <span className="text-xs text-[#626A5B] dark:text-[#A4ACA0]">Occasion</span>
                  <input
                    value={formOccasion}
                    onChange={(e) => setFormOccasion(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-lg border border-[#1D221A]/15 dark:border-white/15 bg-transparent"
                  />
                </label>
              </div>
              <label className="block">
                <span className="text-xs text-[#626A5B] dark:text-[#A4ACA0]">Select outfit</span>
                <select
                  value={formOutfitId}
                  onChange={(e) => setFormOutfitId(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-[#1D221A]/15 dark:border-white/15 bg-transparent"
                >
                  <option value="">No specific outfit yet</option>
                  {outfits.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.title}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={formReminder}
                    onChange={(e) => setFormReminder(e.target.checked)}
                  />
                  Enable reminder
                </label>
                {formReminder && (
                  <input
                    type="time"
                    value={formTime}
                    onChange={(e) => setFormTime(e.target.value)}
                    className="px-2 py-1 text-xs rounded border border-[#1D221A]/15 dark:border-white/15 bg-transparent"
                  />
                )}
              </div>
              <label className="block">
                <span className="text-xs text-[#626A5B] dark:text-[#A4ACA0]">Notes</span>
                <input
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Optional dress code or layering reminder"
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-[#1D221A]/15 dark:border-white/15 bg-transparent"
                />
              </label>
              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setModalOpen(false);
                    onClearInitialOutfit();
                  }}
                  className="px-4 py-2 text-sm rounded-lg border border-[#1D221A]/15 dark:border-white/15 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-sm font-medium rounded-lg bg-[#3E4A35] text-white cursor-pointer"
                >
                  Save Plan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function EventCard({
  ev,
  outfit,
  wardrobe,
  conflicts,
  onToggleWorn,
  onDelete,
}: {
  ev: PlannerEvent;
  outfit?: Outfit;
  wardrobe: WardrobeItem[];
  conflicts: string[];
  onToggleWorn: () => void;
  onDelete: () => void;
}) {
  const pieces = (outfit?.itemIds || [])
    .map((id) => wardrobe.find((w) => w.id === id))
    .filter((x): x is WardrobeItem => Boolean(x));

  return (
    <div className="glass-panel rounded-2xl p-5 flex flex-col gap-3">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-mono text-[#626A5B] dark:text-[#A4ACA0]">
            {ev.date}
            {ev.reminderEnabled && ev.reminderTime ? ` · Reminder ${ev.reminderTime}` : ''}
            {` · ${ev.occasion}`}
          </p>
          <h3 className="mt-1 font-serif text-xl text-[#1D221A] dark:text-[#F2F1EC]">
            {ev.title}
          </h3>
          {outfit && (
            <p className="text-xs text-[#4F574A] dark:text-[#B8BDB2]">
              Outfit: {outfit.title}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleWorn}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border border-[#1D221A]/15 dark:border-white/15 cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {ev.worn ? 'Worn' : 'Mark Worn'}
          </button>
          <button
            type="button"
            onClick={onDelete}
            aria-label="Delete event"
            className="p-2 text-[#6B7364] hover:text-red-700 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {conflicts.length > 0 && (
        <div className="p-3 rounded-lg bg-[#A67432]/12 text-[#7A4E13] dark:text-[#E2B474] text-xs space-y-1">
          {conflicts.map((c, i) => (
            <p key={i} className="flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              {c}
            </p>
          ))}
        </div>
      )}

      {pieces.length > 0 && (
        <div className="flex flex-wrap gap-3">
          {pieces.map((p) => (
            <div key={p.id} className="w-24">
              <SafeImage
                src={p.imageUrl}
                alt={p.name}
                className="w-24 h-20 object-cover rounded-lg"
              />
              <p className="mt-1 text-[11px] truncate">{p.name}</p>
            </div>
          ))}
        </div>
      )}

      {ev.reminderEnabled && (
        <p className="text-xs text-[#626A5B] dark:text-[#A4ACA0] inline-flex items-center gap-1.5">
          <Bell className="w-3 h-3" /> Reminder active
        </p>
      )}
    </div>
  );
}
