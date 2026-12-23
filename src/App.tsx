import { useState } from 'react';
import { AssistantView } from './components/AssistantView.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { Header } from './components/Header.tsx';
import { NotificationDrawer } from './components/NotificationDrawer.tsx';
import { OutfitsView } from './components/OutfitsView.tsx';
import { PlannerView } from './components/PlannerView.tsx';
import { ProfileView } from './components/ProfileView.tsx';
import { ShutterRollLanding } from './components/ShutterRollLanding.tsx';
import { SignInModal } from './components/SignInModal.tsx';
import { TryOnView } from './components/TryOnView.tsx';
import { WardrobeView } from './components/WardrobeView.tsx';
import { useStyleData } from './hooks/useStyleData.ts';
import type { AppView, Outfit, WardrobeItem } from './types.ts';

export default function App() {
  const data = useStyleData();
  const [view, setView] = useState<AppView>('home');
  const [signInOpen, setSignInOpen] = useState(false);
  const [signInReason, setSignInReason] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);

  const [tryOnSeedGarment, setTryOnSeedGarment] = useState<WardrobeItem | null>(null);
  const [plannerSeedOutfitId, setPlannerSeedOutfitId] = useState<string | null>(null);

  const unreadCount = data.notifications.filter((n) => !n.read).length;

  const navigate = (next: AppView) => {
    setView(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const requireAuth = (reason: string) => {
    setSignInReason(reason);
    setSignInOpen(true);
  };

  const handleSendToTryOn = (item: WardrobeItem) => {
    setTryOnSeedGarment(item);
    navigate('try-on');
  };

  const handleScheduleOutfit = (outfit: Outfit) => {
    setPlannerSeedOutfitId(outfit.id);
    navigate('planner');
  };

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-[#F4F3EE] dark:bg-[#111310] text-[#1D221A] dark:text-[#F2F1EC] transition-colors">
        {view !== 'home' && (
          <Header
            view={view}
            onNavigate={navigate}
            user={data.user}
            unreadCount={unreadCount}
            onOpenSignIn={() => {
              setSignInReason('');
              setSignInOpen(true);
            }}
            onOpenNotifications={() => setNotifOpen(true)}
          />
        )}

        <main>
          {view === 'home' && (
            <ShutterRollLanding
              onNavigate={navigate}
              onOpenSignIn={() => {
                setSignInReason('');
                setSignInOpen(true);
              }}
              signedIn={Boolean(data.user)}
              userFirstName={data.user?.displayName?.split(' ')[0]}
              weather={data.weather}
              itemCount={data.wardrobe.length}
              outfitCount={data.outfits.length}
              tryOnCount={data.tryOns.length}
            />
          )}

          {view === 'wardrobe' && (
            <WardrobeView
              items={data.wardrobe}
              signedIn={Boolean(data.user)}
              onRequireAuth={requireAuth}
              onAdd={data.addWardrobeItem}
              onUpdate={data.updateWardrobeItem}
              onDelete={data.deleteWardrobeItem}
              onLoadStarter={data.loadStarterCapsule}
              onSendToTryOn={handleSendToTryOn}
            />
          )}

          {view === 'outfits' && (
            <OutfitsView
              wardrobe={data.wardrobe}
              outfits={data.outfits}
              profile={data.profile}
              weather={data.weather}
              signedIn={Boolean(data.user)}
              onRequireAuth={requireAuth}
              onSaveOutfit={data.saveOutfit}
              onUpdateOutfit={data.updateOutfit}
              onDeleteOutfit={data.deleteOutfit}
              onScheduleOutfit={handleScheduleOutfit}
              onTryOnItem={handleSendToTryOn}
            />
          )}

          {view === 'planner' && (
            <PlannerView
              events={data.plannerEvents}
              outfits={data.outfits}
              wardrobe={data.wardrobe}
              profile={data.profile}
              signedIn={Boolean(data.user)}
              initialOutfitId={plannerSeedOutfitId}
              onClearInitialOutfit={() => setPlannerSeedOutfitId(null)}
              onRequireAuth={requireAuth}
              onSaveEvent={data.savePlannerEvent}
              onUpdateEvent={data.updatePlannerEvent}
              onDeleteEvent={data.deletePlannerEvent}
            />
          )}

          {view === 'try-on' && (
            <TryOnView
              wardrobe={data.wardrobe}
              tryOns={data.tryOns}
              signedIn={Boolean(data.user)}
              initialGarment={tryOnSeedGarment}
              onClearInitialGarment={() => setTryOnSeedGarment(null)}
              onRequireAuth={requireAuth}
              onSaveTryOn={data.saveTryOn}
              onDeleteTryOn={data.deleteTryOn}
            />
          )}

          {view === 'assistant' && (
            <AssistantView
              messages={data.chatMessages}
              wardrobe={data.wardrobe}
              plannerEvents={data.plannerEvents}
              profile={data.profile}
              weather={data.weather}
              signedIn={Boolean(data.user)}
              onRequireAuth={requireAuth}
              onAppendMessage={data.appendChatMessage}
              onClearChat={data.clearChat}
            />
          )}

          {view === 'profile' && (
            <ProfileView
              profile={data.profile}
              weather={data.weather}
              signedIn={Boolean(data.user)}
              onRequireAuth={requireAuth}
              onSaveProfile={data.saveProfile}
              onExportData={data.exportUserData}
              onDeleteAccount={data.deleteAllAccountData}
            />
          )}
        </main>

        <SignInModal
          open={signInOpen}
          onClose={() => setSignInOpen(false)}
          reason={signInReason}
        />

        <NotificationDrawer
          open={notifOpen}
          onClose={() => setNotifOpen(false)}
          notifications={data.notifications}
          onMarkRead={data.markNotificationRead}
          onDelete={data.deleteNotification}
          onNavigate={navigate}
        />
      </div>
    </ErrorBoundary>
  );
}
