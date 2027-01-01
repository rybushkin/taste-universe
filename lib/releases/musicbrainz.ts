export type ReleaseMetadata = {
  source: 'MusicBrainz' | 'Discogs' | 'Apple Music' | 'Deezer' | 'Qobuz' | 'Beatport' | 'TIDAL' | 'Artist / label';
  status: 'matched' | 'review' | 'not-found';
  method?: 'spotify-url' | 'isrc' | 'confirmed';
  recordingMbid?: string;
  albumMbid?: string;
  firstReleaseDate: string | null;
  albumFirstReleaseDate: string | null;
  dateEvidence?: {
    catalogue: ReleaseMetadata['source'];
    matchedVia: string;
    links: string[];
    snapshot?: string;
    priorConflict?: string;
  };
  recordingGenres: string[];
  albumGenres: string[];
};
