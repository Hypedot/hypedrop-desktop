import type { AppBindings } from '../useAppState';

export const PRIVATE_STREAMS_OFF = 'Private streams are not available right now, so nothing was started.';
export const PRIVATE_WATCH_OFF = 'Private streams are not available right now.';

type AudienceBindings = Pick<AppBindings,
  | 'livePrivacy' | 'livePassword' | 'privateWatchPassword'
  | 'setErrorBanner' | 'setPendingPrivateStream' | 'setPrivateWatchPassword'
>;
type LiveActions = {
  startBroadcast(): Promise<void>;
  watchStream(stream: any): Promise<void>;
  unlockPrivateStream(): Promise<void>;
};

/**
 * Builds the live actions with private streams switched off, whatever the screens show.
 * Nothing private starts, nothing private opens, and the actions never receive a stream password.
 */
export function publicStreamsOnly<Context extends AudienceBindings, Actions extends LiveActions>(
  getContext: () => Context,
  createActions: (getContext: () => Context) => Actions
): Actions {
  // getContext returns a new object on every call. Assigning keeps its other values lazy; spreading would read them.
  const live = createActions(() => Object.assign(getContext(), { livePassword: '', privateWatchPassword: '' }));
  return {
    ...live,
    async startBroadcast() {
      const { livePrivacy, setErrorBanner } = getContext();
      // Refused, not turned into a public stream: nobody should be shown to everyone by surprise.
      if (livePrivacy !== 'public') return setErrorBanner(PRIVATE_STREAMS_OFF);
      return live.startBroadcast();
    },
    async watchStream(stream: any) {
      if (stream?.is_private || stream?.joinPassword) return getContext().setErrorBanner(PRIVATE_WATCH_OFF);
      return live.watchStream(stream);
    },
    async unlockPrivateStream() {
      const { setErrorBanner, setPendingPrivateStream, setPrivateWatchPassword } = getContext();
      setPrivateWatchPassword('');
      setPendingPrivateStream(null);
      setErrorBanner(PRIVATE_WATCH_OFF);
    }
  };
}
