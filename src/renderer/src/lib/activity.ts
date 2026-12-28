export type ActivitySnapshot = { streak: number; activeDates: string[]; activeByDay: boolean[] };

function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function activityStorageKey(userId?: string) {
  return `hd_activity_${userId || 'guest'}`;
}

export function markActivity(userId?: string): ActivitySnapshot {
  const key = activityStorageKey(userId);
  const raw = JSON.parse(localStorage.getItem(key) || '[]') as string[];
  const today = localDateKey();
  const unique = Array.from(new Set([...raw, today])).sort();
  localStorage.setItem(key, JSON.stringify(unique.slice(-60)));
  return getActivity(userId);
}

export function getActivity(userId?: string): ActivitySnapshot {
  const key = activityStorageKey(userId);
  const activeDates = JSON.parse(localStorage.getItem(key) || '[]') as string[];
  const set = new Set(activeDates);
  const today = new Date();
  today.setHours(12, 0, 0, 0);

  let streak = 0;
  for (let offset = 0; offset < 7; offset++) {
    const date = new Date(today);
    date.setDate(today.getDate() - offset);
    if (set.has(localDateKey(date))) streak++;
    else break;
  }

  const monday = new Date(today);
  const mondayOffset = (today.getDay() + 6) % 7;
  monday.setDate(today.getDate() - mondayOffset);
  const activeByDay = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    return set.has(localDateKey(date));
  });

  return { streak: Math.min(7, streak), activeDates, activeByDay };
}
