import { FAMILY_COLORS, genreFamily } from './genres/taxonomy';
import { historyGenreResolver } from './genres/history';
import { buildReleaseMatrix } from './releases/matrix';
import type { ReleaseMetadata } from './releases/musicbrainz';

const DAY = 86400000;
export const artistKey = (name: string) => name.normalize('NFKC').trim().toLowerCase();
export type HistoryListen = { track: string; title: string; album: string; artist: string; name: string; at: number; end: number; ms: number; skipped: boolean | null; shuffle: boolean | null };
export type AudioArchive = { events: HistoryListen[]; rawRows: number; invalid: number; nonMusic: number; duplicates: number; files: number };
const text = (value: unknown) => typeof value === 'string' ? value.trim() : '';
const day = (at: number) => new Date(at).toISOString().slice(0, 10);
const month = (at: number) => day(at).slice(0, 7);
const percentage = (n: number, total: number) => total ? n / total * 100 : 0;
const round = (n: number) => Math.round(n * 10) / 10;

/** Allowlist: no IPs, device identifiers, countries or account data enter the report. */
export function normalizeAudio(input: unknown, now = Date.now()): AudioArchive {
  if (!Array.isArray(input)) throw new Error('The audio file must contain an array of events.');
  const result: AudioArchive = { events: [], rawRows: input.length, invalid: 0, nonMusic: 0, duplicates: 0, files: 1 };
  for (const value of input) {
    if (!value || typeof value !== 'object') { result.invalid++; continue; }
    const r = value as Record<string, unknown>, uri = text(r.spotify_track_uri);
    if (!/^spotify:track:[A-Za-z0-9]{22}$/.test(uri)) { result.nonMusic++; continue; }
    const end = Date.parse(text(r.ts)), ms = r.ms_played, name = text(r.master_metadata_album_artist_name), title = text(r.master_metadata_track_name);
    if (!Number.isFinite(end) || end > now || end < Date.UTC(2006, 0, 1) || typeof ms !== 'number' || !Number.isSafeInteger(ms) || ms < 0 || ms > DAY || !name || !title) { result.invalid++; continue; }
    result.events.push({ track: uri.slice(14), title, album: text(r.master_metadata_album_album_name), artist: artistKey(name), name, at: end - ms, end, ms, skipped: typeof r.skipped === 'boolean' ? r.skipped : null, shuffle: typeof r.shuffle === 'boolean' ? r.shuffle : null });
  }
  return result;
}

export function mergeAudio(parts: AudioArchive[]): AudioArchive {
  const result: AudioArchive = { events: [], rawRows: 0, invalid: 0, nonMusic: 0, duplicates: 0, files: 0 };
  const seen = new Set<string>();
  for (const part of parts) {
    for (const field of ['rawRows', 'invalid', 'nonMusic', 'duplicates', 'files'] as const) result[field] += part[field];
    for (const event of part.events) {
      // Spotify timestamps have second precision: different durations at the
      // same timestamp can be distinct starts/skips and must not collapse.
      const id = `${event.track}:${event.end}:${event.ms}`;
      if (seen.has(id)) { result.duplicates++; continue; }
      seen.add(id); result.events.push(event);
    }
  }
  result.events.sort((a, b) => a.at - b.at || a.track.localeCompare(b.track));
  return result;
}

export function historyWindow(events: HistoryListen[], period: string) {
  if (!/^(all|90d|365d|20\d{2}(-(?:0[1-9]|1[0-2]))?)$/.test(period)) throw new Error('Unknown history period.');
  const first = events[0]?.at ?? null, last = events.reduce<number | null>((n, e) => n === null ? e.end : Math.max(n, e.end), null);
  const archiveStart = first === null ? 0 : Math.floor(first / DAY) * DAY;
  const archiveEnd = last === null ? 0 : Math.floor(last / DAY) * DAY + DAY;
  let from = archiveStart, to = archiveEnd;
  if (period === '90d' || period === '365d') from = Math.max(archiveStart, to - Number(period.slice(0, -1)) * DAY);
  else if (period !== 'all') {
    const [year, m] = period.split('-').map(Number);
    from = Date.UTC(year, m ? m - 1 : 0, 1);
    to = m ? Date.UTC(year, m, 1) : Date.UTC(year + 1, 0, 1);
    from = Math.max(from, archiveStart); to = Math.min(to, archiveEnd);
  }
  return { from, to, first, last, period, days: Math.max(0, Math.ceil((to - from) / DAY)) };
}

