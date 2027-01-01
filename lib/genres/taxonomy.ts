/** Editorial taxonomy v1. First matching rule wins; original labels are retained. */
export const FAMILY_COLORS: Record<string, string> = {
  Electronic: '#c34835', Rock: '#637665', Pop: '#ad7944', 'Hip-hop': '#555f87',
  'R&B / Soul': '#93708b', Jazz: '#457e85', Metal: '#5a5550', Folk: '#9b8b50',
  Classical: '#6b839a', Reggae: '#668e53', Latin: '#ba6e63', Blues: '#677a92',
  Country: '#9c704c', 'World / Traditional': '#8d7867', Other: '#9a9290', Unknown: '#b5b0a9',
};
const rules: [string, RegExp][] = [
  ['Metal', /metal|grindcore|deathcore/],
  ['Rock', /rock|punk|shoegaze|grunge|britpop|emo\b/],
  ['Jazz', /jazz|bebop|swing/], ['Blues', /blues/],
  ['Classical', /classical|baroque|opera\b|orchestral|chamber|symphon/],
  ['Reggae', /reggae|dancehall|ska\b|^dub$/],
  ['Latin', /latin|reggaeton|salsa|bossa nova|cumbia|bachata|samba|tango/],
  ['Country', /country|bluegrass|americana/],
  ['Folk', /folk|singer.songwriter/],
  ['R&B / Soul', /r&b|rhythm and blues|soul|funk|gospel/],
  ['Hip-hop', /horrorcore|dirty south|boom bap|turntablism|gangsta|hip.hop|\brap\b|grime|^trap$/],
  ['Electronic', /moombahton|chillwave|indietronica|vaporwave|glitch|chillout|jungle|drum & bass|big beat|dub techno|electro|house|techno|trance|ambient|garage|break|drum and bass|dnb|dubstep|bassline|edm|idm|dance|downtempo|trip.hop|synth|disco|^club$|future bass/],
  ['Pop', /pop/], ['World / Traditional', /traditional|world|afrobeat|flamenco|celtic/],
];
export function genreFamily(genre: string) { if (genre.toLowerCase() === "unknown") return "Unknown"; return rules.find(([, pattern]) => pattern.test(genre.toLowerCase()))?.[0] ?? 'Other'; }
