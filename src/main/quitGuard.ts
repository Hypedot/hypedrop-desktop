/**
 * Decides whether HypeDrop may quit, so nothing recorded is lost without the player knowing
 * (pure, so it can be tested without Electron).
 */
export type QuitState = { recording: boolean; live: boolean; saving: boolean };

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
  /** HypeDrop stays open after all, although it was about to quit. */
  onStay: () => void;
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

const savingQuestion = ({ recording, live }: QuitState): QuitQuestion => ({
  type: recording || live ? 'warning' : 'info',
  buttons: ['Finish saving, then quit', 'Quit now', 'Cancel'],
  defaultId: 0,
  cancelId: 2,
  title: 'Your clip is still being saved',
  message: recording || live
    ? `HypeDrop is still saving a clip, and you are still ${live ? 'streaming' : 'recording'}. Quitting now would lose that clip. ` +
      `The ${live ? 'stream ends and its recording' : 'current recording'} is not saved when HypeDrop quits.`
    : 'HypeDrop is still saving your last clip. Quitting now would lose it.'
});

const waitingQuestion = ({ recording, live }: QuitState): QuitQuestion => ({
  type: 'info',
  buttons: ['Keep waiting', 'Quit now'],
  defaultId: 0,
  cancelId: 0,
  title: 'Still saving your clip',
  message: 'HypeDrop quits as soon as your clip is saved. Quitting now would lose it' +
    `${recording || live ? `, and what you are ${live ? 'streaming' : 'recording'} is not saved` : ''}.`
});

export function createQuitGuard({ state, ask, whenSaved, quit, onStay, onSaveFailed }: Deps) {
  // The wait that may still quit the app. Replacing or dropping it calls that off.
  let waiting: object | null = null;
  let approved = false;

  const stay = () => {
    waiting = null;
    onStay();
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
    approved = true;
    quit();
  }

  return {
    /** Call for every request to quit. */
    mayQuit(): boolean {
      if (approved) return true;
      const now = state();
      if (waiting) return ask(waitingQuestion(now)) === 1;
      if (!now.saving) {
        if (!now.recording && !now.live) return true;
        return ask(activeWarning) === 1 || stay();
      }
      const choice = ask(savingQuestion(now));
      if (choice === 1) return true;
      if (choice !== 0) return stay();
      void finishThenQuit();
      return false;
    },
    /** A new recording or stream means the player carries on, so a quit that is still waiting is called off. */
    activityStarted() {
      if (waiting) stay();
    }
  };
}
