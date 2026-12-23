import { Bell, Check, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import type { AppNotification, AppView } from '../types.ts';

interface NotificationDrawerProps {
  open: boolean;
  onClose: () => void;
  notifications: AppNotification[];
  onMarkRead: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onNavigate: (view: AppView) => void;
}

export function NotificationDrawer({
  open,
  onClose,
  notifications,
  onMarkRead,
  onDelete,
  onNavigate,
}: NotificationDrawerProps) {
  const [browserPerm, setBrowserPerm] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  if (!open) return null;

  async function requestBrowserAlerts() {
    if (typeof Notification === 'undefined') return;
    const perm = await Notification.requestPermission();
    setBrowserPerm(perm);
    if (perm === 'granted') {
      new Notification('StyleAI reminders enabled', {
        body: 'You will receive outfit weather tips and laundry alerts.',
      });
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/35 backdrop-blur-[2px]">
      <div className="w-full max-w-md h-full bg-[#FAF9F6] dark:bg-[#141712] border-l border-[#1D221A]/10 dark:border-white/10 p-6 flex flex-col">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#3E4A35] dark:text-[#E2B474]" />
            <h2 className="font-serif text-xl text-[#1D221A] dark:text-[#F2F1EC]">
              Reminders &amp; Alerts
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notifications"
            className="p-2 rounded-lg text-[#5C6457] dark:text-[#A8AFA2] hover:bg-[#1D221A]/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {browserPerm !== 'granted' && browserPerm !== 'unsupported' && (
          <div className="mt-4 p-3.5 rounded-xl glass-panel flex items-center justify-between gap-3">
            <p className="text-xs text-[#4F574A] dark:text-[#B8BDB2]">
              Enable browser notifications for daily outfit and weather reminders.
            </p>
            <button
              type="button"
              onClick={requestBrowserAlerts}
              className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#3E4A35] text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              Enable
            </button>
          </div>
        )}

        <div className="mt-5 flex-1 overflow-y-auto space-y-3 pr-1">
          {notifications.length === 0 ? (
            <div className="py-16 text-center text-sm text-[#6B7364] dark:text-[#98A093]">
              No active alerts. Weather shifts, laundry conflicts, and scheduled
              events appear here.
            </div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={`p-4 rounded-xl border transition-colors ${
                  n.read
                    ? 'border-[#1D221A]/8 dark:border-white/8 opacity-70'
                    : 'border-[#3E4A35]/25 dark:border-[#C69352]/35 bg-white/70 dark:bg-white/[0.04]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-mono uppercase tracking-wider text-[#626A5B] dark:text-[#A4ACA0]">
                      {n.kind}
                    </p>
                    <p className="mt-0.5 text-sm font-medium text-[#1D221A] dark:text-[#F2F1EC]">
                      {n.title}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#4F574A] dark:text-[#B8BDB2]">
                      {n.body}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {!n.read && (
                      <button
                        type="button"
                        onClick={() => onMarkRead(n.id)}
                        aria-label="Mark as read"
                        className="p-1.5 rounded hover:bg-[#1D221A]/8 dark:hover:bg-white/10 text-[#3E4A35] dark:text-[#E2B474] cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDelete(n.id)}
                      aria-label="Delete alert"
                      className="p-1.5 rounded hover:bg-red-500/10 text-[#6B7364] hover:text-red-700 dark:hover:text-red-300 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                {n.actionView && (
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate(n.actionView as AppView);
                      onClose();
                    }}
                    className="mt-2.5 text-xs font-medium text-[#3E4A35] dark:text-[#E2B474] underline underline-offset-4 cursor-pointer"
                  >
                    Open {n.actionView}
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