type Measure = { id: string; name: string; plays: number; ms: number; days: Set<string>; first: number; last: number };
const ranked = (rows: Iterable<Measure>) => [...rows].sort((a, b) => b.ms - a.ms || b.plays - a.plays || a.id.localeCompare(b.id));
export type HistoryEdge = { source: string; target: string; count: number; dates: string[] };
export function historyPath(edges: HistoryEdge[], from: string, to: string): string[] {
  if (!from || !to) return [];
  const queue = [from], previous = new Map<string, string | null>([[from, null]]);
  const neighbors = new Map<string, Set<string>>();
  for (const e of edges) for (const [a, b] of [[e.source, e.target], [e.target, e.source]]) { const set = neighbors.get(a) ?? new Set(); set.add(b); neighbors.set(a, set); }
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i];
    if (id === to) { const result = [id]; let p = previous.get(id); while (p) { result.unshift(p); p = previous.get(p); } return result; }
    for (const next of neighbors.get(id) ?? []) if (!previous.has(next)) { previous.set(next, id); queue.push(next); }
  }
  return [];
}

/** Every duration comes from ms_played. Plays/favourites/discoveries require 30s.
 * First observation is archive-relative; artist names are the export's main credit. */
export function buildHistoryAnalytics(archive: AudioArchive, period = 'all', genres = new Map<string, string[]>(), selectedArtist?: string, releaseMetadata = new Map<string, ReleaseMetadata>(), trackArtistGenres = new Map<string, string[]>(), include?: (e:HistoryListen)=>boolean) {
  const { events } = archive, window = historyWindow(events, period);
  const sequence = events.filter(e => e.at >= window.from && e.at < window.to);
  const current = include ? sequence.filter(include) : sequence;
  const plays = current.filter(e => e.ms >= 30000);
  const historical = events.filter(e => e.ms >= 30000 && e.at < window.to && (!include || include(e)));
  const lifetime = new Map<string, Measure>();
  const returns: { id: string; name: string; at: string; days: number; before: string }[] = [];
  for (const e of historical) {
    const a = lifetime.get(e.artist) ?? { id: e.artist, name: e.name, plays: 0, ms: 0, days: new Set<string>(), first: e.at, last: e.at };
    if (a.plays >= 5 && e.at >= window.from && e.at - a.last >= 180 * DAY) returns.push({ id: a.id, name: a.name, at: day(e.at), days: Math.floor((e.at - a.last) / DAY), before: day(a.last) });
    a.plays++; a.ms += e.ms; a.days.add(day(e.at)); a.last = e.at; lifetime.set(a.id, a);
  }
  const familyCache = new Map<string, string[]>();
  const familiesFor = (id: string) => {
    let families = familyCache.get(id);
    if (!families) { families = [...new Set((genres.get(id) ?? []).map(genreFamily))]; if (!families.length) families = ['Unknown']; familyCache.set(id, families); }
    return families;
  };
  const mainFamily = (id: string) => familiesFor(id)[0];
  const playFamilies = historyGenreResolver(releaseMetadata, trackArtistGenres, event => familiesFor(event.artist));
  type Month = { month: string; plays: number; ms: number; artists: Map<string, number>; families: Record<string, number>; discoveries: number; knownPlays: number; newPlays: number };
  const months = new Map<string, Month>();
  if (window.days) for (let at = Date.UTC(new Date(window.from).getUTCFullYear(), new Date(window.from).getUTCMonth(), 1); at < window.to;) {
    months.set(month(at), { month: month(at), plays: 0, ms: 0, artists: new Map(), families: {}, discoveries: 0, knownPlays: 0, newPlays: 0 });
    const d = new Date(at); at = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
  }
  const artists = new Map<string, Measure>(), tracks = new Map<string, { id: string; name: string; artist: string; artistId: string; plays: number; ms: number }>();
  const tracksByArtist = new Map<string, Set<string>>();
  const heatmap = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  const daily = new Map<string, { day: string; plays: number; ms: number }>();
  const firstHalf = new Map<string, number>(), secondHalf = new Map<string, number>();
  const midpoint = window.from + (window.to - window.from) / 2;
  for (const e of current) {
    months.get(month(e.at))!.ms += e.ms;
    const d = daily.get(day(e.at)) ?? { day: day(e.at), plays: 0, ms: 0 }; d.ms += e.ms;
    if (e.ms >= 30000) d.plays++; daily.set(d.day, d);
  }
  let knownPlays = 0;
  for (const e of plays) {
    const a = artists.get(e.artist) ?? { id: e.artist, name: e.name, plays: 0, ms: 0, days: new Set<string>(), first: e.at, last: e.at };
    a.plays++; a.ms += e.ms; a.days.add(day(e.at)); a.last = e.at; artists.set(a.id, a);
    // The same track ID can appear under more than one main artist in the export.
    const ids = tracksByArtist.get(e.artist) ?? new Set<string>();
    ids.add(e.track); tracksByArtist.set(e.artist, ids);
    const t = tracks.get(e.track) ?? { id: e.track, name: e.title, artist: e.name, artistId: e.artist, plays: 0, ms: 0 };
    t.plays++; t.ms += e.ms; tracks.set(t.id, t);
    const m = months.get(month(e.at))!; m.plays++; m.artists.set(e.artist, (m.artists.get(e.artist) ?? 0) + 1);
    const families = playFamilies(e);
    for (const f of families) m.families[f] = (m.families[f] ?? 0) + 1 / families.length;
    if (!families.includes('Unknown')) { knownPlays++; m.knownPlays++; }
    const first = lifetime.get(e.artist)!.first;
    if (month(first) === m.month) m.newPlays++;
    const date = new Date(e.at); heatmap[(date.getUTCDay() + 6) % 7][date.getUTCHours()]++;
    const half = e.at < midpoint ? firstHalf : secondHalf; half.set(e.artist, (half.get(e.artist) ?? 0) + 1);
  }
  const artistCounts = new Map<number, number>();
  for (const { size } of tracksByArtist.values()) artistCounts.set(size, (artistCounts.get(size) ?? 0) + 1);
  const tracksPerArtist = [...artistCounts].sort(([a], [b]) => a - b).map(([tracks, artists]) => ({ tracks, artists }));
  for (const a of lifetime.values()) if (a.first >= window.from) { const m = months.get(month(a.first)); if (m) m.discoveries++; }
  const artistRows = ranked(artists.values()).map(a => ({ id: a.id, name: a.name, plays: a.plays, hours: round(a.ms / 3600000), days: a.days.size, first: day(lifetime.get(a.id)!.first), last: day(a.last), family: mainFamily(a.id), families: familiesFor(a.id), share: round(percentage(a.plays, plays.length)) }));
  const totals = new Map<string, number>();
  const monthly = [...months.values()].map((m, index, list) => {
    for (const [family, count] of Object.entries(m.families)) totals.set(family, (totals.get(family) ?? 0) + count);
    const leaders = [...m.artists].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 3).map(([id, count]) => ({ id, name: lifetime.get(id)!.name, plays: count, family: mainFamily(id), share: round(percentage(count, m.plays)) }));
    const previous = list[index - 1];
    const change = previous && previous.plays >= 30 && m.plays >= 30 ? [...new Set([...previous.artists.keys(), ...m.artists.keys()])].reduce((n, id) => n + Math.abs(percentage(previous.artists.get(id) ?? 0, previous.plays) - percentage(m.artists.get(id) ?? 0, m.plays)), 0) / 2 : null;
    return { month: m.month, plays: m.plays, hours: round(m.ms / 3600000), artistCount: m.artists.size, families: m.families, leaders, discoveries: m.discoveries, newShare: round(percentage(m.newPlays, m.plays)), change: change === null ? null : round(change) };
  });
  const families = [...totals].map(([name, count]) => ({ name, plays: count, share: round(percentage(count, plays.length)), color: FAMILY_COLORS[name] })).sort((a, b) => b.plays - a.plays || a.name.localeCompare(b.name));
  const annual = [...new Set(monthly.map(m => m.month.slice(0, 4)))].map(year => {
    const entries = [...months.values()].filter(m => m.month.startsWith(year));
    const counts = new Map<string, number>();
    for (const m of entries) for (const [id, count] of m.artists) counts.set(id, (counts.get(id) ?? 0) + count);
    const total = entries.reduce((n, m) => n + m.plays, 0);
    return { year, plays: total, hours: round(entries.reduce((n, m) => n + m.ms, 0) / 3600000), leaders: [...counts].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, count]) => ({ id, name: lifetime.get(id)!.name, plays: count, share: round(percentage(count, total)), family: mainFamily(id) })) };
  });
  const firstTotal = [...firstHalf.values()].reduce((n, v) => n + v, 0), secondTotal = [...secondHalf.values()].reduce((n, v) => n + v, 0);
  const movements = [...artists.keys()].map(id => ({ id, name: artists.get(id)!.name, before: firstHalf.get(id) ?? 0, after: secondHalf.get(id) ?? 0, delta: round(percentage(secondHalf.get(id) ?? 0, secondTotal) - percentage(firstHalf.get(id) ?? 0, firstTotal)), family: mainFamily(id) })).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta) || a.id.localeCompare(b.id));
  // Evidence is adjacent music events, never inferred musical similarity.
  const nodeIds = new Set(artistRows.slice(0, 30).map(a => a.id)), edges = new Map<string, HistoryEdge>();
  const genreEdges = new Map<string, { source: string; target: string; count: number }>();
  for (let i = 1; i < sequence.length; i++) {
    const a = sequence[i - 1], b = sequence[i];
    if (include && (!include(a)||!include(b))) continue;
    if (a.ms < 30000 || b.ms < 30000 || a.artist === b.artist || b.at - a.end < -5000 || b.at - a.end > 30 * 60000) continue;
    if (nodeIds.has(a.artist) && nodeIds.has(b.artist)) {
      const pair = [a.artist, b.artist].sort(), key = JSON.stringify(pair);
      const edge = edges.get(key) ?? { source: pair[0], target: pair[1], count: 0, dates: [] }; edge.count++;
      if (edge.dates.length < 3 && !edge.dates.includes(day(b.at))) edge.dates.push(day(b.at)); edges.set(key, edge);
    }
    const fa = mainFamily(a.artist), fb = mainFamily(b.artist);
    if (fa !== fb && fa !== 'Unknown' && fb !== 'Unknown') { const pair = [fa, fb].sort(), key = JSON.stringify(pair); const edge = genreEdges.get(key) ?? { source: pair[0], target: pair[1], count: 0 }; edge.count++; genreEdges.set(key, edge); }
  }
  const graphEdges = [...edges.values()].sort((a, b) => b.count - a.count).slice(0, 80);
  const bridges = artistRows.slice(0, 30).map(a => {
    const links = graphEdges.filter(e => e.source === a.id || e.target === a.id);
    const neighborFamilies = new Set(links.map(e => mainFamily(e.source === a.id ? e.target : e.source)).filter(f => f !== 'Unknown' && f !== a.family));
    return { ...a, neighbors: links.length, styleCount: a.family === 'Unknown' ? 0 : neighborFamilies.size };
  }).sort((a, b) => b.styleCount - a.styleCount || b.neighbors - a.neighbors);
  const years = [...new Set(events.map(e => new Date(e.at).getUTCFullYear()))].sort();
  const skippedKnown = current.filter(e => e.skipped !== null), shuffleKnown = current.filter(e => e.shuffle !== null);
  const peak = [...daily.values()].sort((a, b) => b.ms - a.ms)[0];
  const newArtists = artistRows.filter(a => lifetime.get(a.id)!.first >= window.from).sort((a, b) => b.first.localeCompare(a.first) || b.plays - a.plays);
  const forgotten = ranked([...lifetime.values()].filter(a => a.plays >= 20 && window.to - a.last >= 180 * DAY)).slice(0, 12).map(a => ({ id: a.id, name: a.name, plays: a.plays, days: Math.floor((window.to - a.last) / DAY), last: day(a.last), family: mainFamily(a.id) }));
  const detail = selectedArtist && artists.has(selectedArtist) ? {
    artist: artistRows.find(a => a.id === selectedArtist)!,
    timeline: [...months.values()].map(m => ({ month: m.month, plays: m.artists.get(selectedArtist) ?? 0 })),
    tracks: [...tracks.values()].filter(t => t.artistId === selectedArtist).sort((a, b) => b.plays - a.plays).slice(0, 10),
  } : null;
  return {
    source: { type: 'spotify-audio-archive' as const, files: archive.files, rawRows: archive.rawRows, musicEvents: events.length, nonMusic: archive.nonMusic, invalid: archive.invalid, duplicates: archive.duplicates, from: window.first === null ? null : day(window.first), to: window.last === null ? null : day(window.last), years, timezone: 'UTC' },
    period: { id: period, from: window.days ? day(window.from) : null, to: window.days ? day(window.to - 1) : null, days: window.days },
    summary: { events: current.length, plays: plays.length, short: current.length - plays.length, hours: round(current.reduce((n, e) => n + e.ms, 0) / 3600000), artists: artists.size, tracks: tracks.size, activeDays: [...daily.values()].filter(d => d.plays > 0).length, genreCoverage: round(percentage(knownPlays, plays.length)), skippedRate: skippedKnown.length ? round(percentage(skippedKnown.filter(e => e.skipped).length, skippedKnown.length)) : null, skippedKnown: skippedKnown.length, shuffleRate: shuffleKnown.length ? round(percentage(shuffleKnown.filter(e => e.shuffle).length, shuffleKnown.length)) : null, peak: peak ? { day: peak.day, hours: round(peak.ms / 3600000) } : null },
    tracksPerArtist, monthly, annual, families, heatmap, artists: artistRows.slice(0, 100),
    topTracks: [...tracks.values()].sort((a, b) => b.plays - a.plays || a.id.localeCompare(b.id)).slice(0, 12),
    comparison: { available: firstTotal >= 30 && secondTotal >= 30, from: window.days ? day(window.from) : null, middle: window.days ? new Date(midpoint).toISOString() : null, to: window.days ? day(window.to - 1) : null, firstPlays: firstTotal, secondPlays: secondTotal, movements: firstTotal >= 30 && secondTotal >= 30 ? movements.slice(0, 12) : [] },
    graph: { nodes: artistRows.slice(0, 30), edges: graphEdges, genreEdges: [...genreEdges.values()].sort((a, b) => b.count - a.count), bridges: bridges.filter(a => a.styleCount > 0).slice(0, 10) },
    discoveries: { newCount: newArtists.length, newArtists: newArtists.slice(0, 12), retained: newArtists.filter(a => a.days >= 5 && Date.parse(a.last) - Date.parse(a.first) >= 7 * DAY).sort((a, b) => b.plays - a.plays).slice(0, 12), forgotten, returns: returns.sort((a, b) => b.at.localeCompare(a.at) || b.days - a.days).slice(0, 20), baselineArtists: [...lifetime.values()].filter(a => a.first < window.from).length },
    releaseMatrix: buildReleaseMatrix(plays, releaseMetadata, playFamilies),
    detail,
  };
}
export type HistoryAnalytics = ReturnType<typeof buildHistoryAnalytics>;
