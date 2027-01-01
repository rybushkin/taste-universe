import type { HistoryListen } from '../history-analytics';
import { genreFamily } from './taxonomy';

export function historyGenreResolver(
  trackArtists: ReadonlyMap<string, string[]>,
  primaryArtistFamilies: (event: HistoryListen) => string[],
) {
  const tracks = new Map<string, string[]>();
  return (event: HistoryListen) => {
    let families = tracks.get(event.track);
    if (!families) {
      const tags = trackArtists.get(event.track) ?? [];
      families = [...new Set(tags.map(genreFamily))];
      tracks.set(event.track, families);
    }
    if (families.length) return families;
    const primary = primaryArtistFamilies(event);
    return primary.length ? primary : ['Unknown'];
  };
}
