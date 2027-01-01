export function summarize(artists,genres,year){
  const groups=genres.map((name,id)=>({name,id,plays:0,weight:0,members:new Map()}))
  const styles=genres.map(()=>new Map())
  const pairs=new Map()
  let total=0,unique=0
  for(const artist of artists){
    const hits=year<0?artist.plays:artist.years[year]
    if(!hits)continue
    unique++
    total+=hits
    const families=new Set()
    for(const t of artist.tracks){
      const n=year<0?t.n:t.counts[year]
      if(!n)continue
      for(const [i,id] of t.groups.entries()){
        const g=groups[id]
        g.weight+=n/t.groups.length
        g.plays+=n
        g.members.set(artist.id,(g.members.get(artist.id)||0)+n)
        families.add(id)
        const tags=t.styles[i]
        for(const name of tags){
          if(!styles[id].has(name))styles[id].set(name,{name,plays:0,weight:0,members:new Map()})
          const style=styles[id].get(name)
          style.plays+=n
          style.weight+=n/t.groups.length/tags.length
          style.members.set(artist.id,(style.members.get(artist.id)||0)+n)
        }
      }
    }
    for(const a of families)for(const b of families)if(a<b){
      const key=a*groups.length+b
      if(!pairs.has(key))pairs.set(key,{a,b,ids:[]})
      pairs.get(key).ids.push(artist.id)
    }
  }
  for(const g of groups){
    g.styles=[...styles[g.id].values()].sort((a,b)=>b.weight-a.weight)
    for(const node of [g,...g.styles]){
      node.list=[...node.members.keys()].sort((a,b)=>node.members.get(b)-node.members.get(a))
    }
    g.share=g.weight/total
  }
  const edges=[...pairs.values()].sort((x,y)=>y.ids.length-x.ids.length)
  return {groups,edges,total,unique}
}

// Keep the most-played planets and saved route stops in place. If none of
// the visible artists worked together, use the last slots for a real pair
// within this same style and year. A style with no credits stays unlinked.
export function creditedPair(style,artists,size,linksFor=a=>a.links){
  if(!style||style.list.length<=size)return []
  const visible=new Set(style.list.slice(0,size))
  let candidate
  for(const id of style.list){
    for(const l of linksFor(artists[id])){
      if(!style.members.has(l.to))continue
      if(visible.has(id)&&visible.has(l.to))return []
      candidate??=[id,l.to]
    }
    if(!visible.has(id)&&candidate)break
  }
  return candidate||[]
}
