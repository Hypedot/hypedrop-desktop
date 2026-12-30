import React, { useEffect, useState } from 'react';
import { MoreHorizontal, Send, Smile, Users } from 'lucide-react';
import AnimatedIcon, { AnimatedChatText, FREE_EMOTE_KEYS, PRO_EMOTE_KEYS, UserAnimatedBadge, iconLabel } from './AnimatedIcon';
import BetaBadge from './BetaBadge';
import ModerationPanel from './ModerationPanel';
import { chatFlairStyle } from '../lib/chatPresentation';
import { DONE, isModerator, moderate, removeMessage, type ModerationAction, type Person } from '../lib/liveModeration';

type Props = {
  messages: any[];
  send: () => void;
  sizeClass: string;
  streamerId?: string;
  userId?: string;
  hostChat: boolean;
  soundMuted: boolean;
  onToggleSound: () => void;
  chatEmoteOpen: boolean;
  setChatEmoteOpen: React.Dispatch<React.SetStateAction<boolean>>;
  liveChatInput: string;
  setLiveChatInput: React.Dispatch<React.SetStateAction<string>>;
  canUseAnimatedIcons: boolean;
  setShowProModal: (open: boolean) => void;
  openSignIn: () => void;
};

export default function LiveChat({
  messages, send, sizeClass, streamerId, userId, hostChat, soundMuted, onToggleSound,
  chatEmoteOpen, setChatEmoteOpen, liveChatInput, setLiveChatInput, canUseAnimatedIcons, setShowProModal, openSignIn
}: Props) {
  const isStreamer = !!userId && userId === streamerId;
  const [moderator, setModerator] = useState(false);
  const [panel, setPanel] = useState(false);
  const [menu, setMenu] = useState<{ id: number; confirm?: boolean } | null>(null);
  const [notice, setNotice] = useState<{ text: string; failed?: boolean } | null>(null);
  const canModerate = isStreamer || moderator;

  // The streamer can hand out or take back the role while somebody is watching.
  useEffect(() => {
    setModerator(false);
    setPanel(false);
    if (!streamerId || !userId || isStreamer) return;
    let current = true;
    const check = () => isModerator(streamerId, userId).then(yes => { if (current) setModerator(yes); }).catch(() => {});
    void check();
    const timer = window.setInterval(check, 30000);
    return () => { current = false; window.clearInterval(timer); };
  }, [streamerId, userId, isStreamer]);
  useEffect(() => { if (!canModerate) { setPanel(false); setMenu(null); } }, [canModerate]);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const attempt = async (work: () => Promise<unknown>, done: string) => {
    setMenu(null);
    try {
      await work();
      setNotice({ text: done });
    } catch (err: any) {
      setNotice({ text: err?.message || 'That did not work', failed: true });
    }
  };
  const run = (action: ModerationAction, person: Person) => attempt(() => moderate(streamerId!, action, person.id), DONE[action](person.name));
  // The streamer is out of reach for everybody, and moderators for each other.
  const canActOn = (message: any) => canModerate && message.user_id !== streamerId && message.user_id !== userId && (isStreamer || !message.moderator);
  const item = (label: string, onClick: () => void, danger = false) => (
    <button type="button" onClick={onClick} className={`rounded-lg px-2 py-1 text-2xs font-semibold ${danger ? 'bg-red-500/15 text-red-300 hover:bg-red-500/25' : 'bg-raised text-chalk hover:bg-lift'}`}>{label}</button>
  );

  return (
      <div className={`${sizeClass} bg-surface border border-line rounded-2xl flex flex-col`}>
        <div className="p-4 border-b border-line flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold">{panel ? 'Viewers' : 'Live Chat'}</h3>
            <p className="text-2xs text-dim">{panel ? 'Signed-in viewers and moderation' : 'Everyone watching can read this'}</p>
          </div>
          <div className="flex shrink-0 gap-1.5">
            {hostChat && !panel && (
              <button
                type="button"
                onClick={onToggleSound}
                className={`px-2 py-1 rounded-lg border text-2xs font-bold whitespace-nowrap ${soundMuted ? 'border-amber-500/50 bg-amber-500/10 text-amber-300' : 'border-cyan-500/30 bg-cyan-500/10 text-cyan-300'}`}
              >
                {soundMuted ? 'Unmute sound' : 'Mute sound'}
              </button>
            )}
            {canModerate && (
              <button type="button" onClick={() => setPanel(open => !open)} aria-pressed={panel}
                className={`flex items-center gap-1 rounded-lg px-2 py-1 text-2xs font-bold ${panel ? 'bg-iris text-white' : 'bg-raised text-chalk hover:bg-lift'}`}>
                <Users size={12} /> {panel ? 'Back to chat' : 'Viewers'}
              </button>
            )}
          </div>
        </div>
        {notice && <p role="status" className={`border-b border-line px-4 py-2 text-xs ${notice.failed ? 'text-red-300' : 'text-emerald-300'}`}>{notice.text}</p>}
        {panel ? <ModerationPanel streamerId={streamerId!} isStreamer={isStreamer} userId={userId} run={run} /> : <>
        {/* column-reverse keeps the newest message in view without scroll bookkeeping */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 flex flex-col-reverse gap-3">
          {messages.map(message => (
            <div key={message.id} className="group relative text-xs break-words">
              <span
                className="font-semibold"
                style={{
                  color: Number(message.level || 1) >= 3 && message.name_color ? message.name_color : '#67E8F9',
                  textShadow: Number(message.level || 1) >= 5 && message.name_glow ? '0 0 8px currentColor' : undefined,
                  fontFamily: Number(message.level || 1) >= 7
                    ? message.name_font === 'Mono' ? 'JetBrains Mono, monospace'
                      : message.name_font === 'Orbitron' ? 'Orbitron, sans-serif'
                      : message.name_font === 'Serif' ? 'Georgia, serif'
                      : 'Inter, sans-serif'
                    : undefined,
                  ...chatFlairStyle(message.chat_flair),
                  ...(message.name_aura_enabled ? {
                    color: message.name_aura_color || '#06B6D4',
                    textShadow: `0 0 8px ${message.name_aura_color || '#06B6D4'}, 0 0 18px ${message.name_aura_color || '#06B6D4'}66`
                  } : {})
                }}
              >
                <UserAnimatedBadge icon={message.active_icon} size={14} className="mr-1" />
                {message.username}
              </span>
              {message.active_badge && (
                <span className="ml-1 text-2xs" title={String(message.active_badge)}>{message.active_badge}</span>
              )}
              {message.beta_tester && <BetaBadge className="ml-1 align-middle" />}
              {Number(message.level || 1) > 1 && (
                <span className="ml-1.5 px-1.5 py-px rounded bg-amber-500/15 text-2xs font-bold text-amber-300">LVL {message.level}</span>
              )}
              {Number(message.level || 1) >= 10 && (
                <span className="ml-1 text-2xs" title="Crown flair">👑</span>
              )}
              {message.moderator && <span className="ml-1.5 rounded bg-cyan-500/15 px-1.5 py-px text-2xs font-bold text-cyan-300">Moderator</span>}
              {message.user_id === streamerId && (
                <span className="ml-1.5 px-1.5 py-px rounded bg-signal/15 text-2xs font-bold text-signal">(Streamer)</span>
              )}
              <p className="text-soft mt-0.5"><AnimatedChatText text={message.text} /></p>
              {(canActOn(message) || (canModerate && message.user_id === userId)) && (
                <button type="button" aria-label={`Moderate ${message.username}`} aria-expanded={menu?.id === message.id}
                  onClick={() => setMenu(menu?.id === message.id ? null : { id: message.id })}
                  className={`absolute right-0 top-0 grid h-6 w-6 place-items-center rounded-lg bg-raised text-soft hover:bg-lift hover:text-chalk focus-visible:opacity-100 ${menu?.id === message.id ? '' : 'opacity-0 group-hover:opacity-100'}`}>
                  <MoreHorizontal size={14} />
                </button>
              )}
              {menu?.id === message.id && (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {menu?.confirm ? <>
                    {item(`Yes, ban ${message.username}`, () => void run('ban', { id: message.user_id, name: message.username }), true)}
                    {item('Cancel', () => setMenu(null))}
                  </> : <>
                    {item('Delete message', () => void attempt(() => removeMessage(message.id), 'Message deleted'))}
                    {canActOn(message) && <>
                      {item('Kick', () => void run('kick', { id: message.user_id, name: message.username }))}
                      {item('Time out 10 min', () => void run('timeout', { id: message.user_id, name: message.username }))}
                      {isStreamer && item('Ban', () => setMenu({ id: message.id, confirm: true }), true)}
                    </>}
                  </>}
                </div>
              )}
            </div>
          )).reverse()}
        </div>
        <div className="p-3 border-t border-line flex gap-2">
          {userId ? (
            <div className="relative flex min-w-0 flex-1 gap-2">
              {chatEmoteOpen && (
                <div className="absolute bottom-full left-0 z-30 mb-2 w-64 rounded-2xl border border-line bg-sheet p-3 shadow-2xl">
                  <p className="mb-2 text-2xs font-bold uppercase tracking-wider text-dim">Emotes</p>
                  <div className="grid grid-cols-5 gap-1">
                    {[...FREE_EMOTE_KEYS, ...(canUseAnimatedIcons ? PRO_EMOTE_KEYS : [])].map(key => (
                      <button
                        key={key}
                        title={iconLabel(key)}
                        onClick={() => {
                          setLiveChatInput(value => `${value ? `${value} ` : ''}:${key}:`);
                          setChatEmoteOpen(false);
                        }}
                        className="grid h-9 w-9 place-items-center rounded-lg border border-line bg-well transition-colors hover:border-soft"
                      >
                        <AnimatedIcon icon={key} size={17} />
                      </button>
                    ))}
                  </div>
                  {!canUseAnimatedIcons && PRO_EMOTE_KEYS.length > 0 && (
                    <button
                      onClick={() => { setChatEmoteOpen(false); setShowProModal(true); }}
                      className="mt-2 w-full rounded-lg border border-amber-500/40 bg-amber-500/10 px-2 py-1.5 text-2xs font-bold text-amber-300 hover:bg-amber-500/20"
                    >
                      Unlock PRO emotes
                    </button>
                  )}
                </div>
              )}
              <button
                onClick={() => setChatEmoteOpen(open => !open)}
                aria-label="Insert an emote"
                aria-expanded={chatEmoteOpen}
                className={`grid h-[34px] w-[34px] flex-shrink-0 place-items-center rounded-lg border ${chatEmoteOpen ? 'border-ice bg-iris/30 text-white' : 'border-line bg-well text-soft hover:text-white'}`}
              >
                <Smile size={15} />
              </button>
              <input
                value={liveChatInput}
                onChange={e => setLiveChatInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') send(); }}
                maxLength={240}
                placeholder="Say something..."
                className="min-w-0 flex-1 bg-well border border-line rounded-lg px-3 py-2 text-xs"
              />
              <button onClick={send} className="px-3 rounded-lg bg-ice text-ink"><Send size={15} aria-label="Send" /></button>
            </div>
          ) : (
            <button onClick={openSignIn} className="w-full py-2 rounded-lg bg-signal hover:bg-signal/80 text-xs font-bold">
              Sign in to comment in Live Chat
            </button>
          )}
        </div>
        </>}
      </div>
  );
}
