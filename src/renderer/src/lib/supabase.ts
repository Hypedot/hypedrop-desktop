import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://tleofeyinfkwdlcfwhtx.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_U66zt7rDIpTYrnWuFZN7LA_KIt1ZyO_';

const globalSupabase = globalThis as typeof globalThis & {
  __bragboltSupabase?: ReturnType<typeof createClient<any>>;
};

export const supabase = globalSupabase.__bragboltSupabase ??= createClient<any>(
  SUPABASE_URL,
  SUPABASE_ANON_KEY
);
