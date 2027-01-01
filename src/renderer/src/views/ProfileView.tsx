import React from 'react';
import { Palette } from 'lucide-react';
import ClipCard from '../components/ClipCard';
import BetaBadge from '../components/BetaBadge';
import { UserAnimatedBadge } from '../components/AnimatedIcon';

const TABS = ['Overview', 'Published Clips', 'Stats & Badges'] as const;

export default function ProfileView({ ctx }: { ctx: any }) {
  const {
    session, profileAccent, setProfileAccent, profileProgress, liveUsername, nameAuraStyle, isPro, isModerator, proPassTimeLeft,
    formData, setSettingsTab, setActiveView, profileTab, setProfileTab, libraryData, challengeMilestones, totalCaptureSeconds,
    formatDuration, clipActions, detectedGame, openSignIn
  } = ctx;
  const published = libraryData.clips.filter((clip: any) => clip.publishedUrl);
  const badges = challengeMilestones.filter((item: any) => item.completed);
  const avatar = session?.user?.user_metadata?.avatar_url;
  const name = liveUsername || session?.user?.email || 'Guest';

  const stats = [
    ['Level', profileProgress.level], ['HypePoints', profileProgress.hypePoints], ['Clips', libraryData.clips.length], ['Published', published.length]
  ];

  return (
    <div className="w-full">
      <header className="cut relative overflow-hidden bg-surface p-8 pt-32" style={{ '--cut': '30px' } as React.CSSProperties}>
        <div className="absolute inset-0" style={{ background: `linear-gradient(160deg, ${profileAccent}, transparent 62%)`, opacity: 0.75 }} />
        <label title="Change your profile color" className="absolute right-5 top-5 cursor-pointer rounded-xl bg-black/30 p-2.5 focus-within:outline focus-within:outline-2 focus-within:outline-ice">
          <Palette size={18} aria-hidden />
          <input
            type="color" aria-label="Profile color" value={profileAccent} className="sr-only"
            onChange={event => { setProfileAccent(event.target.value); localStorage.setItem('hd_profile_accent', event.target.value); }}
          />
        </label>
        <div className="relative flex flex-wrap items-end gap-6">
          <div className="grid h-24 w-24 flex-shrink-0 cut place-items-center overflow-hidden bg-iris text-white">
            {avatar ? <img src={avatar} alt="" className="h-full w-full object-cover" /> : <span className="display text-4xl uppercase">{name[0]}</span>}
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="display flex items-center gap-2 truncate text-4xl" style={profileProgress.nameAuraEnabled ? nameAuraStyle(profileProgress) : undefined}><UserAnimatedBadge icon={profileProgress.activeIcon} size={30} />{name}</h1>
            <p className="mt-2 flex flex-wrap items-center gap-3 text-sm text-soft">
              {isPro && <span className="font-semibold text-amber-300">{proPassTimeLeft ? `Pro pass, ${proPassTimeLeft}` : 'Pro'}</span>}
              {profileProgress.isHeadMod && <span className="rounded border border-rose-400/50 bg-rose-500/15 px-1.5 py-px text-2xs font-extrabold text-rose-300">HEAD MOD</span>}
              {profileProgress.isDeveloper && <span className="rounded border border-cyan-400/50 bg-cyan-500/15 px-1.5 py-px text-2xs font-extrabold text-cyan-300">DEV</span>}
              {!profileProgress.isHeadMod && !profileProgress.isDeveloper && (isModerator || profileProgress.isModerator) && <span className="font-semibold text-cyan-300">Moderator</span>}
              {profileProgress.isBetaTester && <BetaBadge />}
              <span>{formData.discordHandle || 'No Discord name yet'}</span>
            </p>
          </div>
          {session
            ? <button onClick={() => { setSettingsTab('profile'); setActiveView('settings'); }} className="btn-ice">Edit profile</button>
            : <button onClick={openSignIn} className="btn-ice">Sign in</button>}
        </div>
      </header>

      <div className="mb-8 mt-8 flex w-fit rounded-xl bg-well p-1">
        {TABS.map(tab => (
          <button
            key={tab}
            aria-pressed={profileTab === tab}
            onClick={() => setProfileTab(tab)}
            className={`rounded-lg px-4 py-1.5 text-sm font-medium transition-colors ${profileTab === tab ? 'bg-iris text-white' : 'text-soft hover:text-chalk'}`}
          >
            {tab === 'Published Clips' ? 'Published' : tab === 'Stats & Badges' ? 'Badges' : tab}
          </button>
        ))}
      </div>

      {profileTab === 'Overview' && (
        <>
          <dl className="grid grid-cols-2 gap-8 lg:grid-cols-4">
            {stats.map(([label, value]) => (
              <div key={label} className="flex flex-col-reverse gap-3">
                <dt className="text-sm text-soft">{label}</dt>
                <dd className="numerals text-6xl">{Number(value).toLocaleString()}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-10 text-sm text-soft">
            {formatDuration(totalCaptureSeconds)} of play saved. {detectedGame?.detected ? `Playing ${detectedGame.game} right now.` : ''}
          </p>
        </>
      )}
      {profileTab === 'Published Clips' && (published.length ? (
        <div className="grid grid-cols-2 gap-x-5 gap-y-8 lg:grid-cols-3 2xl:grid-cols-4">
          {published.map((clip: any) => <ClipCard key={clip.id} clip={clip} {...clipActions(clip)} />)}
        </div>
      ) : (
        <p className="py-16 text-center text-sm text-soft">You have not published a clip yet. Open one in your library to share it.</p>
      ))}
      {profileTab === 'Stats & Badges' && (
        <ul className="grid gap-3 md:grid-cols-2">
          {challengeMilestones.map((item: any) => (
            <li key={item.title} className={`rounded-2xl p-6 ${item.completed ? 'bg-amber-300/10' : 'bg-panel'}`}>
              <h2 className={`display text-xl ${item.completed ? 'text-amber-300' : 'text-dim'}`}>{item.title}</h2>
              <p className="mt-1 text-sm text-soft">{item.completed ? 'Earned' : item.target}</p>
            </li>
          ))}
          {profileProgress.isBetaTester && (
            <li className="rounded-2xl p-6 bg-violet-500/10 border border-violet-500/30">
              <h2 className="display text-xl text-violet-300 flex items-center gap-2">BETA TESTER <BetaBadge /></h2>
              <p className="mt-1 text-sm text-soft">Invite-only early access member. Thank you for testing Bragbolt.</p>
            </li>
          )}
          <li className="sr-only">{badges.length} badges earned</li>
        </ul>
      )}
    </div>
  );
}
