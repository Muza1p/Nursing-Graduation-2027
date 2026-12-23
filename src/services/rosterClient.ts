import { platformFetch } from './api';
import type { historicalImport } from '../server/legacyRoster';
import type { ScrubStudent } from '../types';
export type DirectoryEntry = Pick<
  ScrubStudent,
  'id' | 'studentNumber' | 'fullName' | 'section'
>;
async function request(
  path: 'search' | 'import',
  query = '',
  signal?: AbortSignal,
) {
  const response = await platformFetch('/api/roster/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
    signal,
  });
  if (!response.ok) throw Error('Roster unavailable');
  return response.json();
}
export async function lookupRoster(
  query: string,
  signal?: AbortSignal,
): Promise<DirectoryEntry[]> {
  return request('search', query, signal);
}
export async function loadHistoricalImport(): Promise<
  ReturnType<typeof historicalImport>
> {
  const data = await request('import');
  if (
    !data?.roster?.length ||
    !Array.isArray(data.confirmed) ||
    !Array.isArray(data.manual) ||
    !Array.isArray(data.raw)
  )
    throw Error('Invalid roster');
  return data;
}
