import {albumRanking} from './src/albums.mjs'

// Ignore typographic variations such as "MM..FOOD" / "MM...FOOD".
// Keep edition suffixes and punctuation-only titles distinct.
export function releaseKey(title){
  return title.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ')
    .replace(/[‘’]/g,"'").replace(/[—–]/g,'-').replace(/(?<=\p{L})\.{2,}(?=\p{L})/gu,'…')
}

// Count plays before tracks are flattened for the interactive catalogue.
// The same Spotify recording can have different album names across exports.
export function topAlbums(events){
  const artists=new Map()
  for(const {artist,album,track,ms,at} of events){
    if(ms<30000||!album?.trim())continue
    const key=releaseKey(album)
    if(!artists.has(artist))artists.set(artist,new Map())
    const releases=artists.get(artist)
    if(!releases.has(key))releases.set(key,{title:album,plays:0,last:-Infinity,tracks:new Map()})
    const r=releases.get(key)
    r.plays++
    if(at>r.last){r.last=at;r.title=album}
    if(/^[a-zA-Z0-9]{22}$/.test(track))r.tracks.set(track,(r.tracks.get(track)||0)+1)
  }
  const result=new Map()
  for(const [artist,releases] of artists){
    const r=[...releases.values()].sort((a,b)=>b.plays-a.plays||b.last-a.last||a.title.localeCompare(b.title))[0]
    const tracks=[...r.tracks].sort((a,b)=>b[1]-a[1]).map(([id])=>id)
    result.set(artist,{title:r.title,plays:r.plays,tracks})
  }
  return result
}

// Aggregate before flattening tracks. An ID can move between releases in the archive.
// Only the union of both rankings travels to the browser, with exact per-release plays.
export function albumCharts(events,years){
  const periods=[new Map(),...years.map(()=>new Map())]
  const byYear=new Map(years.map((y,i)=>[y,periods[i+1]]))
  for(const {artist,album,at,ms,track} of events){
    if(!album?.trim())continue
    const key=JSON.stringify([artist,releaseKey(album)])
    for(const period of [periods[0],byYear.get(new Date(at).getUTCFullYear())]){
      if(!period)continue
      if(!period.has(key))period.set(key,{artist,title:album,ms:0,plays:0,tracks:new Map(),last:-Infinity})
      const row=period.get(key)
      row.ms+=ms
      if(ms<30000)continue
      if(at>row.last){row.last=at;row.title=album}
      row.plays++
      row.tracks.set(track,(row.tracks.get(track)||0)+1)
    }
  }
  return periods.map(period=>{
    const rows=[...period.values()].filter(r=>r.plays)
    const selected=new Set([...albumRanking(rows,true),...albumRanking(rows,false)])
    return [...selected].map(({artist,title,ms,plays,tracks})=>{
      const entries=[...tracks].sort((a,b)=>b[1]-a[1])
      return {artist,title,ms,plays,tracks:entries.map(([id])=>id),counts:entries.map(([,n])=>n)}
    })
  })
}
