export function styleKey(s){
  return s.toLowerCase().trim().replace(/[. /-]+/g,' ').replace(/^(dnb|drum & bass)$/,'drum and bass')
}

export function periods(events,years){
  const blank=()=>({ms:0,plays:0,tracks:new Set(),artists:new Set(),months:new Set(),fresh:0,start:null,end:null})
  const all=blank(),annual=years.map(blank)
  const first=new Map()
  for(const e of events){
    const stamp=new Date(e.at),day=stamp.toISOString().slice(0,10)
    const y=years.indexOf(stamp.getUTCFullYear())
    for(const period of [all,annual[y]]){
      if(!period)continue
      if(!period.start||day<period.start)period.start=day
      if(!period.end||day>period.end)period.end=day
      period.ms+=e.ms
      period.months.add(day.slice(0,7))
      if(e.ms<30000)continue
      period.plays++
      period.tracks.add(e.track)
      period.artists.add(e.artist)
    }
    if(y>=0&&e.ms>=30000&&(!first.has(e.artist)||y<first.get(e.artist)))first.set(e.artist,y)
  }
  for(const y of first.values())annual[y].fresh++
  all.fresh=first.size
  for(const p of [all,...annual]){
    p.months=p.months.size
    p.tracks=p.tracks.size
    p.artists=p.artists.size
  }
  return {all,annual}
}

// Anchor the map in the best represented coordinate-bearing tags. A rare
// one-off stays visible but cannot make a whole region look familiar.
export function profile(catalog,year){
  const sum=series=>!series?0:year<0?series.reduce((a,b)=>a+b,0):series[year]||0
  const items=catalog.map((s,id)=>({...s,id,count:sum(s.plays),mass:sum(s.weight),near:null,distance:null}))
  const placed=items.filter(s=>s.pos)
  const ranked=placed.filter(s=>s.count).sort((a,b)=>b.mass-a.mass)
  const anchors=ranked.slice(0,32)
  for(const s of placed){
    if(s.count){s.light=1;s.distance=0;continue}
    let best=Infinity
    for(const a of anchors){
      const d=(s.pos[0]-a.pos[0])**2+(s.pos[1]-a.pos[1])**2
      if(d<best){best=d;s.near=a}
    }
    s.distance=s.near?Math.sqrt(best):null
    s.light=.12+.59*Math.exp(-6.5*(s.distance??1))
  }
  return {items,placed,ranked,anchors,heard:items.filter(s=>s.count).length}
}
export const proximity=s=>s.count?'In your history':s.distance==null?'Distance unknown':
  s.distance<.075?'Close to your taste':s.distance<.2?'Further out':'Distant'
export const label=name=>(name[0].toUpperCase()+name.slice(1))
  .replace(/\b(idm|edm|r&b|ebm|ukg|uk|us|atl|dfw)\b/gi,x=>x.toUpperCase())
  .replace(/\b(k|j) pop\b/gi,(_,x)=>x.toUpperCase()+'-pop')
  .replace(/hip hop/gi,x=>x.slice(0,3)+'-hop')
