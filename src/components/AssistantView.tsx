import { useEffect, useRef, useState } from 'react';
import { Send, Trash2 } from 'lucide-react';
import { getAuthHeader } from '../firebase.ts';
import type {
  ChatMessage,
  PlannerEvent,
  UserProfile,
  WardrobeItem,
  WeatherSnapshot,
} from '../types.ts';

interface AssistantViewProps {
  messages: ChatMessage[];
  wardrobe: WardrobeItem[];
  plannerEvents: PlannerEvent[];
  profile: UserProfile | null;
  weather: WeatherSnapshot | null;
  signedIn: boolean;
  onRequireAuth: (reason: string) => void;
  onAppendMessage: (role: 'user' | 'assistant', content: string) => Promise<unknown>;
  onClearChat: () => Promise<void>;
}

const STARTER_PROMPTS = [
  'What should I wear today given the weather?',
  'Coordinate a smart dinner look from my ready items.',
  'Which color gaps are holding my wardrobe back?',
  'Help me pack a 3-day weekend capsule from my closet.',
];

export function AssistantView({
  messages,
  wardrobe,
  plannerEvents,
  profile,
  weather,
  signedIn,
  onRequireAuth,
  onAppendMessage,
  onClearChat,
}: AssistantViewProps) {
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, busy]);

  async function send(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (!signedIn) {
      onRequireAuth('Sign in to chat with your closet-aware AI fashion stylist.');
      return;
    }

    setInput('');
    setError('');
    setBusy(true);

    try {
      await onAppendMessage('user', trimmed);
      const history = [
        ...messages.slice(-14).map((m) => ({ role: m.role, content: m.content })),
        { role: 'user' as const, content: trimmed },
      ];

      const wardrobeSummary = wardrobe
        .slice(0, 50)
        .map(
          (w) =>
            `- ${w.name} (${w.category}, ${w.color}, ${w.style}, seasons: ${w.seasons.join('/')}, status: ${w.status})`
        )
        .join('\n');

      const upcomingEvents = plannerEvents
        .filter((e) => !e.worn)
        .slice(0, 8)
        .map((e) => `- ${e.date}: ${e.title} (${e.occasion})`)
        .join('\n');

      const res = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(await getAuthHeader()),
        },
        body: JSON.stringify({
          messages: history,
          context: {
            wardrobeSummary,
            upcomingEvents,
            weatherSummary: weather
              ? `${weather.city}: ${weather.temperatureC}°C, feels ${weather.feelsLikeC}°C, ${weather.condition}. ${weather.styleTip}`
              : undefined,
            preferencesSummary: profile
              ? `Styles: ${profile.fashionStyles?.join(', ') || 'Minimalist'}; Colors: ${
                  profile.preferredColors?.join(', ') || 'Neutrals'
                }; Budget: ${profile.budgetTier}.`
              : undefined,
          },
        }),
      });
      const data = (await res.json()) as { reply?: string; error?: string };
      if (!res.ok || !data.reply) {
        throw new Error(data.error || 'Stylist could not reply right now.');
      }
      await onAppendMessage('assistant', data.reply);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach stylist.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-[960px] mx-auto px-5 md:px-10 py-10 flex flex-col min-h-[calc(100vh-4rem)]">
      <div className="flex items-end justify-between gap-4 pb-6 border-b border-[#1D221A]/10 dark:border-white/10">
        <div>
          <p className="font-mono text-xs text-[#626A5B] dark:text-[#A4ACA0]">
            Personal Stylist · {wardrobe.length} wardrobe items in context
          </p>
          <h1 className="mt-2 font-serif text-3xl md:text-4xl font-normal text-[#1D221A] dark:text-[#F2F1EC]">
            AI Fashion Assistant
          </h1>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={onClearChat}
            className="inline-flex items-center gap-1.5 text-xs text-[#6B7364] hover:text-red-700 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear chat
          </button>
        )}
      </div>

      {/* Chat Stream */}
      <div className="flex-1 py-6 space-y-4 overflow-y-auto">
        {messages.length === 0 && (
          <div className="glass-panel rounded-2xl p-8">
            <p className="font-serif text-xl text-[#1D221A] dark:text-[#F2F1EC]">
              Ask anything about styling, pairing, or planning.
            </p>
            <p className="mt-2 text-sm text-[#4F574A] dark:text-[#B8BDB2]">
              Responses automatically read your uploaded closet, laundry status, upcoming
              calendar events, and {weather ? `${weather.city} weather (${weather.temperatureC}°C)` : 'local forecast'}.
            </p>
            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {STARTER_PROMPTS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => send(p)}
                  className="text-left p-3.5 rounded-xl border border-[#1D221A]/10 dark:border-white/10 text-sm text-[#1D221A] dark:text-[#F2F1EC] hover:bg-[#1D221A]/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                m.role === 'user'
                  ? 'bg-[#3E4A35] text-white dark:bg-[#E7E5DC] dark:text-[#141712]'
                  : 'glass-panel text-[#1D221A] dark:text-[#F2F1EC]'
              }`}
            >
              {m.content}
            </div>
          </div>
        ))}

        {busy && (
          <div className="flex justify-start">
            <div className="glass-panel rounded-2xl px-4 py-3 text-xs text-[#626A5B] dark:text-[#A4ACA0]">
              Thinking through your wardrobe…
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {error && (
        <p className="mb-3 text-xs text-red-700 dark:text-red-300 bg-red-500/10 border border-red-500/20 rounded-xl p-3">
          {error}
        </p>
      )}

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
        className="glass-panel rounded-2xl p-2 flex items-center gap-2"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about an occasion, color pairing, or garment…"
          className="flex-1 px-3 py-2.5 text-sm bg-transparent text-[#1D221A] dark:text-[#F2F1EC] placeholder:text-[#6B7364] focus:outline-none"
        />
        <button
          type="submit"
          disabled={busy || !input.trim()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#3E4A35] text-white text-sm font-medium hover:bg-[#2C3427] dark:bg-[#E7E5DC] dark:text-[#141712] disabled:opacity-50 cursor-pointer"
        >
          <Send className="w-4 h-4" />
          Send
        </button>
      </form>
    </div>
  );
}
