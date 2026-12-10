import { createClient } from '@supabase/supabase-js';

const projectUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const publicKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  || import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

export const accountClient = projectUrl && publicKey
  ? createClient(projectUrl, publicKey, {
      auth: { flowType: 'pkce', detectSessionInUrl: true },
    })
  : null;

export function accountRedirectUrl(location: Location) {
  const url = new URL(location.pathname, location.origin);
  url.searchParams.set('account', '1');
  return url.toString();
}
