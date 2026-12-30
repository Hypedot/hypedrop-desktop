import React from 'react';
import { Bug, ExternalLink } from 'lucide-react';

export default function HelpView({ ctx }: { ctx: any }) {
  const { latestRelease, appVersion, hotkeys, isPro, setShowProModal, quickRepair, diagnosticReport, setSuccessBanner, openBugReport } = ctx;
  const questions = [
    ['Which keys do I press?', `${hotkeys.record} starts and stops a recording. ${hotkeys.replay} saves the instant replay. ${hotkeys.marker} marks a moment while you are live. You can change all three in Settings, under Keybinds.`],
    ['The picture is black or flickers', 'Choose the exact game window or display as the source, then start again.'],
    ['There is no sound, or the mic is quiet', 'Turn on PC audio and the microphone in Settings, under Audio Sources, and check that Windows lets HypeDrop Studio use the microphone.'],
    ['My game is not found', 'Start the game first, then open the source list in the recorder and pick its window.'],
    ['Where are my clips?', 'On this PC, until you publish them. The folder is in Settings, under Replay & Game Detect. Uninstalling keeps your clips.']
  ];

  return (
    <div className="grid w-full gap-12 lg:grid-cols-[minmax(0,1fr)_340px]">
      <section>
        <h1 className="display text-4xl">Help</h1>
        <div className="mt-8 divide-y divide-line">
          {questions.map(([question, answer], index) => (
            <details key={question} open={index === 0} className="group py-5">
              <summary className="cursor-pointer list-none text-lg font-semibold marker:hidden">
                <span className="mr-3 inline-block text-soft transition-transform group-open:rotate-45">+</span>{question}
              </summary>
              <p className="ml-6 mt-2 max-w-[65ch] text-soft">{answer}</p>
            </details>
          ))}
        </div>
        <div className="mt-8 flex flex-wrap gap-2">
          <a href="https://discord.gg/8EQ28EBR2U" target="_blank" rel="noreferrer" className="btn-ice">Ask on Discord <ExternalLink size={15} /></a>
          {!isPro && <button onClick={() => setShowProModal(true)} className="btn-glass text-amber-300">Get priority help with Pro</button>}
        </div>
      </section>

      <aside className="space-y-4">
        <div className="glass p-6">
          <h2 className="text-lg font-semibold">Something not working?</h2>
          <p className="mt-2 text-sm text-soft">Repair reloads your capture sources and clip library. Your clips are not touched.</p>
          <div className="mt-5 flex flex-col gap-2">
            <button onClick={quickRepair} className="btn-ice">Repair</button>
            <button
              onClick={() => {
                void navigator.clipboard.writeText(JSON.stringify(diagnosticReport(), null, 2));
                setSuccessBanner('Report copied. Paste it when you ask for help.');
                setTimeout(() => setSuccessBanner(null), 3000);
              }}
              className="btn-glass"
            >
              Copy report
            </button>
            <button onClick={openBugReport} className="btn-glass flex items-center justify-center gap-2">
              <Bug size={15} /> Report a Bug
            </button>
          </div>
        </div>
        <div className="rounded-2xl bg-panel p-6">
          <h2 className="text-lg font-semibold">{latestRelease.title}</h2>
          <p className="mt-1 text-sm text-soft">You have version {appVersion}</p>
          <ul className="mt-4 space-y-2.5 text-sm text-soft">
            {latestRelease.highlights.map((item: string) => <li key={item}>{item}</li>)}
          </ul>
          <button onClick={() => void window.electronAPI?.checkForUpdates?.()} className="btn-glass mt-5 w-full">Check for updates</button>
        </div>
      </aside>
    </div>
  );
}
