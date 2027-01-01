import type { HistoryListen } from '../history-analytics';
import type { ReleaseMetadata } from './musicbrainz';

type Slice = { plays: number; unknownPlays: number; tracks: number; unknownTracks: number; rows: Record<string, number[]> };
type Accumulator = { plays: number; unknownPlays: number; tracks: Set<string>; dated: Set<string>; rows: Map<string, number[]> };

export function buildReleaseMatrix(
  plays: readonly HistoryListen[],
  metadata: ReadonlyMap<string, ReleaseMetadata>,
  playFamilies: (event: HistoryListen) => string[],
) {
  const years = [...new Set(plays.map(event => new Date(event.at).getUTCFullYear()))].sort((a, b) => a - b);
  const yearIndices = new Map(years.map((year, index) => [year, index]));
  const decades = new Set<number>();
  const slices = new Map<string, Accumulator>();
  function add(name: string, decade: number | null, track: string, index: number, weight: number) {
    const slice = slices.get(name) ?? { plays: 0, unknownPlays: 0, tracks: new Set<string>(), dated: new Set<string>(), rows: new Map<string, number[]>() };
    slice.plays += weight;
    slice.tracks.add(track);
    if (decade === null) slice.unknownPlays += weight;
    else slice.dated.add(track);
    const key = decade === null ? 'unknown' : String(decade);
    const values = slice.rows.get(key) ?? Array<number>(years.length).fill(0);
    values[index] += weight;
    slice.rows.set(key, values);
    slices.set(name, slice);
  }

  for (const event of plays) {
    const year = new Date(event.at).getUTCFullYear(), index = yearIndices.get(year)!;
    const record = metadata.get(event.track);
    const resolved = record?.status === 'matched' ? record : undefined;
    const releaseYear = Number(resolved?.firstReleaseDate?.slice(0, 4));
    const decade = releaseYear >= 1800 && releaseYear <= 2200 ? Math.floor(releaseYear / 10) * 10 : null;
    if (decade !== null) decades.add(decade);

    const families = playFamilies(event);
    add('all', decade, event.track, index, 1);
    for (const family of families) add(family, decade, event.track, index, 1 / families.length);
  }

  const finalize = (slice?: Accumulator): Slice => slice ? {
    plays: slice.plays, unknownPlays: slice.unknownPlays,
    tracks: slice.tracks.size, unknownTracks: slice.tracks.size - slice.dated.size,
    rows: Object.fromEntries(slice.rows),
  } : { plays: 0, unknownPlays: 0, tracks: 0, unknownTracks: 0, rows: {} };
  return {
    years, decades: [...decades].sort((a, b) => a - b),
    all: finalize(slices.get('all')),
    genres: Object.fromEntries([...slices].filter(([key]) => key !== 'all').map(([key, value]) => [key, finalize(value)])),
  };
}

export type ReleaseMatrixReport = ReturnType<typeof buildReleaseMatrix>;
