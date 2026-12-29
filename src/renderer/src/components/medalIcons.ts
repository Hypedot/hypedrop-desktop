import { Clapperboard, Flame, Library, ListChecks, Radio, Rewind, Send, Sparkles } from 'lucide-react';
import type { Metric } from '../lib/progression';

export const medalIcons: Partial<Record<Metric, React.ComponentType<any>>> = {
  record: Clapperboard, replays: Rewind, clips: Library, publishes: Send, stream: Radio, streak: Flame, quests: ListChecks, sweeps: Sparkles
};
