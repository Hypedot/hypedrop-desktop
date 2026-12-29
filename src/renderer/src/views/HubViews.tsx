import React from 'react';
import DailyBoard from '../components/DailyBoard';
import Leaderboard from '../components/Leaderboard';
import QuestsShop from '../components/QuestsShop';
import CaptureView from './CaptureView';
import ChallengesView from './ChallengesView';
import DiscoverView from './DiscoverView';
import GamesView from './GamesView';
import HelpView from './HelpView';
import LibraryView from './LibraryView';
import ProfileView from './ProfileView';

const views: Record<string, React.ComponentType<{ ctx: any }>> = {
  capture: CaptureView,
  library: LibraryView,
  discover: DiscoverView,
  games: GamesView,
  challenges: ChallengesView,
  profile: ProfileView,
  help: HelpView
};

export default function HubViews({ ctx }: { ctx: any }) {
  const View = views[ctx.activeView];
  if (View) return <View ctx={ctx} />;
  if (ctx.activeView !== 'quests') return null;

  return (
    <QuestsShop
      data={ctx.questsShopData}
      loading={ctx.questsLoading}
      signedIn={!!ctx.session?.user}
      hypePoints={ctx.profileProgress.hypePoints}
      activeAction={ctx.questAction}
      onRefresh={() => void ctx.refreshQuests(true)}
      onClaim={quest => void ctx.handleClaimQuest(quest)}
      onRedeem={reward => void ctx.handleRedeemReward(reward)}
      onOpenOffer={ctx.openSponsoredOffer}
      onSignIn={ctx.openSignIn}
    >
      <DailyBoard career={ctx.career} signedIn={!!ctx.session?.user} openView={ctx.setActiveView} />
      <Leaderboard signedIn={!!ctx.session?.user} finished={ctx.career.done.length} onSignIn={ctx.openSignIn} />
    </QuestsShop>
  );
}
