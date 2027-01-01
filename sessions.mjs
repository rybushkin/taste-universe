import {profile,styleKey} from './src/context.mjs'

// Only the artist whose total just grew can enter the top five. Store a
// snapshot on changes so even a backwards seek needs just a binary search.
function listeningRace(rows){
  const totals=new Map(),debuted=new Set(),top=[]
  const order=(x,y)=>totals.get(y)-totals.get(x)||x-y
  let changed=false
  function add(id,ms){
    totals.set(id,(totals.get(id)||0)+ms)
    if(ms>=30000)debuted.add(id)
    if(!debuted.has(id)||!ms)return
    if(!top.includes(id)){
      if(top.length===5&&order(id,top[4])>=0)return
      top.push(id)
    }
    top.sort(order)
    if(top.length>5)top.pop()
    changed=true
  }
  function save(k){
    if(!changed||k<0)return
    if(rows.at(-1)?.[0]===k)rows.pop()
    rows.push([k,...top.flatMap(id=>[id,totals.get(id)])])
    changed=false
  }
  return {add,save}
}

// Keep only the count and latest example per pair and UTC year. Track
// indices refer to the final, play-sorted track lists in the local archive.
export function sessions(events,years,names,styles,tags){
  const indices=new Map()
  for(const a of names.values())indices.set(a.id,new Map(a.tracks.map((t,i)=>[t.track,i])))
  const byYear=new Map(years.map((year,i)=>[year,i]))
  const artists=years.map(()=>new Map())
  const leaders=[-1,...years.keys()].map(y=>new Map(profile(styles,y).ranked.slice(0,4).map(s=>[styleKey(s.name),s.id])))
  const paths=leaders.map(()=>new Map())
  function record(map,x,y,example){
    const key=Math.min(x,y)+'/'+Math.max(x,y)
    map.set(key,[x,y,(map.get(key)?.[2]||0)+1,...example])
  }
  const sorted=[...events].sort((a,b)=>a.at-b.at)
  // A positive entry continues a session. The offset leaves artist zero
  // available for both signs. Never export raw timestamps or account keys.
  const replay={sequence:[],tracks:[],days:[],mileage:[],debuts:[],leaders:[]}
  const race=listeningRace(replay.leaders)
  let ms=0
  for(let i=0;i<sorted.length;i++){
    const a=sorted[i-1],b=sorted[i]
    ms+=b.ms
    const artist=names.get(b.artist)
    if(artist&&byYear.has(new Date(b.at).getUTCFullYear()))race.add(artist.id,b.ms)
    if(b.ms<30000)continue
    const z=artist.id,day=Math.floor(b.at/86400000)
    const k=replay.sequence.length,track=indices.get(z).get(b.track)
    race.save(k)
    replay.sequence.push(-(z+1))
    replay.tracks.push(track)
    replay.debuts[z]??=track
    if(replay.days.at(-1)?.[1]!==day)replay.days.push([k,day])
    replay.mileage.push(ms)
    if(!a||a.artist===b.artist||a.ms<30000)continue
    // Allow brief crossfades, but exclude simultaneous streams and long pauses.
    const gap=b.at-(a.end??a.at+a.ms)
    if(gap < -12000||gap>600000)continue
    const y=byYear.get(new Date(b.at).getUTCFullYear())
    if(y===undefined||years[y]!==new Date(a.at).getUTCFullYear())continue
    replay.sequence[k]=z+1
    const x=names.get(a.artist).id
    const example=[indices.get(x).get(a.track),track,day]
    record(artists[y],x,z,example)
    for(const period of [0,y+1]){
      const top=leaders[period]
      const marked=t=>new Set((tags.get(t.track)||[]).map(k=>top.get(styleKey(k))).filter(id=>id!=null))
      const left=marked(a),right=marked(b)
      // Avoid manufacturing a bridge from two tracks carrying the same tags.
      for(const from of left)for(const to of right){
        if(!left.has(to)&&!right.has(from))record(paths[period],from,to,[x,z,...example])
      }
    }
  }
  const values=m=>[...m.values()]
  race.save(replay.sequence.length-1)
  if(replay.sequence.length)replay.mileage[replay.sequence.length-1]=ms
  return {pairs:artists.map(values),paths:paths.map(values),replay}
}
