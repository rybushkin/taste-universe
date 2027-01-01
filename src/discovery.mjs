import {V,viewpoint,planetScale} from './world.mjs'

// A satellite's location is relative to the selected orbit. Project a few
// separate depths into open parts of that orbit, away from HUD shortcuts.
export function positions(host,w,h,shot){
  const narrow=w/h<1,compact=w<=760||h<540||w/h<1.22
  const slots=narrow?[[.215,.123,.83],[.785,.134,.96]]:
    compact?[[.195,.48,.86],[.825,.54,.93]]:
    [[.245,.52,.89],[.775,.56,.82],[.385,.198,.96]]
  const eye=viewpoint(host,w/h,shot),f=h/2/Math.tan(55*Math.PI/360)
  const r=Math.min(compact?11:17,Math.max(9,h*.018))
  return slots.map(([x,y,d])=>{
    const depth=(eye.z-host.p.z)*d
    const scale=depth/f
    const py=narrow?Math.max(78,h*y):y*h
    return {p:eye.clone().add(V((x-.5)*w*scale,(h/2-py)*scale,-depth)),base:r*scale}
  })
}
export function makeDiscoveries(artists,guests,storage,width,height){
  const key='taste.flight.discoveries.01'
  const catalog=new Map(),orbits=new Map(),opened=new Map(),entries=[]
  for(const item of guests){
    catalog.set(item[0],item)
    for(const [id,,,,,rank] of item[2]){
      if(!orbits.has(id))orbits.set(id,[])
      orbits.get(id).push({item,rank})
    }
  }
  for(const list of orbits.values())list.sort((a,b)=>b.rank-a.rank||b.item[2].length-a.item[2].length)
  function place(a,slot){
    const base=slot.base*(.62+.72*planetScale(a.reach))
    return Object.assign(a,{p:slot.p,base,r:base,toR:base})
  }
  function body(item,host){
    return {id:-1,name:item[1],key:item[0],reach:item[3],guest:true,hidden:true,fixed:true,host:host.id,
      family:host.family,screen:{x:0,y:0,z:-1,r:0},links:[],
      plays:0,years:host.years.map(()=>0),tracks:[]}
  }
  function unlock(a){
    if(opened.has(a.key))return false
    a.id=artists.length
    artists.push(a)
    opened.set(a.key,a)
    entries.push([a.key,artists[a.host].name])
    for(const [id,role,title,source,guestActs,rank,edition] of catalog.get(a.key)[2]){
      const url=source.length===22?'https://open.spotify.com/track/':'https://musicbrainz.org/recording/'
      const works=[{role,title,edition,source:url+source,actor:guestActs?a.id:id}]
      artists[id].links.push({to:a.id,rank,works})
      a.links.push({to:id,rank,works})
    }
    a.links.sort((x,y)=>Number(y.to===a.host)-Number(x.to===a.host)||y.rank-x.rank)
    return true
  }
  let saved
  try{saved=JSON.parse(storage?.getItem(key)||'[]')}catch{}
  const batches=new Map((Array.isArray(saved?.batches)?saved.batches:[]).filter(pair=>Array.isArray(pair)&&Array.isArray(pair[1])))
  const rows=saved?.found||saved
  for(const row of Array.isArray(rows)?rows:[]){
    if(!Array.isArray(row))continue
    const item=catalog.get(row[0])
    if(!item||opened.has(item[0]))continue
    const host=artists[item[2].find(([id])=>artists[id].name===row[1])?.[0]??item[2][0][0]]
    unlock(place(body(item,host),positions(host,width,height)[0]))
  }
  let group=[],pool=[],host=null,aligned=false
  function select(a,w,h,next=false,shot){
    if(!a){
      for(const b of group)b.screen.z=-1
      group=[];pool=[];host=null
      return
    }
    const same=a===host
    host=a
    aligned=false
    pool=orbits.get(a.id)||[]
    const slots=pool.length?positions(host,w,h,shot):[]
    const fresh=pool.filter(x=>!opened.has(x.item[0]))
    const recent=pool.filter(x=>opened.has(x.item[0])).sort((x,y)=>opened.get(y.item[0]).id-opened.get(x.item[0]).id)
    const available=new Set(pool.map(x=>x.item[0]))
    const last=same?group.map(b=>b.key):batches.get(host.name)||[]
    const previous=next&&fresh.length&&group.every(b=>b.id>=0)?[]:last.filter(k=>available.has(k))
    const order=new Set([...previous,...fresh.map(x=>x.item[0]),...recent.map(x=>x.item[0])])
    for(const a of group)a.screen.z=-1
    group=[...order].slice(0,slots.length).map((id,i)=>{
      return place(opened.get(id)||body(catalog.get(id),host),slots[i])
    })
  }
  function pulse(scan){
    let n=0
    for(const a of group)if(a.id<0&&a.screen.z>0&&scan.reached(a.screen)&&unlock(a))n++
    if(n){
      batches.set(host.name,group.map(a=>a.key))
      try{storage?.setItem(key,JSON.stringify({found:entries,batches:[...batches]}))}catch{}
    }
    return n
  }
  // Choose a clear spot once when entering an orbit, never nudge a planet
  // under the moving pointer. The plane of each satellite stays at its depth.
  function align(frame,w,h,focal){
    if(aligned||!group.length)return
    aligned=true
    const obstacles=frame.filter(a=>!a.guest&&a.screen.r>5).map(a=>a.screen)
    const compact=w<760||h<540||w/h<1.22
    const shifts=w<h?[[0,0],[0,-14],[-16,0],[16,0]]:
      [[0,0],[-46,0],[46,0],[0,-40],[0,40],[-90,0],[90,0],[-55,-35],[55,-35],[-55,36],[55,36]]
    for(const a of group){
      const s=a.screen
      let min=Infinity,move=[0,0]
      for(const [dx,dy] of shifts){
        const x=s.x+dx,y=s.y+dy
        if(x<Math.min(89,w*.2)||x>w-Math.min(89,w*.2)||y<(w<h?75:Math.min(100,h*.22))||y>h*.64)continue
        let cost=Math.hypot(dx,dy)/6
        for(const b of obstacles){
          const gap=Math.hypot(b.x-x,b.y-y)-b.r-s.r
          cost+=Math.max(0,21-gap)*5
          if(w>=h){
            const u=Math.max(0,Math.abs(b.x-x)-(compact?62:86)),v=Math.max(0,Math.abs(b.y-y-s.r-30)-25)
            cost+=Math.max(0,b.r+6-Math.hypot(u,v))
          }
        }
        if(cost<min){min=cost;move=[dx,dy]}
        if(!cost)break
      }
      const [dx,dy]=move
      a.p.x+=dx*s.z/focal;a.p.y-=dy*s.z/focal
      s.x+=dx;s.y+=dy
      obstacles.push(s)
    }
  }
  return {select,pulse,align,get group(){return group},get total(){return pool.length},
    get remaining(){return pool.reduce((n,x)=>n+!opened.has(x.item[0]),0)},
    get opened(){return [...opened.values()]}}
}
