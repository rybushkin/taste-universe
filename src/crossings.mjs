import {artistKey,roster} from './outer.mjs'
import {describe} from './evidence.mjs'

const weights={remix:3,feature:2,recording:1}
function add(m,k,v){
  if(!m.has(k))m.set(k,[])
  m.get(k).push(v)
}
const allowed=w=>weights[w.role]&&w.title&&/^https:\/\//.test(w.source)&&!/\b(bootleg|unofficial|mashup)\b/i.test(w.title)

// Do the name join once, without appending provisional guests to the library.
// A joint act remains a single credit, exactly as on its destination planet.
export function indexCrossings(artists,guests,styles){
  const targets=new Map(),names=new Map(),edges=[]
  const empty=new Map()
  styles.forEach((s,id)=>roster(s,empty,-1).forEach(({name,titles},index)=>{
    add(targets,artistKey(name),{id,index,name,titles})
  }))
  function register(name,id){
    const key=artistKey(name)
    if(targets.has(key))names.set(key,names.has(key)&&names.get(key)!==id?null:id)
  }
  for(const a of artists)if(a.plays)register(a.name,a.id)
  for(const [id,name] of guests)register(name,id)
  function link(host,act,work){
    if(!host?.plays||host===act||!work||!allowed(work))return
    const key=artistKey(act.name)
    if(names.get(key)!==act.id||artistKey(host.name)===key)return
    for(const target of targets.get(key)){
      // Single-word guest aliases collide frequently between unrelated scenes.
      // In that case require a second match on the recording itself.
      if(!act.plays&&!/\s/.test(key)&&!target.titles.some(t=>artistKey(t)===artistKey(work.edition||work.title)))continue
      edges.push({host,guest:!act.plays,id:target.id,index:target.index,name:target.name,role:work.role,
        ...describe(host,act,work)})
    }
  }
  for(const host of artists)if(host.plays)for(const l of host.links){
    const act=artists[l.to]
    if(!act?.plays||!targets.has(artistKey(act.name)))continue
    let best
    for(const w of l.works)if(allowed(w)&&(!best||weights[w.role]>weights[best.role]))best=w
    link(host,act,best)
  }
  for(const [id,name,works] of guests){
    if(!targets.has(artistKey(name)))continue
    for(const [host,role,title,ref,guestActs,,edition] of works){
      if(!ref)continue
      const url=ref.length===22?'https://open.spotify.com/track/':'https://musicbrainz.org/recording/'
      link(artists[host],{name,id},{role,title,edition,source:url+ref,actor:guestActs?id:host})
    }
  }
  let cached
  return (model,year)=>{
    if(cached?.model===model&&cached.year===year)return cached
    const from=new Map(),into=new Map(),all=[]
    for(const e of edges){
      const style=model.items[e.id]
      const n=year<0?e.host.plays:e.host.years[year]
      if(style.count||!n)continue
      const score=Math.log2(1+n)+weights[e.role]*1.4+(e.guest?1.8:0)
      const route={...e,style,score}
      all.push(route)
      add(from,e.host.id,route)
      add(into,style.id,route)
    }
    const order=(a,b)=>b.score-a.score
    for(const list of [...from.values(),...into.values(),all])list.sort(order)
    return cached={model,year,from,into,all}
  }
}
