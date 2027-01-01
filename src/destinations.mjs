import {explain} from './evidence.mjs'
// Resolve the landing genre from recordings that exist under the current year filter.
function family(a,genres,year){
  if(year<0)return a.family
  const weights=new Map()
  for(const t of a.tracks){
    if(!t.counts[year])continue
    for(const id of t.groups)weights.set(id,(weights.get(id)||0)+t.counts[year]/t.groups.length)
  }
  return genres[[...weights].sort((a,b)=>b[1]-a[1])[0]?.[0]]
}

export function destinations(source,artists,genres,year,origin,visible,links=source.links){
  const pool=new Map()
  function add(id,weight){
    const artist=artists[id]
    if(artist.hidden||artist===source||pool.has(id)||year>=0&&!artist.years[year])return
    const genre=family(artist,genres,year)
    if(!genre||genre==='Unknown')return
    const score=weight+(genre!==origin?12:0)+(visible.has(id)?12:0)
    pool.set(id,{artist,genre,score})
  }
  for(const l of links)if(l.works?.length)add(l.to,l.rank)
  // Prefer one real exit to each neighbouring genre before repeating a destination.
  const picks=[],used=new Set()
  while(picks.length<4&&pool.size){
    const score=d=>d.score-(used.has(d.genre)?20:0)
    const best=[...pool.values()].reduce((a,b)=>score(b)>score(a)?b:a)
    picks.push(best);pool.delete(best.artist.id);used.add(best.genre)
  }
  return picks.map(d=>{
    const link=links.find(l=>l.to===d.artist.id)
    return {...d,...explain(source,d.artist,year,link)}
  })
}
