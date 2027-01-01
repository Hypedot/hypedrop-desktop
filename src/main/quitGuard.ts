/**
 * Decides whether Bragbolt may quit, so nothing recorded is lost without the player knowing
 * (pure, so it can be tested without Electron).
 */
export type QuitState = { recording: boolean; live: boolean; saving: boolean; undecided: boolean; attention?: boolean; attentionPaths?: string[] };

export type QuitQuestion = {
  type: 'warning' | 'info';
  title: string;
  message: string;
  buttons: string[];
  defaultId: number;
  cancelId: number;
};

type Deps = {
  state: () => QuitState;
  /** Shows the question and returns the index of the chosen button. */
  ask: (question: QuitQuestion) => number;
  /** False when a save failed. */
  whenSaved: (options: { skipRecording: boolean }) => Promise<boolean>;
  quit: () => void;
  /** Bragbolt stays open after all, although it was about to quit. */
  onStay: () => void;
  /** The player stayed to save or discard the stream recording. */
  onReviewRecording: () => void;
  onSaveFailed: () => void;
};

const activeWarning: QuitQuestion = {
  type: 'warning',
  buttons: ['Cancel', 'Quit'],
  defaultId: 0,
  cancelId: 0,
  title: 'Streaming/Recording Active',
  message: 'You are currently streaming or recording. Quit anyway? Anything not saved yet will be lost.'
};

const undecidedQuestion: QuitQuestion = {
  type: 'warning',
  buttons: ['Cancel', 'Quit'],
  defaultId: 0,
  cancelId: 0,
  title: 'Stream recording not saved',
  message: 'Your last stream recording has not been saved or discarded. If you quit now, you cannot save it from Bragbolt. ' +
    'Choose Cancel to save or discard it first.'
};

const alsoUndecided = ({ undecided, attention }: QuitState) =>
  (undecided ? ' Your last stream recording has also not been saved or discarded.' : '') +
  (attention ? ' A recovered recording also still needs attention.' : '');

const attentionQuestion = (state: QuitState): QuitQuestion => ({
  type: 'warning',
  buttons: ['Cancel', 'Quit'],
  defaultId: 0,
  cancelId: 0,
  title: 'Recovered recording needs attention',
  message: 'A recording was recovered on disk but is not in your library yet. If you quit now, Bragbolt may not be able to reopen it.' +
    (state.attentionPaths?.length ? `\n\nRecovered recording location:\n${state.attentionPaths.join('\n')}` : '')
});

const savingQuestion = (state: QuitState): QuitQuestion => {
  const { recording, live } = state;
  return {
    type: recording || live ? 'warning' : 'info',
    buttons: ['Finish saving, then quit', 'Quit now', 'Cancel'],
    defaultId: 0,
    cancelId: 2,
    title: 'Your clip is still being saved',
    message: (recording || live
      ? `Bragbolt is still saving a clip, and you are still ${live ? 'streaming' : 'recording'}. Quitting now would lose that clip. ` +
        `The ${live ? 'stream ends and its recording' : 'current recording'} is not saved when Bragbolt quits.`
      : 'Bragbolt is still saving your last clip. Quitting now would lose it.') + alsoUndecided(state)
  };
};

const waitingQuestion = (state: QuitState): QuitQuestion => ({
  type: 'info',
  buttons: ['Keep waiting', 'Quit now'],
  defaultId: 0,
  cancelId: 0,
  title: 'Still saving your clip',
  message: 'Bragbolt quits as soon as your clip is saved. Quitting now would lose it' +
    `${state.recording || state.live ? `, and what you are ${state.live ? 'streaming' : 'recording'} is not saved` : ''}.` +
    alsoUndecided(state)
});

export function createQuitGuard({ state, ask, whenSaved, quit, onStay, onReviewRecording, onSaveFailed }: Deps) {
  // The wait that may still quit the app. Replacing or dropping it calls that off.
  let waiting: object | null = null;
  let approved = false;

  const stay = () => {
    waiting = null;
    approved = false;
    onStay();
    return false;
  };

  const giveUpAttention = () => ask(attentionQuestion(state())) === 1 || stay();

  /** True when the player gives up the stream recording. */
  const giveUpRecording = () => {
    if (ask(undecidedQuestion) === 1) return true;
    stay();
    onReviewRecording();
    return false;
  };

  async function finishThenQuit() {
    const wait = waiting = {};
    do {
      const saved = await whenSaved({ skipRecording: state().recording });
      if (waiting !== wait) return;
      if (!saved) {
        stay();
        return onSaveFailed();
      }
      // A recording stopped during the wait may not have reached the disk yet.
    } while (state().saving);
    waiting = null;
    // Waiting for one clip does not decide about a stream recording.
    if (state().undecided && !giveUpRecording()) return;
    if (state().attention && !giveUpAttention()) return;
    approved = true;
    quit();
  }

  return {
    /** Call for every request to quit. */
    mayQuit(): boolean {
      if (approved) return true;
      const now = state();
      if (waiting) {
        if (ask(waitingQuestion(now)) !== 1) return false;
        waiting = null;
        approved = true;
        return true;
      }
      if (!now.saving) {
        if (now.recording || now.live) {
          if (ask(activeWarning) !== 1) return stay();
          approved = true;
          return true;
        }
        if (now.undecided && !giveUpRecording()) return false;
        if (now.attention && !giveUpAttention()) return false;
        approved = true;
        return true;
      }
      const choice = ask(savingQuestion(now));
      if (choice === 1) { approved = true; return true; }
      if (choice !== 0) return stay();
      void finishThenQuit();
      return false;
    },
    /** A new recording or stream means the player carries on, so a quit that is still waiting is called off. */
    activityStarted() {
      if (waiting || approved) stay();
    },
    cancelApproved() {
      if (waiting || approved) stay();
    }
  };
}
