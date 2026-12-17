import AsyncStorage from '@react-native-async-storage/async-storage';

const QUEUE_KEY = 'green_habit_offline_drafts';

export interface HabitDraft {
  id: string;
  categoryCode: string;
  quantity: number;
  notes: string;
  capturedAt: string;
}

export async function enqueueHabitDraft(draft: HabitDraft) {
  const raw = await AsyncStorage.getItem(QUEUE_KEY);
  const list: HabitDraft[] = raw ? JSON.parse(raw) : [];
  list.push(draft);
  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(list));
}

export async function flushHabitDrafts(apiBaseUrl: string, token: string) {
  const raw = await AsyncStorage.getItem(QUEUE_KEY);
  const list: HabitDraft[] = raw ? JSON.parse(raw) : [];
  const remaining: HabitDraft[] = [];

  for (const draft of list) {
    try {
      const res = await fetch(`${apiBaseUrl}/habits`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(draft),
      });
      if (!res.ok) remaining.push(draft);
    } catch {
      remaining.push(draft);
    }
  }
  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(remaining));
  return { synced: list.length - remaining.length, pending: remaining.length };
}
