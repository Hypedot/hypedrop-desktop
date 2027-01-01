/** The global keys: which one does what, changing them, and keeping two actions off the same key. */
export type HotkeyAction = 'record' | 'replay' | 'marker';
export type HotkeyState = Record<HotkeyAction, string> & { taken: string[] };

type Shortcuts = { register(accelerator: string, run: () => void): boolean; unregister(accelerator: string): void };
type Options = {
  shortcuts: Shortcuts;
  run: (action: HotkeyAction) => void;
  save: (keys: Record<HotkeyAction, string>) => void;
};

const ACTIONS: HotkeyAction[] = ['record', 'replay', 'marker'];
const DEFAULTS: Record<HotkeyAction, string> = { record: 'F8', replay: 'F9', marker: 'F10' };
/** Used for a new action when the player already gave its default key to something else. */
const SPARE_KEYS = ['F7', 'F6', 'F4'];

export function createHotkeys({ shortcuts, run, save }: Options) {
  const keys = { ...DEFAULTS };
  const registered = new Set<HotkeyAction>();
  const taken = new Set<HotkeyAction>();
  // The marker key only belongs to Bragbolt during a stream. The rest of the time other programs can use it.
  let live = false;
  const wanted = (action: HotkeyAction) => action !== 'marker' || live;

  function register(action: HotkeyAction) {
    let ok = false;
    try { ok = shortcuts.register(keys[action], () => run(action)); } catch { /* not a valid key */ }
    if (ok) { registered.add(action); taken.delete(action); } else taken.add(action);
    return ok;
  }
  function release(action: HotkeyAction) {
    if (registered.delete(action)) shortcuts.unregister(keys[action]);
  }

  const state = (): HotkeyState => ({ ...keys, taken: ACTIONS.filter(action => taken.has(action)).map(action => keys[action]) });

  return {
    state,

    start(saved: Partial<Record<HotkeyAction, unknown>> = {}) {
      for (const action of ACTIONS) {
        const key = saved[action];
        if (typeof key === 'string' && key) keys[action] = key;
      }
      const others = [keys.record, keys.replay];
      if (others.includes(keys.marker)) keys.marker = [DEFAULTS.marker, ...SPARE_KEYS].find(key => !others.includes(key))!;
      for (const action of ACTIONS) if (wanted(action)) register(action);
    },

    /** Returns the marker key when a stream begins and another program already owns it. */
    setLive(active: boolean): string | null {
      if (active === live) return null;
      live = active;
      if (!active) {
        release('marker');
        taken.delete('marker');
        return null;
      }
      return register('marker') ? null : keys.marker;
    },

    change(action: HotkeyAction, accelerator: string) {
      const refuse = () => ({ ok: false, ...state() });
      if (!ACTIONS.includes(action) || !accelerator) return refuse();
      if (ACTIONS.some(other => other !== action && keys[other] === accelerator)) return refuse();
      const previous = keys[action], wasTaken = taken.has(action);
      release(action);
      keys[action] = accelerator;
      if (!register(action)) {
        keys[action] = previous;
        taken.delete(action);
        if (wasTaken) taken.add(action);
        else if (wanted(action)) register(action);
        return refuse();
      }
      // Registering was only a test that the key is free.
      if (!wanted(action)) release(action);
      save({ ...keys });
      return { ok: true, ...state() };
    }
  };
}
