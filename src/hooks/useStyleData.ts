import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
} from '../firebase.ts';
import { STARTER_CAPSULE } from '../data/capsule.ts';
import type {
  AppNotification,
  ChatMessage,
  NotificationKind,
  Outfit,
  PlannerEvent,
  TryOnResult,
  UserProfile,
  WardrobeItem,
  WeatherSnapshot,
} from '../types.ts';

function genId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 14);
  return `${prefix}_${rand}`;
}

export function useStyleData() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [wardrobe, setWardrobe] = useState<WardrobeItem[]>([]);
  const [outfits, setOutfits] = useState<Outfit[]>([]);
  const [plannerEvents, setPlannerEvents] = useState<PlannerEvent[]>([]);
  const [tryOns, setTryOns] = useState<TryOnResult[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [weather, setWeather] = useState<WeatherSnapshot | null>(null);
  const [loadingData, setLoadingData] = useState(false);

  const fetchWeather = useCallback(async (city: string) => {
    try {
      const res = await fetch(`/api/weather?city=${encodeURIComponent(city)}`);
      if (!res.ok) return;
      const data = (await res.json()) as WeatherSnapshot;
      setWeather(data);
    } catch {
      // non-fatal weather fetch failure
    }
  }, []);

  const loadAllUserData = useCallback(async (u: User) => {
    setLoadingData(true);
    try {
      // Profile
      const userRef = doc(db, 'users', u.uid);
      let loadedProfile: UserProfile | null = null;
      try {
        const snap = await getDoc(userRef);
        if (snap.exists()) {
          loadedProfile = snap.data() as UserProfile;
        } else {
          const initial: UserProfile = {
            uid: u.uid,
            email: u.email || 'user@example.com',
            displayName: (u.displayName || 'StyleAI Member').slice(0, 100),
            city: 'London',
            topSize: 'M',
            bottomSize: 'M',
            shoeSize: '39',
            preferredColors: ['Olive', 'Ivory', 'Espresso', 'Champagne'],
            fashionStyles: ['Minimalist', 'Tailored', 'Editorial'],
            preferredOccasions: ['Work', 'Smart Casual', 'Dinner', 'Weekend'],
            budgetTier: 'Contemporary',
            planTier: 'Studio Free',
            repetitionLimitDays: 7,
            theme: 'light',
            notifyDaily: true,
            notifyWeather: true,
            notifyLaundry: true,
            notifyEvents: true,
            privacyPublicLookbook: false,
          };
          await setDoc(userRef, {
            ...initial,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          loadedProfile = initial;
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `users/${u.uid}`);
      }
      if (loadedProfile) {
        setProfile(loadedProfile);
        fetchWeather(loadedProfile.city || 'London');
      }

      // Parallel bounded reads
      const [wSnap, oSnap, pSnap, tSnap, cSnap, nSnap] = await Promise.all([
        getDocs(
          query(
            collection(db, 'wardrobeItems'),
            where('ownerId', '==', u.uid),
            orderBy('createdAt', 'desc'),
            limit(100)
          )
        ).catch((err) => handleFirestoreError(err, OperationType.LIST, 'wardrobeItems')),
        getDocs(
          query(
            collection(db, 'outfits'),
            where('ownerId', '==', u.uid),
            orderBy('createdAt', 'desc'),
            limit(60)
          )
        ).catch((err) => handleFirestoreError(err, OperationType.LIST, 'outfits')),
        getDocs(
          query(
            collection(db, 'plannerEvents'),
            where('ownerId', '==', u.uid),
            orderBy('date', 'asc'),
            limit(100)
          )
        ).catch((err) => handleFirestoreError(err, OperationType.LIST, 'plannerEvents')),
        getDocs(
          query(
            collection(db, 'tryOns'),
            where('ownerId', '==', u.uid),
            orderBy('createdAt', 'desc'),
            limit(40)
          )
        ).catch((err) => handleFirestoreError(err, OperationType.LIST, 'tryOns')),
        getDocs(
          query(
            collection(db, 'chatMessages'),
            where('ownerId', '==', u.uid),
            orderBy('createdAt', 'asc'),
            limit(60)
          )
        ).catch((err) => handleFirestoreError(err, OperationType.LIST, 'chatMessages')),
        getDocs(
          query(
            collection(db, 'notifications'),
            where('ownerId', '==', u.uid),
            orderBy('createdAt', 'desc'),
            limit(30)
          )
        ).catch((err) => handleFirestoreError(err, OperationType.LIST, 'notifications')),
      ]);

      setWardrobe(wSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WardrobeItem, 'id'>) })));
      setOutfits(oSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Outfit, 'id'>) })));
      setPlannerEvents(
        pSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PlannerEvent, 'id'>) }))
      );
      setTryOns(tSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TryOnResult, 'id'>) })));
      setChatMessages(
        cSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) }))
      );
      setNotifications(
        nSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AppNotification, 'id'>) }))
      );
    } finally {
      setLoadingData(false);
    }
  }, [fetchWeather]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
      if (u) {
        loadAllUserData(u).catch(() => {});
      } else {
        setProfile(null);
        setWardrobe([]);
        setOutfits([]);
        setPlannerEvents([]);
        setTryOns([]);
        setChatMessages([]);
        setNotifications([]);
        fetchWeather('London');
      }
    });
    return unsub;
  }, [loadAllUserData, fetchWeather]);

  // Keep <html> .dark synchronized with profile theme
  useEffect(() => {
    const theme = profile?.theme || localStorage.getItem('styleai_theme') || 'light';
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    localStorage.setItem('styleai_theme', theme);
  }, [profile?.theme]);

  // Actions
  const saveProfile = async (patch: Partial<UserProfile>) => {
    if (!user || !profile) return;
    const next: UserProfile = { ...profile, ...patch, uid: user.uid };
    const { createdAt: _c, updatedAt: _u, ...writable } = next;
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        ...writable,
        updatedAt: serverTimestamp(),
      });
      setProfile(next);
      if (patch.city && patch.city !== profile.city) {
        fetchWeather(patch.city);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  const addNotification = async (
    kind: NotificationKind,
    title: string,
    body: string,
    actionView?: string
  ) => {
    if (!user) return;
    const id = genId('ntf');
    const docData = {
      ownerId: user.uid,
      kind,
      title: title.slice(0, 120),
      body: body.slice(0, 400),
      read: false,
      ...(actionView ? { actionView: actionView.slice(0, 40) } : {}),
    };
    try {
      await setDoc(doc(db, 'notifications', id), {
        ...docData,
        createdAt: serverTimestamp(),
      });
      setNotifications((prev) => [{ id, ...docData }, ...prev].slice(0, 30));
    } catch {
      // non-fatal alert save
    }
  };

  const markNotificationRead = async (id: string) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'notifications', id), { read: true });
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read: true } : n))
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `notifications/${id}`);
    }
  };

  const deleteNotification = async (id: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'notifications', id));
      setNotifications((prev) => prev.filter((n) => n.id !== id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `notifications/${id}`);
    }
  };

  const addWardrobeItem = async (
    item: Omit<WardrobeItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
  ): Promise<WardrobeItem | null> => {
    if (!user) return null;
    const id = genId('itm');
    const clean = {
      ownerId: user.uid,
      name: item.name.trim().slice(0, 120) || 'Untitled Garment',
      category: item.category,
      color: (item.color || 'Neutral').slice(0, 40),
      ...(item.secondaryColor ? { secondaryColor: item.secondaryColor.slice(0, 40) } : {}),
      pattern: (item.pattern || 'Solid').slice(0, 40),
      style: (item.style || 'Everyday').slice(0, 50),
      seasons: (item.seasons || ['Spring', 'Autumn']).slice(0, 4),
      occasions: (item.occasions || ['Smart Casual']).slice(0, 6),
      ...(item.brand ? { brand: item.brand.slice(0, 80) } : {}),
      ...(item.size ? { size: item.size.slice(0, 20) } : {}),
      status: item.status,
      isFavorite: Boolean(item.isFavorite),
      imageUrl: item.imageUrl.slice(0, 500),
      ...(item.imageHash ? { imageHash: item.imageHash.slice(0, 128) } : {}),
      ...(item.careNotes ? { careNotes: item.careNotes.slice(0, 300) } : {}),
      wearCount: Math.max(0, Math.min(10000, item.wearCount || 0)),
      ...(item.lastWornDate ? { lastWornDate: item.lastWornDate.slice(0, 20) } : {}),
    };
    try {
      await setDoc(doc(db, 'wardrobeItems', id), {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const created: WardrobeItem = { id, ...clean };
      setWardrobe((prev) => [created, ...prev]);
      return created;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `wardrobeItems/${id}`);
    }
  };

  const updateWardrobeItem = async (
    id: string,
    patch: Partial<WardrobeItem>
  ) => {
    if (!user) return;
    const { id: _id, ownerId: _o, createdAt: _c, updatedAt: _u, ...rest } = patch;
    try {
      await updateDoc(doc(db, 'wardrobeItems', id), {
        ...rest,
        updatedAt: serverTimestamp(),
      });
      setWardrobe((prev) =>
        prev.map((item) => (item.id === id ? { ...item, ...rest } : item))
      );
      if (patch.status === 'In Laundry') {
        const target = wardrobe.find((w) => w.id === id);
        if (target) {
          const conflictingEvents = plannerEvents.filter((ev) => {
            if (ev.worn) return false;
            const o = outfits.find((x) => x.id === ev.outfitId);
            return o?.itemIds.includes(id);
          });
          if (conflictingEvents.length > 0) {
            addNotification(
              'laundry',
              'Laundry conflict detected',
              `${target.name} is in laundry, affecting ${conflictingEvents.length} scheduled outfit(s).`,
              'planner'
            );
          }
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `wardrobeItems/${id}`);
    }
  };

  const deleteWardrobeItem = async (id: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'wardrobeItems', id));
      setWardrobe((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `wardrobeItems/${id}`);
    }
  };

  const loadStarterCapsule = async () => {
    if (!user) return;
    const existingHashes = new Set(wardrobe.map((w) => w.imageHash));
    const additions = STARTER_CAPSULE.filter((g) => !existingHashes.has(g.imageHash));
    if (additions.length === 0) return;

    const created: WardrobeItem[] = [];
    const batch = writeBatch(db);
    for (const g of additions) {
      const id = genId('itm');
      const data = {
        ownerId: user.uid,
        name: g.name,
        category: g.category,
        color: g.color,
        ...(g.secondaryColor ? { secondaryColor: g.secondaryColor } : {}),
        pattern: g.pattern,
        style: g.style,
        seasons: g.seasons,
        occasions: g.occasions,
        brand: g.brand,
        size: g.size,
        status: g.status,
        isFavorite: g.isFavorite,
        imageUrl: g.imageUrl,
        imageHash: g.imageHash,
        careNotes: g.careNotes,
        wearCount: 0,
      };
      batch.set(doc(db, 'wardrobeItems', id), {
        ...data,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      created.push({ id, ...data });
    }
    try {
      await batch.commit();
      setWardrobe((prev) => [...created, ...prev]);
      addNotification(
        'suggestion',
        'Starter capsule loaded',
        `Added ${created.length} studio archive garments to your wardrobe.`,
        'outfits'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'wardrobeItems');
    }
  };

  const saveOutfit = async (
    outfit: Omit<Outfit, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
  ): Promise<Outfit | null> => {
    if (!user) return null;
    const id = genId('out');
    const clean = {
      ownerId: user.uid,
      title: outfit.title.slice(0, 120),
      occasion: outfit.occasion.slice(0, 60),
      season: outfit.season.slice(0, 40),
      rationale: outfit.rationale.slice(0, 600),
      ...(outfit.colorHarmony ? { colorHarmony: outfit.colorHarmony.slice(0, 200) } : {}),
      ...(outfit.weatherTag ? { weatherTag: outfit.weatherTag.slice(0, 80) } : {}),
      itemIds: outfit.itemIds.slice(0, 10),
      feedback: outfit.feedback,
      saved: outfit.saved,
    };
    try {
      await setDoc(doc(db, 'outfits', id), {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const created: Outfit = { id, ...clean };
      setOutfits((prev) => [created, ...prev]);
      return created;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `outfits/${id}`);
    }
  };

  const updateOutfit = async (id: string, patch: Partial<Outfit>) => {
    if (!user) return;
    const { id: _id, ownerId: _o, createdAt: _c, updatedAt: _u, ...rest } = patch;
    try {
      await updateDoc(doc(db, 'outfits', id), {
        ...rest,
        updatedAt: serverTimestamp(),
      });
      setOutfits((prev) => prev.map((o) => (o.id === id ? { ...o, ...rest } : o)));
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `outfits/${id}`);
    }
  };

  const deleteOutfit = async (id: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'outfits', id));
      setOutfits((prev) => prev.filter((o) => o.id !== id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `outfits/${id}`);
    }
  };

  const savePlannerEvent = async (
    ev: Omit<PlannerEvent, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
  ): Promise<PlannerEvent | null> => {
    if (!user) return null;
    const id = genId('pln');
    const clean = {
      ownerId: user.uid,
      date: ev.date,
      title: ev.title.slice(0, 120),
      occasion: ev.occasion.slice(0, 60),
      outfitId: ev.outfitId.slice(0, 128),
      reminderEnabled: Boolean(ev.reminderEnabled),
      ...(ev.reminderTime ? { reminderTime: ev.reminderTime.slice(0, 10) } : {}),
      ...(ev.notes ? { notes: ev.notes.slice(0, 300) } : {}),
      worn: Boolean(ev.worn),
    };
    try {
      await setDoc(doc(db, 'plannerEvents', id), {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const created: PlannerEvent = { id, ...clean };
      setPlannerEvents((prev) =>
        [...prev, created].sort((a, b) => a.date.localeCompare(b.date))
      );
      if (clean.reminderEnabled) {
        addNotification(
          'event',
          `Scheduled: ${clean.title}`,
          `Planned for ${clean.date}${clean.reminderTime ? ` at ${clean.reminderTime}` : ''}.`,
          'planner'
        );
      }
      return created;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `plannerEvents/${id}`);
    }
  };

  const updatePlannerEvent = async (id: string, patch: Partial<PlannerEvent>) => {
    if (!user) return;
    const { id: _id, ownerId: _o, createdAt: _c, updatedAt: _u, ...rest } = patch;
    try {
      await updateDoc(doc(db, 'plannerEvents', id), {
        ...rest,
        updatedAt: serverTimestamp(),
      });
      setPlannerEvents((prev) =>
        prev
          .map((e) => (e.id === id ? { ...e, ...rest } : e))
          .sort((a, b) => a.date.localeCompare(b.date))
      );
      // If marked worn, increment wear counts on attached outfit items
      if (patch.worn === true) {
        const target = plannerEvents.find((e) => e.id === id);
        const outfit = outfits.find((o) => o.id === target?.outfitId);
        if (outfit && target) {
          for (const itemId of outfit.itemIds) {
            const item = wardrobe.find((w) => w.id === itemId);
            if (item) {
              await updateWardrobeItem(itemId, {
                wearCount: (item.wearCount || 0) + 1,
                lastWornDate: target.date,
              });
            }
          }
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `plannerEvents/${id}`);
    }
  };

  const deletePlannerEvent = async (id: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'plannerEvents', id));
      setPlannerEvents((prev) => prev.filter((e) => e.id !== id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `plannerEvents/${id}`);
    }
  };

  const saveTryOn = async (
    entry: Omit<TryOnResult, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
  ): Promise<TryOnResult | null> => {
    if (!user) return null;
    const id = genId('try');
    const clean = {
      ownerId: user.uid,
      ...(entry.garmentItemId ? { garmentItemId: entry.garmentItemId.slice(0, 128) } : {}),
      garmentName: entry.garmentName.slice(0, 120),
      garmentImageUrl: entry.garmentImageUrl.slice(0, 500),
      resultImageUrl: entry.resultImageUrl.slice(0, 500),
      modelPreset: entry.modelPreset.slice(0, 80),
      studioSetting: entry.studioSetting.slice(0, 80),
      prompt: entry.prompt.slice(0, 500),
    };
    try {
      await setDoc(doc(db, 'tryOns', id), {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const created: TryOnResult = { id, ...clean };
      setTryOns((prev) => [created, ...prev]);
      return created;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `tryOns/${id}`);
    }
  };

  const deleteTryOn = async (id: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'tryOns', id));
      setTryOns((prev) => prev.filter((t) => t.id !== id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `tryOns/${id}`);
    }
  };

  const appendChatMessage = async (role: 'user' | 'assistant', content: string) => {
    if (!user) return null;
    const id = genId('msg');
    const clean = {
      ownerId: user.uid,
      role,
      content: content.slice(0, 4000),
    };
    try {
      await setDoc(doc(db, 'chatMessages', id), {
        ...clean,
        createdAt: serverTimestamp(),
      });
      const created: ChatMessage = { id, ...clean };
      setChatMessages((prev) => [...prev, created]);
      return created;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `chatMessages/${id}`);
    }
  };

  const clearChat = async () => {
    if (!user || chatMessages.length === 0) return;
    const batch = writeBatch(db);
    for (const msg of chatMessages) {
      batch.delete(doc(db, 'chatMessages', msg.id));
    }
    try {
      await batch.commit();
      setChatMessages([]);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'chatMessages');
    }
  };

  const deleteAllAccountData = async () => {
    if (!user) return;
    const batch = writeBatch(db);
    wardrobe.forEach((d) => batch.delete(doc(db, 'wardrobeItems', d.id)));
    outfits.forEach((d) => batch.delete(doc(db, 'outfits', d.id)));
    plannerEvents.forEach((d) => batch.delete(doc(db, 'plannerEvents', d.id)));
    tryOns.forEach((d) => batch.delete(doc(db, 'tryOns', d.id)));
    chatMessages.forEach((d) => batch.delete(doc(db, 'chatMessages', d.id)));
    notifications.forEach((d) => batch.delete(doc(db, 'notifications', d.id)));
    batch.delete(doc(db, 'users', user.uid));
    try {
      await batch.commit();
      setWardrobe([]);
      setOutfits([]);
      setPlannerEvents([]);
      setTryOns([]);
      setChatMessages([]);
      setNotifications([]);
      setProfile(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}`);
    }
  };

  const exportUserData = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      profile,
      wardrobe,
      outfits,
      plannerEvents,
      tryOns,
      chatMessages,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `styleai-wardrobe-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return {
    user,
    authReady,
    loadingData,
    profile,
    wardrobe,
    outfits,
    plannerEvents,
    tryOns,
    chatMessages,
    notifications,
    weather,
    fetchWeather,
    saveProfile,
    addWardrobeItem,
    updateWardrobeItem,
    deleteWardrobeItem,
    loadStarterCapsule,
    saveOutfit,
    updateOutfit,
    deleteOutfit,
    savePlannerEvent,
    updatePlannerEvent,
    deletePlannerEvent,
    saveTryOn,
    deleteTryOn,
    appendChatMessage,
    clearChat,
    markNotificationRead,
    deleteNotification,
    deleteAllAccountData,
    exportUserData,
  };
}
