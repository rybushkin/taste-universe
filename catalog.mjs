import {styleKey,periods} from './src/context.mjs'
import {topAlbums,albumCharts} from './top-albums.mjs'
import {sessions} from './sessions.mjs'
import {indexStyleTime} from './style-leaders.mjs'
import {genreFamily} from './lib/genres/taxonomy.ts'
const top=m=>[...m].sort((a,b)=>b[1]-a[1])
const inc=(m,key,n=1)=>m.set(key,(m.get(key)||0)+n)
const normalize=s=>s.toLowerCase().trim().replace(/hip-hop/g,'hip hop').replace(/^(dnb|drum and bass)$/,'drum & bass')
const day=ms=>new Date(ms).toISOString().slice(0,10)
export function catalog(archive,tags){
  const ev=archive.events.filter(e=>e.ms>=30000).sort((a,b)=>a.at-b.at)
  if(!ev.length)throw Error('No music plays lasting at least 30 seconds were found.')
  const years=Array.from(new Set(ev.map(e=>new Date(e.at).getUTCFullYear())))
  const names=new Map(),artists=[]
  function create(name,key){
    const a={id:artists.length,name,plays:0,years:years.map(()=>0),listening:years.map(()=>0),tracks:new Map(),families:new Map(),links:[]}
    names.set(key,a);artists.push(a)
    return a
  }
  for (const e of ev){
    const a=names.get(e.artist)||create(e.name,e.artist)
    const yi=years.indexOf(new Date(e.at).getUTCFullYear())
    a.plays++;a.years[yi]++
    const t=a.tracks.get(e.track)||{title:e.title,album:e.album,track:e.track,n:0,counts:years.map(()=>0)}
    if(t.last){
      const gap=Math.floor(e.at/86400000)-Math.floor(t.last/86400000)
      if(gap>(t.echo?.days||0)) t.echo={days:gap,from:day(t.last),to:day(e.at),title:t.title}
    }
    t.n++;t.counts[yi]++;t.last=e.at
    a.tracks.set(e.track,t)
    const families=new Set((tags.get(e.track)||[]).map(genreFamily))
    for (const f of families)inc(a.families,f,1/families.size)
  }
  // Match Stats, including partial listens. Only a qualifying play creates a planet.
  for(const e of archive.events){
    const a=names.get(e.artist)
    if(!a)continue
    const i=years.indexOf(new Date(e.at).getUTCFullYear())
    if(i>=0)a.listening[i]+=e.ms
  }
  artists.sort((a,b)=>b.plays-a.plays)
  artists.forEach((a,i)=>{a.id=i})
  const genres=[...new Set(artists.flatMap(a=>[...a.families.keys()]))].sort()
  const labels=new Map()
  for(const e of ev)for(const name of tags.get(e.track)||[])labels.set(styleKey(name),name)
  const styles=[...labels.values()].map((name,i)=>({
    name,pos:[.5+.4*Math.cos(i*2.4),.5+.4*Math.sin(i*2.4)],family:genreFamily(name),samples:[]
  }))
  const lookup=new Map(styles.map(s=>[styleKey(s.name),s]))
  indexStyleTime(archive.events,years,names,tags,lookup)
  // Keep all families per recording for intersections and fractional shares.
  for(const a of artists){
    for(const t of a.tracks.values()){
      const labels=tags.get(t.track)||[]
      const keys=new Set(labels.map(styleKey))
      for(const key of keys){
        const item=lookup.get(key)
        if(!item)continue
        const tag=labels.find(t=>styleKey(t)===key)
        if(item.samples.length<12&&!item.samples.some(([name])=>name===a.name))item.samples.push([a.name,t.title])
        item.family=genreFamily(tag)
        item.branch=normalize(tag)
        item.plays??=years.map(()=>0)
        item.weight??=years.map(()=>0)
        for(const [i,n] of t.counts.entries()){
          item.plays[i]+=n
          item.weight[i]+=n/keys.size
        }
      }
      t.groups=[...new Set(labels.map(label=>genres.indexOf(genreFamily(label))))]
      t.styles=t.groups.map(id=>{
        const family=genres[id]
        const names=[...new Set(labels.filter(t=>genreFamily(t)===family).map(normalize).filter(t=>t))]
        return names.length?names:['Unspecified']
      })
    }
  }
  const totalTime=a=>a.listening.reduce((sum,v)=>sum+v,0)
  const peak=artists.reduce((max,a)=>Math.max(max,totalTime(a)),1)
  for(const a of artists){
    a.family=top(a.families)[0]?.[0]||'Unknown'
    a.reach=25+75*Math.sqrt(totalTime(a)/peak)
    delete a.families
    a.tracks=[...a.tracks.values()].sort((a,b)=>b.n-a.n)
    a.echo=a.tracks.filter(t=>t.n>=10 && t.echo?.days>=180).sort((x,y)=>y.echo.days-x.echo.days)[0]?.echo
    for(const t of a.tracks){delete t.last;delete t.echo}
  }
  for(const [key,album] of topAlbums(ev))names.get(key).topAlbum=album
  const albums=albumCharts(archive.events,years)
  for(const row of albums.flat())row.artist=names.get(row.artist).id
  const history=sessions(archive.events,years,names,styles,tags)
  return {artists,years,genres,plays:ev.length,styles,stats:periods(archive.events,years),history,albums}
}
