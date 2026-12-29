import React from 'react';
import { Square } from 'lucide-react';
import AnimatedIcon from './AnimatedIcon';
import CaptureFrame from './CaptureFrame';
import { Switch } from './Controls';
import { clipLength } from './ClipCard';

/** Recording and replay, in reach from every screen. */
export default function CaptureBar({ ctx }: { ctx: any }) {
  const {
    previewStream, selectedSource, detectedGame, isRecording, recordingElapsed, statusMessage, hotkeys, setActiveView,
    replayEnabled, setReplayEnabled, replayDurationSec, replayBufferedSec, saveReplayBuffer, toggleRecording
  } = ctx;
  const source = detectedGame?.detected ? detectedGame.game : selectedSource?.name || 'No source selected';

  return (
    <div className="relative z-10 px-6 pb-4 lg:px-8">
      <div className="mx-auto flex h-[72px] w-full max-w-[1520px] items-center gap-4 rounded-2xl bg-surface pl-2.5 pr-3" style={{ boxShadow: 'inset 0 0 0 1px rgb(100 128 235 / .22), inset 0 1px 0 rgb(150 172 255 / .14)' }}>
        <button onClick={() => setActiveView('capture')} aria-label="Open the recorder" className="flex min-w-0 items-center gap-4 rounded-xl text-left">
          <CaptureFrame
            small
            stream={previewStream}
            poster={selectedSource?.thumbnail}
            marks={12}
            filled={isRecording ? 1 : replayEnabled ? replayBufferedSec / replayDurationSec : 0}
            recording={isRecording}
            className="h-[52px] w-[88px] flex-shrink-0"
          />
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">{source}</span>
            <span className={`block truncate text-xs ${isRecording ? 'text-red-300' : 'text-soft'}`}>
              {isRecording ? `Recording ${clipLength(recordingElapsed)}`
                : statusMessage || (replayEnabled ? `Holding the last ${Math.min(replayBufferedSec, replayDurationSec)} seconds` : 'Ready to record')}
            </span>
          </span>
        </button>
        <div className="ml-auto flex flex-shrink-0 items-center gap-3">
          <span className="hidden text-sm text-soft lg:inline">Instant replay</span>
          <Switch checked={replayEnabled} onChange={setReplayEnabled} label="Instant replay" />
          {replayEnabled && !isRecording && (
            <button onClick={saveReplayBuffer} disabled={replayBufferedSec === 0} className="btn-glass">
              Save replay <kbd className="keycap bg-white/10">{hotkeys.replay}</kbd>
            </button>
          )}
          <button onClick={toggleRecording} className={isRecording ? 'btn-signal' : 'btn-ice'}>
            {isRecording ? <Square size={13} fill="currentColor" /> : <AnimatedIcon icon="radio" size={13} interaction="hover" />}
            {isRecording ? 'Stop' : 'Record'} <kbd className="keycap">{hotkeys.record}</kbd>
          </button>
        </div>
      </div>
    </div>
  );
}
