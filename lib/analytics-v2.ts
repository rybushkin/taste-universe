export type AnalyticsRoomId = 'now' | 'connections' | 'eras' | 'discoveries';

export type AnalyticsRoom = {
  id: AnalyticsRoomId;
  label: string;
  title: string;
  description: string;
  href: string;
};

export type AnalyticsSketch = {
  id: string;
  room: AnalyticsRoomId;
  number: string;
  title: string;
  description: string;
  source: string;
  kind: 'bars' | 'line' | 'flow' | 'network' | 'list' | 'matrix';
};

export const ANALYTICS_ROOMS: AnalyticsRoom[] = [
  { id: 'now', label: 'Now', title: 'Your listening rhythm.', description: 'Favourites, genres, skips and habits in your selected period.', href: '/analytics/now' },
  { id: 'connections', label: 'Connections', title: 'From one artist to another.', description: 'The artists you play back to back, and the styles that connect them.', href: '/analytics/connections' },
  { id: 'eras', label: 'Eras', title: 'How your taste evolved.', description: 'The phases, turning points and artists that defined each chapter.', href: '/analytics/eras' },
  { id: 'discoveries', label: 'Discoveries', title: 'Beyond the familiar.', description: 'New discoveries, forgotten favourites and returning artists.', href: '/analytics/discoveries' },
];

export const ANALYTICS_SKETCHES: AnalyticsSketch[] = [
  { id: 'style-mix', room: 'now', number: '01', title: 'Genre mix', description: 'Each genre family’s share of listening in your selected period.', source: 'Audio archive ≥30 sec + local genres · share split across families', kind: 'bars' },
  { id: 'current-favorites', room: 'now', number: '02', title: 'Top artists by hours', description: 'Your ten most-listened-to artists by time. Select a name to explore.', source: 'Audio archive · ms_played for events ≥30 sec', kind: 'list' },
  { id: 'rising-fading', room: 'now', number: '03', title: 'Rising and fading', description: 'Change in each artist’s share: the second half of your selected period versus the first, in percentage points.', source: 'Audio archive ≥30 sec · two equal-length halves', kind: 'bars' },
  { id: 'period-shift', room: 'now', number: '04', title: 'How you listen', description: 'Skips, shuffle and short plays.', source: 'Original skipped, shuffle, ms_played fields · unknown flags excluded from rates', kind: 'flow' },
  { id: 'listening-pulse', room: 'now', number: '05', title: 'Your week by hour', description: 'The days and hours when you listen most.', source: 'Audio archive ≥30 sec · estimated event start, UTC', kind: 'matrix' },
  { id: 'artist-network', room: 'connections', number: '06', title: 'Artists you play together', description: 'Your top 30 artists and up to 80 most frequent connections. Select an artist or a line to explore.', source: 'Adjacent events ≥30 sec · gaps up to 30 minutes · undirected connections', kind: 'network' },
  { id: 'style-bridges', room: 'connections', number: '07', title: 'Crossing between styles', description: 'The most frequent genre-family pairs in consecutive listening.', source: 'All artists in the period · first known family · excludes Unknown', kind: 'network' },
  { id: 'bridge-artists', room: 'connections', number: '08', title: 'Bridge artists', description: 'How many other known genre families appear among each artist’s neighbours.', source: 'Consecutive-listening graph · among your top 30 artists', kind: 'list' },
  { id: 'artist-neighborhood', room: 'connections', number: '09', title: 'An artist’s neighbourhood', description: 'Who you most often play before or after the selected artist.', source: 'Number of observed transitions in your history', kind: 'network' },
  { id: 'artist-path', room: 'connections', number: '10', title: 'A path between artists', description: 'Choose two names. Every link is an observed pair in your history.', source: 'Shortest path among your top 30 artists · not a single listening session', kind: 'flow' },
  { id: 'genre-flow', room: 'eras', number: '11', title: 'Genres over time', description: 'Each bar is a month. Colours show genre shares in your listening.', source: 'Audio archive ≥30 sec + current genre labels · includes Unknown', kind: 'flow' },
  { id: 'era-artists', room: 'eras', number: '12', title: 'Every year has its heroes', description: 'Your top three artists each year within the selected period.', source: 'Audio archive ≥30 sec · ranked by plays · hours include short events', kind: 'list' },
  { id: 'taste-phases', room: 'eras', number: '13', title: 'Turning points in taste', description: '0% means the same artist distribution; 100% means a completely different set of artists.', source: 'Half the sum of absolute share differences · ≥30 events in both months', kind: 'line' },
  { id: 'listening-density', room: 'eras', number: '14', title: 'Your listening calendar', description: 'Stronger colour means more hours of music.', source: 'Audio archive · monthly sum of ms_played', kind: 'bars' },
  { id: 'returns', room: 'eras', number: '15', title: 'Long time, no listen', description: 'Returns after 180 days away, most recent first.', source: 'Audio archive ≥30 sec · at least 5 plays before the gap', kind: 'list' },
  { id: 'era-compare', room: 'eras', number: '16', title: 'Two months, two portraits', description: 'Compare two chapters: listening time, favourite artists and genre shares.', source: 'Audio archive · comparison within the selected period · boundary months may be incomplete', kind: 'flow' },
  { id: 'new-artists', room: 'discoveries', number: '17', title: 'New names', description: 'The latest first appearances in your archive during the selected period.', source: 'First event ≥30 sec · not necessarily your first-ever encounter', kind: 'list' },
  { id: 'forgotten-artists', room: 'discoveries', number: '18', title: 'Left in the past', description: 'At least 20 historical plays, but none in the 180 days up to the end of the period.', source: 'History up to the period end · ranked by listening time', kind: 'list' },
  { id: 'rediscovered-artists', room: 'discoveries', number: '19', title: 'Discoveries that stayed', description: 'First seen in this period and played on at least 5 days spanning a week or more.', source: 'Audio archive ≥30 sec · first appearances relative to the archive start', kind: 'list' },
  { id: 'taste-boundary', room: 'discoveries', number: '20', title: 'Your world grows wider', description: 'How the number of distinct artists in your history grew.', source: 'Cumulative total from the archive start · the first month sets the baseline', kind: 'matrix' },
];

export function sketchesForRoom(room: AnalyticsRoomId) {
  return ANALYTICS_SKETCHES.filter(sketch => sketch.room === room);
}

export function roomForPath(path: string) {
  return ANALYTICS_ROOMS.find(room => path === room.href) ?? null;
}

export function relationshipEvidence(edge: { playlists?: string[]; sharedGenres?: string[] }) {
  return edge.playlists?.join(', ') || edge.sharedGenres?.join(', ') || 'Shared relationship evidence';
}
