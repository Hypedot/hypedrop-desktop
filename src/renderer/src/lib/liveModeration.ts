import { supabase } from './supabase';

export type Person = { id: string; name: string };
export type ModerationList = { viewers: Person[]; timed_out: (Person & { until: string })[]; moderators: Person[]; banned: Person[] };
export type ModerationAction = 'kick' | 'timeout' | 'end_timeout' | 'ban' | 'unban' | 'add_moderator' | 'remove_moderator';

async function call(name: string, args: Record<string, unknown>) {
  const { data, error } = await (supabase as any).rpc(name, args);
  if (error) throw new Error(error.message || 'The server did not answer');
  return data;
}

export const TIMEOUT_MINUTES = 10;

export function moderate(streamerId: string, action: ModerationAction, target: string) {
  if (action === 'add_moderator' || action === 'remove_moderator') {
    return call('set_live_moderator', { p_streamer_id: streamerId, p_moderator: target, p_grant: action === 'add_moderator' });
  }
  return call('moderate_live_viewer', { p_streamer_id: streamerId, p_action: action, p_target: target, p_minutes: TIMEOUT_MINUTES });
}
export const removeMessage = (id: number) => call('remove_live_chat_message', { p_message_id: id });
export const moderationList = (streamerId: string): Promise<ModerationList> => call('live_moderation_list', { p_streamer_id: streamerId });
export const isModerator = async (streamerId: string, userId: string): Promise<boolean> =>
  (await call('is_live_moderator', { p_broadcaster: streamerId, p_user: userId })) === true;

export const DONE: Record<ModerationAction, (name: string) => string> = {
  kick: name => `${name} was removed from the stream`,
  timeout: name => `${name} is timed out for ${TIMEOUT_MINUTES} minutes`,
  end_timeout: name => `${name} can come back now`,
  ban: name => `${name} is banned`,
  unban: name => `${name} is no longer banned`,
  add_moderator: name => `${name} is a moderator now`,
  remove_moderator: name => `${name} is no longer a moderator`
};
