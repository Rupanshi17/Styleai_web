import { useEffect, useState } from 'react';
import { Download, LogOut, Moon, Sun, Trash2 } from 'lucide-react';
import { signOutUser } from '../firebase.ts';
import type { BudgetTier, PlanTier, UserProfile, WeatherSnapshot } from '../types.ts';

interface ProfileViewProps {
  profile: UserProfile | null;
  weather: WeatherSnapshot | null;
  signedIn: boolean;
  onRequireAuth: (reason: string) => void;
  onSaveProfile: (patch: Partial<UserProfile>) => Promise<void>;
  onExportData: () => void;
  onDeleteAccount: () => Promise<void>;
}

const BUDGETS: BudgetTier[] = [
  'Thrift & Mindful',
  'Mid-Range',
  'Contemporary',
  'Luxury',
];

export function ProfileView({
  profile,
  weather,
  signedIn,
  onRequireAuth,
  onSaveProfile,
  onExportData,
  onDeleteAccount,
}: ProfileViewProps) {
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [city, setCity] = useState(profile?.city || 'London');
  const [topSize, setTopSize] = useState(profile?.topSize || 'M');
  const [bottomSize, setBottomSize] = useState(profile?.bottomSize || 'M');
  const [shoeSize, setShoeSize] = useState(profile?.shoeSize || '39');
  const [colors, setColors] = useState((profile?.preferredColors || []).join(', '));
  const [styles, setStyles] = useState((profile?.fashionStyles || []).join(', '));
  const [occasions, setOccasions] = useState(
    (profile?.preferredOccasions || []).join(', ')
  );
  const [budgetTier, setBudgetTier] = useState<BudgetTier>(
    profile?.budgetTier || 'Contemporary'
  );
  const [repeatDays, setRepeatDays] = useState(profile?.repetitionLimitDays || 7);
  const [notifyDaily, setNotifyDaily] = useState(profile?.notifyDaily ?? true);
  const [notifyWeather, setNotifyWeather] = useState(profile?.notifyWeather ?? true);
  const [notifyLaundry, setNotifyLaundry] = useState(profile?.notifyLaundry ?? true);
  const [notifyEvents, setNotifyEvents] = useState(profile?.notifyEvents ?? true);
  const [privacyPublic, setPrivacyPublic] = useState(
    profile?.privacyPublicLookbook ?? false
  );
  const [savedNotice, setSavedNotice] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName || '');
    setCity(profile.city || 'London');
    setTopSize(profile.topSize || 'M');
    setBottomSize(profile.bottomSize || 'M');
    setShoeSize(profile.shoeSize || '39');
    setColors((profile.preferredColors || []).join(', '));
    setStyles((profile.fashionStyles || []).join(', '));
    setOccasions((profile.preferredOccasions || []).join(', '));
    setBudgetTier(profile.budgetTier || 'Contemporary');
    setRepeatDays(profile.repetitionLimitDays || 7);
    setNotifyDaily(profile.notifyDaily ?? true);
    setNotifyWeather(profile.notifyWeather ?? true);
    setNotifyLaundry(profile.notifyLaundry ?? true);
    setNotifyEvents(profile.notifyEvents ?? true);
    setPrivacyPublic(profile.privacyPublicLookbook ?? false);
  }, [profile]);

  if (!signedIn || !profile) {
    return (
      <div className="max-w-xl mx-auto px-5 py-20 text-center">
        <div className="glass-panel rounded-2xl p-10">
          <h1 className="font-serif text-3xl text-[#1D221A] dark:text-[#F2F1EC]">
            Your Style Profile
          </h1>
          <p className="mt-3 text-sm text-[#4F574A] dark:text-[#B8BDB2]">
            Sign in with Google to save sizes, preferred colors, city weather, notification
            controls, and export your wardrobe data.
          </p>
          <button
            type="button"
            onClick={() => onRequireAuth('Sign in to manage your StyleAI profile.')}
            className="mt-6 px-6 py-2.5 text-sm font-medium rounded-lg bg-[#3E4A35] text-white cursor-pointer"
          >
            Sign In with Google
          </button>
        </div>
      </div>
    );
  }

  const splitCsv = (val: string, max: number) =>
    val
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, max);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    await onSaveProfile({
      displayName: displayName.trim().slice(0, 100),
      city: city.trim().slice(0, 100) || 'London',
      topSize: topSize.trim().slice(0, 20),
      bottomSize: bottomSize.trim().slice(0, 20),
      shoeSize: shoeSize.trim().slice(0, 20),
      preferredColors: splitCsv(colors, 12),
      fashionStyles: splitCsv(styles, 10),
      preferredOccasions: splitCsv(occasions, 10),
      budgetTier,
      repetitionLimitDays: Math.max(1, Math.min(60, Number(repeatDays) || 7)),
      notifyDaily,
      notifyWeather,
      notifyLaundry,
      notifyEvents,
      privacyPublicLookbook: privacyPublic,
    });
    setSavedNotice('Preferences updated.');
    setTimeout(() => setSavedNotice(''), 2500);
  }

  return (
    <div className="max-w-[960px] mx-auto px-5 md:px-10 py-10 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-[#1D221A]/10 dark:border-white/10">
        <div>
          <p className="font-mono text-xs text-[#626A5B] dark:text-[#A4ACA0]">
            {profile.email} · {profile.planTier}
          </p>
          <h1 className="mt-2 font-serif text-3xl md:text-4xl font-normal text-[#1D221A] dark:text-[#F2F1EC]">
            Profile &amp; Settings
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              onSaveProfile({
                theme: profile.theme === 'dark' ? 'light' : 'dark',
              })
            }
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg glass-panel cursor-pointer"
          >
            {profile.theme === 'dark' ? (
              <>
                <Sun className="w-3.5 h-3.5" /> Light Mode
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5" /> Dark Mode
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => signOutUser()}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#1D221A]/15 dark:border-white/15 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </div>

      <form onSubmit={save} className="glass-panel rounded-2xl p-6 space-y-5 text-sm">
        <h2 className="font-serif text-xl text-[#1D221A] dark:text-[#F2F1EC]">
          Personalization &amp; Sizing
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block">
            <span className="text-xs text-[#626A5B] dark:text-[#A4ACA0]">Display name</span>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="mt-1 w-full px-3 py-2 rounded-lg border border-[#1D221A]/15 dark:border-white/15 bg-transparent"
            />
          </label>
          <label className="block">
            <span className="text-xs text-[#626A5B] dark:text-[#A4ACA0]">
              City (for live weather advice)
            </span>
            <input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="mt-1 w-full px-3 py-2 rounded-lg border border-[#1D221A]/15 dark:border-white/15 bg-transparent"
            />
          </label>
        </div>

        {weather && (
          <p className="text-xs font-mono text-[#626A5B] dark:text-[#A4ACA0]">
            Current weather in {weather.city}: {weather.temperatureC}°C, {weather.condition}.{' '}
            {weather.styleTip}
          </p>
        )}

        <div className="grid grid-cols-3 gap-4">
          <label className="block">
            <span className="text-xs text-[#626A5B] dark:text-[#A4ACA0]">Top size</span>
            <input
              value={topSize}
              onChange={(e) => setTopSize(e.target.value)}
              className="mt-1 w-full px-3 py-2 rounded-lg border border-[#1D221A]/15 dark:border-white/15 bg-transparent"
            />
          </label>
          <label className="block">
            <span className="text-xs text-[#626A5B] dark:text-[#A4ACA0]">Bottom size</span>
            <input
              value={bottomSize}
              onChange={(e) => setBottomSize(e.target.value)}
              className="mt-1 w-full px-3 py-2 rounded-lg border border-[#1D221A]/15 dark:border-white/15 bg-transparent"
            />
          </label>
          <label className="block">
            <span className="text-xs text-[#626A5B] dark:text-[#A4ACA0]">Shoe size</span>
            <input
              value={shoeSize}
              onChange={(e) => setShoeSize(e.target.value)}
              className="mt-1 w-full px-3 py-2 rounded-lg border border-[#1D221A]/15 dark:border-white/15 bg-transparent"
            />
          </label>
        </div>

        <label className="block">
          <span className="text-xs text-[#626A5B] dark:text-[#A4ACA0]">
            Preferred colors (comma separated)
          </span>
          <input
            value={colors}
            onChange={(e) => setColors(e.target.value)}
            className="mt-1 w-full px-3 py-2 rounded-lg border border-[#1D221A]/15 dark:border-white/15 bg-transparent"
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block">
            <span className="text-xs text-[#626A5B] dark:text-[#A4ACA0]">Fashion styles</span>
            <input
              value={styles}
              onChange={(e) => setStyles(e.target.value)}
              className="mt-1 w-full px-3 py-2 rounded-lg border border-[#1D221A]/15 dark:border-white/15 bg-transparent"
            />
          </label>
          <label className="block">
            <span className="text-xs text-[#626A5B] dark:text-[#A4ACA0]">
              Preferred occasions
            </span>
            <input
              value={occasions}
              onChange={(e) => setOccasions(e.target.value)}
              className="mt-1 w-full px-3 py-2 rounded-lg border border-[#1D221A]/15 dark:border-white/15 bg-transparent"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block">
            <span className="text-xs text-[#626A5B] dark:text-[#A4ACA0]">Budget preference</span>
            <select
              value={budgetTier}
              onChange={(e) => setBudgetTier(e.target.value as BudgetTier)}
              className="mt-1 w-full px-3 py-2 rounded-lg border border-[#1D221A]/15 dark:border-white/15 bg-transparent"
            >
              {BUDGETS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-xs text-[#626A5B] dark:text-[#A4ACA0]">
              Outfit repetition guard (days)
            </span>
            <input
              type="number"
              min={1}
              max={60}
              value={repeatDays}
              onChange={(e) => setRepeatDays(Number(e.target.value))}
              className="mt-1 w-full px-3 py-2 rounded-lg border border-[#1D221A]/15 dark:border-white/15 bg-transparent tabular-nums"
            />
          </label>
        </div>

        <div className="pt-3 border-t border-[#1D221A]/8 dark:border-white/8 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={notifyDaily}
              onChange={(e) => setNotifyDaily(e.target.checked)}
            />
            Daily outfit suggestion reminders
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={notifyWeather}
              onChange={(e) => setNotifyWeather(e.target.checked)}
            />
            Live weather alerts
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={notifyLaundry}
              onChange={(e) => setNotifyLaundry(e.target.checked)}
            />
            Laundry conflict warnings
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={notifyEvents}
              onChange={(e) => setNotifyEvents(e.target.checked)}
            />
            Calendar event reminders
          </label>
          <label className="flex items-center gap-2 sm:col-span-2">
            <input
              type="checkbox"
              checked={privacyPublic}
              onChange={(e) => setPrivacyPublic(e.target.checked)}
            />
            Allow shareable lookbook links
          </label>
        </div>

        <div className="flex items-center gap-4 pt-2">
          <button
            type="submit"
            className="px-5 py-2.5 text-sm font-medium rounded-lg bg-[#3E4A35] text-white hover:bg-[#2C3427] dark:bg-[#E7E5DC] dark:text-[#141712] cursor-pointer"
          >
            Save Preferences
          </button>
          {savedNotice && (
            <span className="text-xs text-[#3E4A35] dark:text-[#E2B474]">
              {savedNotice}
            </span>
          )}
        </div>
      </form>

      {/* Subscription Plan & Data Controls */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="glass-panel rounded-2xl p-6">
          <h2 className="font-serif text-xl text-[#1D221A] dark:text-[#F2F1EC]">
            Subscription Plan
          </h2>
          <p className="mt-2 text-sm text-[#4F574A] dark:text-[#B8BDB2]">
            Active tier: <strong>{profile.planTier}</strong>
          </p>
          <div className="mt-4 flex gap-2">
            {(['Studio Free', 'Atelier Pro'] as PlanTier[]).map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => onSaveProfile({ planTier: tier })}
                className={`px-3.5 py-2 text-xs font-medium rounded-lg border cursor-pointer ${
                  profile.planTier === tier
                    ? 'bg-[#3E4A35] text-white border-[#3E4A35]'
                    : 'border-[#1D221A]/15 dark:border-white/15'
                }`}
              >
                {tier}
              </button>
            ))}
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-6 space-y-4">
          <h2 className="font-serif text-xl text-[#1D221A] dark:text-[#F2F1EC]">
            Data &amp; Privacy
          </h2>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onExportData}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-[#1D221A]/15 dark:border-white/15 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export JSON
            </button>
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-red-500/30 text-red-700 dark:text-red-300 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete All Data
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await onDeleteAccount();
                    setConfirmDelete(false);
                    await signOutUser();
                  }}
                  className="px-3.5 py-2 text-xs font-medium rounded-lg bg-red-700 text-white cursor-pointer"
                >
                  Confirm Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-3 py-2 text-xs cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
