import { auth } from './firebase';
export async function platformFetch(url: string, init: RequestInit = {}) {
  if (!url.startsWith('/api/')) throw Error('Unsupported request');
  const headers = new Headers(init.headers);
  const user = auth.currentUser;
  if (user) headers.set('Authorization', 'Bearer ' + (await user.getIdToken()));
  return fetch(url, {
    ...init,
    headers,
    cache: 'no-store',
    redirect: 'error',
    signal: init.signal ?? AbortSignal.timeout(60000),
  });
}
