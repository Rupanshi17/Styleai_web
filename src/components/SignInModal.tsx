import { X } from 'lucide-react';
import { useState } from 'react';
import { signInWithGoogle } from '../firebase.ts';

interface SignInModalProps {
  open: boolean;
  onClose: () => void;
  reason?: string;
}

export function SignInModal({ open, onClose, reason }: SignInModalProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  async function handleGoogle() {
    setBusy(true);
    setError('');
    try {
      await signInWithGoogle();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not complete Google sign-in. Please allow popups and try again.'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="signin-title"
    >
      <div className="glass-panel max-w-md w-full rounded-2xl p-7 relative bg-[#FAF9F6]/95 dark:bg-[#181C16]/95">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign in"
          className="absolute top-4 right-4 p-2 rounded-lg text-[#5C6457] dark:text-[#A8AFA2] hover:bg-[#1D221A]/5 dark:hover:bg-white/10 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <p className="font-mono text-xs text-[#626A5B] dark:text-[#A4ACA0]">
          Private Wardrobe Account
        </p>
        <h2
          id="signin-title"
          className="mt-2 font-serif text-2xl font-normal text-[#1D221A] dark:text-[#F2F1EC]"
        >
          Sign in to StyleAI
        </h2>
        <p className="mt-2 text-sm text-[#4F574A] dark:text-[#B8BDB2] leading-relaxed">
          {reason ||
            'Sync your wardrobe photos, outfit lookbooks, weekly calendar, and studio virtual try-ons privately across sessions.'}
        </p>

        {error && (
          <p className="mt-4 text-xs text-red-700 dark:text-red-300 bg-red-500/10 border border-red-500/20 rounded-lg p-3">
            {error}
          </p>
        )}

        <button
          type="button"
          disabled={busy}
          onClick={handleGoogle}
          className="mt-6 w-full py-3 px-4 rounded-lg bg-[#3E4A35] text-white hover:bg-[#2C3427] dark:bg-[#E7E5DC] dark:text-[#141712] dark:hover:bg-white text-sm font-medium transition-colors disabled:opacity-60 cursor-pointer"
        >
          {busy ? 'Opening Google Sign-In…' : 'Continue with Google'}
        </button>

        <p className="mt-4 text-xs text-[#6B7364] dark:text-[#98A093] text-center">
          Your garments, notes, and studio images remain private to your account.
        </p>
      </div>
    </div>
  );
}
