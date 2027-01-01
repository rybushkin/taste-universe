import {styleKey} from './src/context.mjs'

// A tagged listen contributes its full duration once per distinct style.
// The all-time slot includes years with only short fragments, as in Play.
export function indexStyleTime(events,years,names,tags,lookup){
  const totals=new Map()
  for(const e of events){
    const y=years.indexOf(new Date(e.at).getUTCFullYear())
    if(y<0)continue
    const artist=names.get(e.artist)
    for(const key of new Set((tags.get(e.track)||[]).map(styleKey))){
      const style=lookup.get(key)
      if(!style)continue
      style.listening??=years.map(()=>0)
      style.listening[y]+=e.ms
      if(!artist||!e.ms)continue
      if(!totals.has(style))totals.set(style,new Map())
      const artists=totals.get(style)
      if(!artists.has(artist.id))artists.set(artist.id,{ms:years.map(()=>0),qualified:new Set()})
      const row=artists.get(artist.id)
      row.ms[y]+=e.ms
      if(e.ms>=30000)row.qualified.add(y)
    }
  }
  // Ship just the winner for each period. A planet needs one qualifying
  // play in that period. Ties use the same artist order as the live top five.
  for(const [style,artists] of totals){
    const leaders=Array(years.length+1).fill(null)
    for(const [id,{ms,qualified}] of artists){
      if(!qualified.size)continue
      const compare=(i,time)=>{
        const best=leaders[i]
        if(!best||time>best[1]||time===best[1]&&id<best[0])leaders[i]=[id,time]
      }
      compare(0,ms.reduce((sum,n)=>sum+n,0))
      for(const y of qualified)compare(y+1,ms[y])
    }
    if(leaders[0])style.leaders=leaders
  }
}
