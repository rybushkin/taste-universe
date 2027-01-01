import type { HistoryListen } from '../history-analytics';
import type { ReleaseMetadata } from '../releases/musicbrainz';
import { genreFamily } from './taxonomy';

export function historyGenreResolver(
  releases: ReadonlyMap<string, ReleaseMetadata>,
  trackArtists: ReadonlyMap<string, string[]>,
  primaryArtistFamilies: (event: HistoryListen) => string[],
) {
  const tracks = new Map<string, string[]>();
  return (event: HistoryListen) => {
    let families = tracks.get(event.track);
    if (!families) {
      const metadata = releases.get(event.track);
      const release = metadata?.status === 'matched' ? metadata : undefined;
      const tags = release?.recordingGenres.length ? release.recordingGenres
        : release?.albumGenres.length ? release.albumGenres
        : trackArtists.get(event.track) ?? [];
      families = [...new Set(tags.map(genreFamily))];
      tracks.set(event.track, families);
    }
    if (families.length) return families;
    const primary = primaryArtistFamilies(event);
    return primary.length ? primary : ['Unknown'];
  };
}
