import { supabase } from './supabase';

export const USERNAME_HELP = '3–20 letters, numbers or underscores';
const USERNAME_RULE = /^[A-Za-z0-9_]{3,20}$/;

// The client is created without a generated schema, so RPC and table names are untyped.
const db = supabase as any;

async function isUsernameAvailable(username: string, userId?: string): Promise<boolean> {
  const { data, error } = await db.rpc('is_username_available', {
    requested_username: username,
    ...(userId ? { current_user_id: userId } : {})
  });
  if (error) throw error;
  return data === true;
}

export async function assertUsernameAvailable(username: string, userId?: string) {
  if (!USERNAME_RULE.test(username)) throw new Error(`Username must be ${USERNAME_HELP}`);
  if (!(await isUsernameAvailable(username, userId))) throw new Error('Username is already taken');
}

export async function saveUsername(username: string, userId: string) {
  await assertUsernameAvailable(username, userId);
  const { error } = await supabase.auth.updateUser({ data: { username } });
  if (error) throw error;
  // Keep an existing stream row, and therefore its watch link, on the new name.
  await db.from('live_streams').update({ username }).eq('user_id', userId);
}

async function assignDefaultUsername(userId: string): Promise<string> {
  // The cached session can be stale, e.g. when the name was chosen on another device.
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  const existing = data.user?.user_metadata?.username;
  if (existing) {
    await supabase.auth.refreshSession();
    return existing;
  }
  for (let attempt = 0; attempt < 5; attempt++) {
    const candidate = `user_${Math.floor(1000000 + Math.random() * 9000000)}`;
    if (!(await isUsernameAvailable(candidate, userId))) continue;
    const { error: updateError } = await supabase.auth.updateUser({ data: { username: candidate } });
    if (updateError) throw updateError;
    return candidate;
  }
  throw new Error('Could not generate a free username. Please try again.');
}

const pendingDefaults = new Map<string, Promise<string>>();

/** Returns the account's username, assigning a unique `user_XXXXXXX` if it has none. */
export function ensureUsername(user: any): Promise<string> {
  const current = user.user_metadata?.username;
  if (current) return Promise.resolve(current);
  let request = pendingDefaults.get(user.id);
  if (!request) {
    request = assignDefaultUsername(user.id).finally(() => pendingDefaults.delete(user.id));
    pendingDefaults.set(user.id, request);
  }
  return request;
}
