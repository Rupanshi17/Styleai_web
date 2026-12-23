import type { User } from 'firebase/auth';
import { Bell, Menu, X } from 'lucide-react';
import { useState } from 'react';
import type { AppView } from '../types.ts';

interface HeaderProps {
  view: AppView;
  onNavigate: (view: AppView) => void;
  user: User | null;
  unreadCount: number;
  onOpenSignIn: () => void;
  onOpenNotifications: () => void;
}

const NAV_ITEMS: Array<{ id: AppView; label: string }> = [
  { id: 'wardrobe', label: 'Wardrobe' },
  { id: 'outfits', label: 'Outfits' },
  { id: 'planner', label: 'Planner' },
  { id: 'try-on', label: 'Try-On' },
  { id: 'assistant', label: 'Stylist' },
];

export function Header({
  view,
  onNavigate,
  user,
  unreadCount,
  onOpenSignIn,
  onOpenNotifications,
}: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 glass-bar">
      <div className="max-w-[1360px] mx-auto px-5 md:px-10 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => {
            onNavigate('home');
            setMobileOpen(false);
          }}
          className="font-serif text-xl font-medium tracking-tight text-[#1D221A] dark:text-[#F2F1EC] whitespace-nowrap shrink-0 cursor-pointer"
        >
          StyleAI
        </button>

        {/* Zone 2: 5 clean single-line text nav links */}
        <nav className="hidden md:flex items-center gap-7" aria-label="Primary">
          {NAV_ITEMS.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'text-[#1D221A] dark:text-[#F2F1EC]'
                    : 'text-[#5C6457] dark:text-[#A8AFA2] hover:text-[#1D221A] dark:hover:text-[#F2F1EC]'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute left-0 right-0 -bottom-0.5 h-[1.5px] bg-[#3E4A35] dark:bg-[#C69352]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Primary Account Action */}
        <div className="flex items-center gap-2 shrink-0">
          {user ? (
            <>
              <button
                type="button"
                onClick={onOpenNotifications}
                aria-label="Notifications"
                className="relative p-2 rounded-lg text-[#4D5548] dark:text-[#C5CBBF] hover:bg-[#1D221A]/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" strokeWidth={1.75} />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 text-[10px] font-mono leading-none text-[#A67432] dark:text-[#E2B474]">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('profile')}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-[#3E4A35] text-white hover:bg-[#2C3427] dark:bg-[#E7E5DC] dark:text-[#141712] dark:hover:bg-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {user.displayName?.split(' ')[0] || 'Profile'}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onOpenSignIn}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-[#3E4A35] text-white hover:bg-[#2C3427] dark:bg-[#E7E5DC] dark:text-[#141712] dark:hover:bg-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          )}
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? 'Close navigation' : 'Open navigation'}
            className="md:hidden p-2 rounded-lg text-[#1D221A] dark:text-[#F2F1EC] hover:bg-[#1D221A]/5 dark:hover:bg-white/10"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu */}
      {mobileOpen && (
        <div className="md:hidden border-t border-[#1D221A]/10 dark:border-white/10 px-5 py-3 flex flex-col gap-1 bg-[#FAF9F6]/95 dark:bg-[#141712]/95">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onNavigate(item.id);
                setMobileOpen(false);
              }}
              className={`text-left py-2.5 text-sm font-medium border-b border-[#1D221A]/5 dark:border-white/5 last:border-0 ${
                view === item.id
                  ? 'text-[#3E4A35] dark:text-[#E2B474]'
                  : 'text-[#4D5548] dark:text-[#C5CBBF]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </header>
  );
}
