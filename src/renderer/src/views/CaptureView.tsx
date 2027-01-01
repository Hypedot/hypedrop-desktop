import React from 'react';
import { Square, Zap } from 'lucide-react';
import LivingName from '../brand/LivingName';
import CaptureFrame from '../components/CaptureFrame';
import ClipCard, { clipLength } from '../components/ClipCard';
import AutoClipTray from '../components/AutoClipTray';
import { Segmented, Switch } from '../components/Controls';

const LENGTHS = [
  { value: 15, label: '15s' }, { value: 30, label: '30s' }, { value: 60, label: '1m' },
  { value: 120, label: '2m', pro: true }, { value: 300, label: '5m', pro: true }
] as const;
const QUALITIES = [
  { value: '1080p', label: '1080p' }, { value: '1440p', label: '1440p', pro: true }, { value: '4k', label: '4K', pro: true }
] as const;

export default function CaptureView({ ctx }: { ctx: any }) {
  const {
    statusMessage, isRecording, recordingElapsed, isPro, setShowProModal, hotkeys,
    previewStream, sources, selectedSource, chooseSource, refreshCaptureSources, detectedGame, toggleRecording,
    captureQuality, selectCaptureQuality, replayEnabled, setReplayEnabled, replayDurationSec, setReplayDurationSec,
    replayBufferedSec, saveReplayBuffer, filteredClips, clipActions, setActiveView,
    autoClipsEnabled, setAutoClipsEnabled, autoClipsSensitivity, setAutoClipsSensitivity, autoClips,
    keepAutoClip, discardAutoClip
  } = ctx;

  const held = Math.min(replayBufferedSec, replayDurationSec);
  const number = isRecording ? clipLength(recordingElapsed) : String(replayEnabled ? held : replayDurationSec);
  const headline = isRecording ? 'Recording' : replayEnabled ? 'seconds held' : 'seconds of replay, when it is on';

  return (
    <div className="w-full">
      <div className="grid items-start gap-8 md:grid-cols-[minmax(0,1fr)_280px] xl:grid-cols-[minmax(0,1fr)_320px] 2xl:gap-12 2xl:grid-cols-[minmax(0,1fr)_360px]">
        <CaptureFrame
          stream={previewStream}
          poster={selectedSource?.thumbnail}
          marks={isRecording ? 60 : Math.min(60, replayDurationSec)}
          filled={isRecording ? ((recordingElapsed % 60) + 1) / 60 : replayEnabled ? held / replayDurationSec : 0}
          recording={isRecording}
          className="aspect-video w-full"
        >
          {!previewStream && (
            <div className="absolute inset-0 flex flex-col bg-ink px-4 pb-[6%] text-center">
              <LivingName className="min-h-0 w-full flex-1" />
              <p className="display text-2xl">{detectedGame?.detected ? `${detectedGame.game} is ready` : 'Ready when you are'}</p>
              <p className="mx-auto mt-2 max-w-[42ch] text-sm text-soft">Record, or turn on instant replay to always keep the last {replayDurationSec} seconds.</p>
            </div>
          )}
        </CaptureFrame>

        <div className="flex flex-col gap-5 xl:gap-6">
          <div>
            <p className={`numerals text-[64px] xl:text-[88px] 2xl:text-[112px] ${isRecording ? 'text-signal' : replayEnabled ? 'text-chalk' : 'text-chalk/35'}`}>{number}</p>
            <p className="mt-3 text-lg font-medium text-soft">{headline}</p>
            {statusMessage && !isRecording && <p role="status" className="mt-1 text-sm text-cyan-300">{statusMessage}</p>}
          </div>

          <div className="flex flex-col gap-2">
            <button onClick={toggleRecording} className={`${isRecording ? 'btn-signal' : 'btn-ice'} h-14 text-base`}>
              {isRecording ? <Square size={15} fill="currentColor" /> : <span className="h-3 w-3 rounded-full bg-signal" />}
              {isRecording ? 'Stop recording' : 'Record'} <kbd className="keycap">{hotkeys.record}</kbd>
            </button>
            {replayEnabled && !isRecording && (
              <button onClick={saveReplayBuffer} disabled={held === 0} className="btn-glass h-14 text-base">
                Save the last {held || replayDurationSec} seconds <kbd className="keycap bg-white/10">{hotkeys.replay}</kbd>
              </button>
            )}
          </div>

          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Instant replay</span>
              <Switch checked={replayEnabled} onChange={setReplayEnabled} label="Instant replay" />
            </div>
            {replayEnabled && (
              <div className="space-y-3 rounded-xl border border-line bg-well/60 p-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-1.5 text-sm font-medium"><Zap size={14} className="text-amber-300" /> Auto-Clips</span>
                  <Switch checked={!!autoClipsEnabled} onChange={setAutoClipsEnabled} label="Auto-Clips" />
                </div>
                {autoClipsEnabled && (
                  <label className="block text-xs text-soft">
                    <span className="flex justify-between"><span>Sensitivity</span><span className="text-cyan-300 font-bold">{autoClipsSensitivity}%</span></span>
                    <input
                      type="range" min={0} max={100} value={autoClipsSensitivity}
                      onChange={event => setAutoClipsSensitivity(Number(event.target.value))}
                      className="mt-1 w-full accent-[#5C78F0] cursor-pointer" aria-label="Auto-Clip sensitivity"
                    />
                  </label>
                )}
                <p className="text-2xs text-dim">Saves a clip when the audio spikes. Kept for review in your Library.</p>
              </div>
            )}
            <Segmented
              label="Replay length" options={LENGTHS} value={replayDurationSec} isPro={isPro}
              onChange={seconds => (seconds >= 120 && !isPro ? setShowProModal(true) : setReplayDurationSec(seconds))}
            />
            <label className="block text-sm font-medium">
              Source
              <select
                value={selectedSource?.id || ''}
                disabled={isRecording}
                onMouseDown={() => void refreshCaptureSources()}
                onChange={event => chooseSource(event.target.value)}
                className="mt-2 h-11 w-full rounded-xl bg-well px-3 text-sm font-normal disabled:opacity-50"
              >
                {sources.map((source: any) => <option key={source.id} value={source.id}>{source.name}</option>)}
              </select>
            </label>
            <div>
              <p className="mb-2 text-sm font-medium">Quality</p>
              <Segmented
                label="Capture quality" options={QUALITIES} isPro={isPro} onChange={selectCaptureQuality}
                value={QUALITIES.some(option => option.value === captureQuality) ? captureQuality : null}
              />
            </div>
          </div>
        </div>
      </div>

      <AutoClipTray clips={autoClips} onKeep={keepAutoClip} onDiscard={discardAutoClip} />

      {filteredClips.length > 0 && (
        <section className="mt-12">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="display text-xl">Recent clips</h2>
            <button onClick={() => setActiveView('library')} className="text-sm font-medium text-cyan-300 hover:text-chalk">Open library</button>
          </div>
          <div className="grid grid-cols-2 gap-x-5 gap-y-8 lg:grid-cols-3 2xl:grid-cols-4">
            {filteredClips.slice(0, 4).map((clip: any) => <ClipCard key={clip.id} clip={clip} {...clipActions(clip)} />)}
          </div>
        </section>
      )}
    </div>
  );
}
