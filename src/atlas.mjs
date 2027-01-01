import {galaxy} from './galaxy.mjs'
import {makeExpedition} from './expedition.mjs'
import {makeField} from './field.mjs'
import {makeLaunch} from './launch.mjs'
import {label} from './context.mjs'
import {describe} from './evidence.mjs'
import {example} from './listening.mjs'
import palette from './orbit-colors.json'
import {segments,visibleWithStops,genreBend,boundary} from './trail.mjs'
import {clusterPairs,planetPairs,curve,clearBend,diskMask} from './scan.mjs'
import * as T from 'three'
import {illuminate,planetLight} from './sky.mjs'
import {V,viewpoint,yearRadius,planetScale} from './world.mjs'
import {summarize,creditedPair} from './genres.mjs'
const $=id=>document.getElementById(id)
const num=n=>n.toLocaleString('en-US')
const percent=n=>n>0&&n<.001?'<0.1%':(n*100).toFixed(1)+'%'
const clamp=x=>Math.max(0,Math.min(1,x))
const ease=x=>x*x*(3-2*x)
const layouts={
  'Hip-hop':[.325,.432,1,1], Electronic:[.59,.369,1,2], Rock:[.801,.566,2,2],
  'R&B / Soul':[.217,.824,0,1], Reggae:[.277,.026,1,0], Jazz:[.105,.438,0,2],
  Pop:[.63,.843,2,1], Other:[.445,.865,1,3], Latin:[.094,.056,0,0],
  Metal:[.754,.049,2,0], Classical:[.465,.004,0,3], Blues:[.911,.211,2,3],
  Country:[.91,.891,2,4], Folk:[.756,.991,1,4], 'World / Traditional':[.088,.902,0,4]
}
const positions=[[.48,.41],[.23,.52],[.74,.47],[.34,.08],[.61,.91],[.102,.14],[.89,.089],[.34,.935],[.631,.065],[.87,.885],[.097,.906]]
const phone=[[.49,.4],[.234,.07],[.775,.125],[.203,.635],[.774,.658],[.488,.908]]
// The slots set composition only. Reserve enough space for a large artist
// at any stop, including a trail endpoint in the last slot.
const systemWide=[[.48,.435],[.19,.48],[.757,.225],[.659,.812],
  [.304,.092],[.087,.08],[.911,.36],[.081,.91],
  [.57,.051],[.335,.896],[.853,.884]]
const systemTall=[[.49,.432],[.816,.214],[.168,.14],
  [.155,.647],[.812,.748],[.428,.91]]
const fade=(lo,hi,x)=>ease(clamp((x-lo)/(hi-lo)))
const caption=s=>/^(idm|edm|r&b|ebm|ukg)$/i.test(s)?s.toUpperCase():s[0].toUpperCase()+s.slice(1)
const steps=['universe','genre','style']
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const unit=480
function cluster(i,dpr){
  const cloud=galaxy(i+19,dpr)
  cloud.rotation.x=.93+.18*Math.cos(23*i)
  const circle=new T.EllipseCurve(0,0,1.14,1.14,0,2*Math.PI).getPoints(128)
  const orbit=new T.LineLoop(new T.BufferGeometry().setFromPoints(circle),
    new T.LineBasicMaterial({transparent:true,opacity:.2,depthWrite:false}))
  cloud.add(orbit)
  return cloud
}
export function makeAtlas({renderer,dpr,artistBody,styleRing,background,orbit,streaks},artists,genres,{go,shotFor,openArtists,openPairs,openGenres,openStyles,preview,scan,arcs,history,context,linksFor,openPoint,directory,openList,visit}){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(55,1,.002,5000)
  scene.background=new T.Color(0x030303)
  scene.add(background,orbit.ring)
  const map=$('atlas'),nodes=$('nodes'),svg=$('threads')
  const create=(mesh,id)=>{
    scene.add(mesh)
    return {mesh,id,point:V(),r:0}
  }
  const galaxies=genres.map((_,i)=>create(galaxy(i,dpr),i))
  const clusters=positions.map((_,i)=>create(cluster(i,dpr),i))
  const planets=positions.map((_,i)=>create(artistBody(),i))
  const system=styleRing(14500)
  let host=null
  system.ring.visible=false
  scene.add(system.ring)
  const field=makeField(scene,dpr,scan,dive)
  const launch=makeLaunch(field,artists,(s,a)=>dive(s,undefined,a))
  const trip=makeExpedition({scene,artistBody,orbit,nebula:galaxy(41,dpr),dpr,artists,scan,openList,openPoint,visit,
    overview(){if(wide)outerHud(field.state())}})
  let resume=null
  let wide=false,hasOrbit=false
  let flight=null,lastVisit=null
  let data,year=-2,w,h,focal,compact,top,area,active=false
  let sector=null,style=null,chosen=null,via=null,level=-1
  let depth=0,goal=0,automatic=false,aim=null
  const turn=[0,0],angles=[0,0]
  let buttons=[],edges=[],hot=null,dirty=true,network=null
  const outer=document.createElementNS(svg.namespaceURI,'g'),inner=outer.cloneNode()
  const routeSky=$('routeSky')
  svg.append(outer,inner)
  const passage=document.createElementNS(svg.namespaceURI,'g')
  passage.id='passage'
  passage.innerHTML='<path stroke="white" stroke-width="1.5"/><circle fill="white" r="3.5"/>'
  const [trail,bead]=passage.children
  let pivot,star,ringArtist,ringGenre,shot,ringShot,approaching=false,journey=null,pending=null
  function origin(artist){
    if(artist===via?.artist)return via.sector
    return Math.max(0,genres.indexOf(artist.family))
  }
  function updateData(y){
    if(year===y)return
    flight=lastVisit=null
    cancelJourney()
    year=y
    data=summarize(artists,genres,y)
    makeCurves()
    if(!active)return
    if(wide){
      const old=trip.state(),view=field.state()
      if(old?.via&&(context().items[old.styleId].count||y>=0&&!old.via.host.years[y]))old.via=null
      trip.stop()
      outerHud(view)
      if(old)trip.begin(context().items[old.styleId],year,old)
      return
    }
    if(style)style=data.groups[sector].styles.find(s=>s.name===style.name)
    if(!style||!style.members.has(chosen?.id))chosen=null
    depth=goal=Math.min(depth,chosen?3:style?2:sector!==null?1:0)
    rebuild()
  }
  function resize(width,height){
    w=width;h=height;compact=w<=760&&w/h<1.25
    top=compact?87:h<590?60:Math.min(138,h*.16)
    camera.aspect=w/h;camera.updateProjectionMatrix();focal=h*camera.projectionMatrix.elements[5]/2
    if(active){
      if(wide){
        const old=trip.state(),view=field.state()
        trip.stop()
        wide=false
        rebuild()
        outerHud(view)
        if(old)trip.begin(context().items[old.styleId],year,old)
      }else{
        rebuild()
        if(depth<0)field.resize()
      }
    }
  }
  function position(o,x,y,z,r){
    o.point.set((x-.5)*w*(1-z/focal),(h*.5-top-y*area)*(1-z/focal),z)
    o.r=r
    o.localRadius=r*(1-z/focal)
  }
  function address(a,id){
    const genre=id??(active&&level===2&&style?.members.has(a.id)?sector:origin(a))
    const local=active&&sector===genre&&style?.members.has(a.id)?style.name:null
    const previous=a===via?.artist&&genre===via.sector?via.style:null
    return {genre,style:local||previous,artist:a.id}
  }
  function stopStyle(stop){
    if(stop.genre!==sector)return
    const list=data.groups[sector].styles
    if(stop.style)return list.find(s=>s.name===stop.style)
    if(stop.artist!=null)return list.find(s=>s.members.has(stop.artist))
  }
  function stopAt(i,item){
    if(i===0)return {genre:item.id}
    if(i===1)return {genre:sector,style:item.style.name}
    return address(item.a,sector)
  }
  function arrange(){
    for(const g of data.groups){
      const o=galaxies[g.id]
      const [x,y,col,row]=layouts[g.name]||[.5,.5,1,1]
      const px=compact?.166+col*.334+Math.sin(row*3.5+col*1.2)*.027:x
      const py=compact?row*.236+(col%2)*.055:y
      const r=Math.min(area*(compact?.165:.22),w*(compact?.187:.108))*(.268+1.3*Math.sqrt(g.share))
      position(o,px,py,Math.cos(g.id*7.7)*focal*.105,r)
      o.mesh.material.uniforms.colour.value.set(palette[g.name]||palette.Other).convertLinearToSRGB()
      o.light=.24+1.12*Math.sqrt(g.share)
      o.mesh.geometry.setDrawRange(0,Math.floor(13400*Math.min(1,.17+1.65*Math.sqrt(g.share))))
    }
    const group=data.groups[sector],slots=compact?phone:positions
    const sorted=group?.styles.slice().sort((a,b)=>Number(a.name==='Unspecified')-Number(b.name==='Unspecified'))||[]
    const pins=history.steps.slice().reverse().flatMap(s=>[s.to,s.from]).filter(p=>p.genre===sector)
    const styles=visibleWithStops(sorted,slots.length,[style,...pins.map(stopStyle)])
    const ids=visibleWithStops(style?.list||[],slots.length,[chosen?.id,...pins.filter(p=>stopStyle(p)===style).map(p=>p.artist),...creditedPair(style,artists,slots.length,linksFor)])
    if(flight?.launch&&chosen){
      const i=ids.indexOf(chosen.id)
      if(i>0)[ids[0],ids[i]]=[ids[i],ids[0]]
    }
    for(const [i,c] of clusters.entries()){
      const p=planets[i]
      c.style=styles[i]
      p.a=artists[ids[i]]
      if(c.style){
        c.mesh.material.uniforms.colour.value.set(palette[group.name]||palette.Other).convertLinearToSRGB()
        const scale=Math.min(1,Math.sqrt(c.style.weight/styles[0].weight))
        position(c,...slots[i],focal*.09*Math.cos(i*6.9),Math.min(w*(compact?.117:.073),area*.16)*(.42+.58*scale))
        c.light=.52+.4*scale
        c.mesh.geometry.setDrawRange(0,Math.floor(2400+4600*scale))
      }
      if(p.a){
        const [x,y]=(compact?systemTall:systemWide)[i]
        const z=i===0?.08:.22*Math.cos(i*8+style.list[0])-.09
        const r=Math.min(w*(compact?.14:.067),area*(compact?.135:.211))
        // Keep the entire disk between the navigation and its own caption.
        const low=(Math.min(top,compact?97:78)-top+r)/area
        const high=1+(compact?10:Math.min(96,h*.121)-46)/area-r/area
        position(p,x,Math.max(low,Math.min(high,y)),focal*z,r*planetScale(p.a.reach))
        p.mesh.material.uniforms.seed.value=p.a.id%81
      }
    }
    star=style&&clusters.find(c=>c.style===style)
    pivot=chosen&&planets.find(p=>p.a===chosen)

  }
  const adjacent=(e,i)=>e.a===i||e.b===i
  function shared(count,exampleIds){
    const sample=exampleIds.slice(0,2).map(id=>artists[id].name)
    return num(count)+' shared '+(count===1?'artist':'artists')+' · '+sample.join(', ')
  }
  function link(a,b,from,to,reason,weight,i){
    return {a,b,from,to,reason,weight,map:true,trim:i===2,go:reverse=>{
      const source=reverse?b:a,target=reverse?a:b
      const step={from:stopAt(i,source),to:stopAt(i,target),reason}
      select(i,target)
      pending=step
    }}
  }
  function thread(parent,edge){
    const wrap=document.createElementNS(svg.namespaceURI,'g')
    wrap.innerHTML='<path class="wire"/><path class="sensor"/>'
    const [wire,sensor]=wrap.children
    wire.style.strokeWidth=(.65+1.24*edge.weight)+'px'
    arcs.bind(sensor,()=>edge)
    parent.append(wrap)
    return Object.assign(edge,{wrap,wire,sensor,pulse:arcs.pulse(wire)})
  }
  function makeCurves(){
    outer.replaceChildren()
    const primary=new Set(data.edges.slice(0,10))
    for(const g of data.groups){
      for(const e of data.edges.filter(e=>adjacent(e,g.id)).slice(0,2))primary.add(e)
    }
    edges=data.edges.map(e=>{
      const weight=Math.sqrt(e.ids.length/data.edges[0].ids.length)
      const route=link(galaxies[e.a],galaxies[e.b],genres[e.a],genres[e.b],shared(e.ids.length,e.ids),weight,0)
      return thread(outer,{...route,e,defaultOn:primary.has(e)})
    })
  }
  function plot(edge,d,alpha,flow=false){
    edge.wrap.style.display=d?'':'none'
    if(!d)return
    edge.wire.setAttribute('d',d);edge.sensor.setAttribute('d',d)
    edge.pulse.setAttribute('d',d)
    edge.pulse.style.opacity=Math.min(.92,alpha*1.6)
    edge.pulse.classList.toggle('reverse',flow&&hot===edge.b.id)
    edge.wire.style.opacity=alpha
    edge.wire.classList.toggle('flow',flow)
  }
  function updateCurves(){
    const crossing=journey&&journey.from!==journey.id
    if(crossing){
      const a=galaxies[journey.from],b=galaxies[journey.id]
      const x=(a.x+b.x)/2+(b.y-a.y)*.21,y=(a.y+b.y)/2-(b.x-a.x)*.21
      const t=journey.progress,k=1-t
      trail.setAttribute('d','M'+a.x+' '+a.y+' Q '+x+' '+y+' '+b.x+' '+b.y)
      bead.setAttribute('cx',k*k*a.x+2*k*t*x+t*t*b.x)
      bead.setAttribute('cy',k*k*a.y+2*k*t*y+t*t*b.y)
      if(!passage.parentNode)svg.append(passage)
    }else passage.remove()
    for(const edge of edges){
      const {e,a,b,weight,defaultOn}=edge
      const on=!crossing&&(hot!==null&&!scan.active?adjacent(e,hot):defaultOn)
      plot(edge,on?curve(a,b,genreBend(e.a,e.b)):'',(hot!==null?.46:.12)+weight*.4,hot!==null)
    }
  }
  function items(i){
    return i===0?galaxies:i===1?clusters.filter(c=>c.style):planets.filter(p=>p.a)
  }
  function connections(){
    if(!level)return edges.filter(e=>e.defaultOn)
    const pairs=level===1?clusterPairs(items(1)):planetPairs(items(2),year,linksFor)
    return pairs.map(({a,b,weight,count,examples,reason})=>{
      const edge=level===1?
        link(a,b,caption(a.style.name),caption(b.style.name),shared(count,examples),weight,1):
        link(a,b,a.a.name,b.a.name,reason,weight,2)
      return thread(inner,edge)
    })
  }
  function scanMap(moving){
    for(const {item,b} of buttons)b.classList.toggle('scanHit',scan.reached(item))
    const links=[]
    if(!journey)for(const edge of network){
      if(!edge.a.mesh.visible||!edge.b.mesh.visible||edge.wrap.style.display==='none')continue
      links.push({...edge,path:edge.wire.getAttribute('d'),go:moving?null:edge.go})
    }
    const sources=items(level).filter(p=>p.mesh.visible).map(point=>({point,
      ids:level===2?[point.a.id]:level===1?point.style.list:data.groups[point.id].list}))
    scan.draw(steps[level],links,level===2?sources.map(s=>s.point):[],moving?null:
      {key:steps[level]+'/'+sector+'/'+style?.name,disks:level===2,sources})
  }
  function populate(i){
    level=i;approaching=false
    arcs.leave();inner.replaceChildren()
    outer.style.display=i?'none':''
    network=connections()
    nodes.replaceChildren();buttons=[]
    hot=null;dirty=true
    const g=i?data.groups[sector]:null
    const branch=i===2?style:g
    $('game').dataset.scale=steps[i]
    const status=$('mapStatus')
    status.disabled=!i
    status.textContent=i===2?'↑  '+g.name+'  /  Subgenre':g?'↑  Universe  /  '+percent(g.share)+' of listening':'All genres  /  '+num(data.unique)+' artists'
    status.title=i?'Zoom out one level':''
    $('mapTitle').textContent=branch?caption(branch.name):'Your genres'
    const stats=branch?num(branch.members.size)+' artists  ·  '+num(branch.plays)+' plays':genres.length+' genres  ·  '+num(data.total)+' plays'
    $('mapStats').textContent=(i===1?g.styles.length+' subgenres  ·  ':'')+stats
    $('directory').innerHTML=ICONS[g?'search':'compass']+(g?'All artists':'Genres')
    $('styles').hidden=i!==1
    $('allStyles').hidden=i!==0
    $('allStyles').innerHTML=ICONS.telescope+'Zoom out'
    $('allStyles').title='See all styles'
    $('bridges').innerHTML=ICONS.orbit+'Connections'
    $('bridges').hidden=false
    $('resetField').hidden=true
    const showMap=g||!hasOrbit
    $('mapBtn').hidden=false
    $('mapBtn').innerHTML=ICONS[showMap?'compass':'orbit']+'<span>'+(showMap?'Map':'Return')+'</span><kbd>U</kbd>'
    $('mapBtn').title=showMap?'Universe map · U':'Return to flight · U'
    $('mapBtn').setAttribute('aria-label',showMap?'Universe map':'Return to flight')
    for(const item of items(i)){
      const b=document.createElement('button')
      b.className=['cloudLabel','worldLabel styleLabel','worldLabel'][i]
      const name=i===2?item.a.name:i?item.style.name:genres[item.id]
      b.dataset[['genre','style','planet'][i]]=name
      b.setAttribute('aria-label',name)
      const title=document.createElement('strong'),sub=document.createElement('small')
      title.textContent=compact&&name==='World / Traditional'?'World':i===1?caption(name):name
      const group=data.groups[item.id]
      sub.textContent=i===2?num(style.members.get(item.a.id))+' plays':i?num(item.style.list.length)+(item.style.list.length===1?' artist':' artists'):percent(group.share)
      b.append(title,sub)
      if(!i)b.style.setProperty('--extent',Math.sqrt(group.share).toFixed(2))
      b.style.setProperty('--reach',Math.max(14,Math.min(item.r*.64,compact?22:47))+'px')
      b.onpointerenter=e=>{if(e.pointerType!=='touch'){hot=item.id;dirty=true}}
      b.onpointerleave=e=>{
        if(!level&&e.relatedTarget?.matches?.('.sensor'))return
        hot=null;dirty=true
      }
      b.onclick=()=>select(i,item)
      nodes.append(b);buttons.push({item,b})
    }
    // Pick the bend at the level's native scale. During approach the projected
    // planets are still close together and their labels are changing visibility.
    const layout=new Map(),obstacles=[]
    for(const button of buttons){
      const {item,b}=button
      button.half=b.offsetWidth*.5+4
      button.height=b.offsetHeight
      if(!i)continue
      const k=focal/(focal-item.point.z)
      const x=item.point.x*k,y=-item.point.y*k
      layout.set(item,{x,y,px:item.r})
      obstacles.push({x,y,r:item.r*(i===2?1:.52)+14})
      obstacles.push({x,y:y+item.r*(i===2?1:.72)+button.height/2,r:Math.min(button.half,34)})
    }
    if(i)network.forEach((edge,j)=>{
      edge.bend=clearBend(layout.get(edge.a),layout.get(edge.b),j%2?-.12:.12,obstacles,edge.trim)
    })
  }
  function currentLevel(){
    return depth<.51||sector===null?0:depth<1.51||!style?1:2
  }
  function rebuild(){
    const i=currentLevel()
    $('game').dataset.scale=steps[i]
    // Keep the frame of reference independent of long titles or changing controls.
    area=Math.max(100,$('mapHud').getBoundingClientRect().top-top-(compact?48:Math.min(96,h*.121)))
    arrange()
    populate(i)
  }
  function select(i,item){
    if(i===0)enter(item.id)
    if(i===1)enterStyle(item.style)
    if(i===2)travel(item.a)
  }
  function cancelJourney(){
    resume=null
    pending=null
    if(!journey)return
    $('notice').hidden=true
    passage.remove()
    journey=null;dirty=true
  }
  function steer(to,leg=null){
    flight=null
    if(!leg)cancelJourney()
    journey=leg
    pending=leg&&!leg.outbound?leg.info.step:null
    preview()
    goal=to
    automatic=true
    map.classList.toggle('moving',depth!==goal)
  }
  function show(id,artist,y,direct=false,manual=false,departure){
    updateData(y)
    if(active){if(id===null)out();else enter(id);return}
    active=true;map.hidden=false
    $('mapHud').querySelector('.commands').append($('scan'))
    sector=style=chosen=null
    shot=departure
    if(!direct){hasOrbit=true;route(artist,id)}
    depth=goal=direct?0:chosen?3:style?2:1
    area=area||h*.54
    arrange()
    populate(currentLevel())
    rebuild()
    if(!direct&&!manual)steer(id===null?0:1)
  }
  const paths=$('listeningPaths')
  let listeningRoutes=[]
  function prepareRoutes(model){
    paths.replaceChildren()
    const max=Math.max(1,...model.paths.map(p=>p[2]))
    listeningRoutes=model.paths.map(([from,to,n,x,z,i,j,day])=>{
      const a=model.items[from],b=model.items[to]
      const {reason}=describe(artists[x],artists[z],example(artists,x,z,i,j,day,n))
      return thread(paths,{a,b,weight:Math.sqrt(n/max),from:label(a.name),to:label(b.name),
        reason,map:true,remote:true,trim:true,go:reverse=>dive(reverse?a:b)})
    }).sort((a,b)=>b.weight-a.weight)
  }
  function drawRoutes(){
    for(const [i,edge] of listeningRoutes.entries()){
      const {a,b,weight}=edge
      a.px=a.galaxyRadius;b.px=b.galaxyRadius
      const d=curve(a,b,i%2?-.12:.12,true)
      if(edge.path===d)continue
      edge.path=d
      plot(edge,i<3?d:'',.08+.22*weight)
    }
  }
  function changeLens(){
    if(wide){
      if(trip.active)trip.leave()
      else outerHud()
    }else{
      lastVisit=null
      rebuild()
    }
  }
  function outerHud(view){
    wide=true
    map.classList.remove('noEdges')
    $('mapBtn').hidden=!hasOrbit&&!view?.trip&&!trip.active
    $('game').dataset.scale='world'
    $('mapStatus').disabled=true
    $('mapStatus').title=''
    $('mapTitle').textContent='Your universe'
    $('directory').innerHTML=ICONS.search+'Find a style'
    $('allStyles').hidden=false
    $('allStyles').innerHTML=ICONS.compass+'My genres'
    $('allStyles').title='Zoom in on your genres'
    $('bridges').hidden=$('styles').hidden=true
    $('mapBtn').innerHTML=ICONS.compass+'<span>Map</span><kbd>U</kbd>'
    $('mapBtn').title='Universe map · U'
    $('mapBtn').setAttribute('aria-label','Universe map')
    field.show(context(),view)
    prepareRoutes(context())
  }
  function world(view,direct=false){
    resume=null
    preview();cancelJourney();arcs.leave();scan.stop()
    if(trip.active&&view?.trip?.styleId===trip.state().styleId){
      trip.restore(view.trip)
      return
    }
    if(trip.active&&!view?.trip){field.reset();trip.leave();return}
    if(trip.active)trip.stop()
    if(!direct&&!view?.trip&&lastVisit&&lastVisit.id===sector&&depth===lastVisit.end&&
       (depth===1||style===lastVisit.branch)&&(!view||view.depth===-1)){
      flight={...lastVisit,t:flight?.t??1,to:0,manual:false,view:view||lastVisit.view}
      goal=depth
      return
    }
    flight=null
    if(direct||view){
      depth=goal=view?.depth??-1
      sector=style=chosen=null
      // Drop the artist camera pivot along with the selection on a direct Back.
      if(level!==0||pivot||star)rebuild()
      outerHud(view)
      if(view?.trip)trip.begin(context().items[view.trip.styleId],year,view.trip)
      return
    }
    if(wide)outerHud()
    steer(-1)
  }
  function dive(s,step,artist=null){
    if(s.count&&s.pos&&genres.includes(s.family)&&!trip.active){
      const id=genres.indexOf(s.family)
      const branches=data.groups[id].styles
      const branch=branches.find(b=>b.name===s.branch&&(!artist||b.members.has(artist.id)))||
        (artist?branches.find(b=>b.members.has(artist.id)):undefined)
      if(artist&&!branch){travel(artist);return}
      if(wide&&depth===-1&&Number.isFinite(s.u)){
        preview();arcs.leave();scan.stop();cancelJourney()
        lastVisit={source:s,branch,id,end:branch?2:1,view:field.state(),manual:step!=null}
        flight={...lastVisit,t:0,to:step??1,launch:!!artist,r:artist&&field.targets.find(t=>t.s===s)?.r}
        wide=false;sector=id;style=branch;chosen=artist
        depth=goal=flight.end;automatic=true
        rebuild()
        return
      }
      enter(id)
      if(branch)enterStyle(branch)
      return
    }
    if(artist){travel(artist);return}
    if(!wide){world();resume=()=>dive(s);return}
    goal=depth
    preview();arcs.leave()
    ringArtist=null
    trip.begin(s,year)
  }
  function cross(r,back,step){
    if(back){
      trip.leave()
      resume=()=>travel(r.host,step)
      return
    }
    const depart=()=>{
      goal=depth
      ringArtist=null
      trip.begin(r.style,year,null,r,()=>history.record(step))
    }
    if(wide)depart()
    else{world();resume=depart}
  }
  function locate(s){
    if(!wide){world();resume=()=>locate(s);return}
    trip.stop()
    field.locate(s)
  }
  function local(){
    resume=null
    if(!wide)return
    trip.stop()
    scan.stop()
    if(depth>=0){wide=false;rebuild()}
  }
  function hide(){
    flight=null
    trip.stop();resume=null
    hasOrbit=true
    $('mapBtn').hidden=false
    wide=false
    preview()
    cancelJourney()
    active=false;map.hidden=true;map.classList.remove('moving')
    $('tools').append($('scan'))
    delete $('game').dataset.scale
    $('mapBtn').innerHTML=ICONS.compass+'<span>Map</span><kbd>U</kbd>'
    $('mapBtn').title='Universe map · U';$('mapBtn').setAttribute('aria-label','Universe map')
    arcs.leave()
  }
  // Snapshot only settled views, including a partial manual zoom. The
  // transient galaxies crossed on the way to an artist are not Back stops.
  function snapshot(){
    if(!active||journey||resume||flight||depth!==goal||arcs.busy)return null
    if(wide){
      if(trip.moving)return null
      const t=trip.state()
      return {key:t?'catalogue/'+t.styleId+(t.t>1.49?'/'+t.index:''):'world',
        label:t?$('mapTitle').textContent:'All styles',field:{...field.state(),depth,trip:t}}
    }
    return {key:JSON.stringify([level,level?sector:null,level===2?style.name:null]),
      label:$('mapTitle').textContent,sector,style:style?.name,chosen,level,depth,shot,turn:[...turn]}
  }
  function restore(view){
    if(view.field){world(view.field);return}
    local()
    cancelJourney()
    shot=view.shot
    turn.splice(0,2,...view.turn)
    const sameBranch=(!view.level||sector===view.sector)&&
      (view.level<2||style?.name===view.style)
    if(!view.level&&wide){steer(view.depth);return}
    if(sameBranch&&view.depth<=depth){
      steer(view.depth)
      return
    }
    wide=false
    sector=view.sector
    style=data.groups[sector]?.styles.find(s=>s.name===view.style)
    chosen=view.chosen
    depth=goal=view.depth
    automatic=true
    rebuild()
  }
  function enter(id){
    local()
    sector=id;style=chosen=null
    arrange()
    steer(1)
  }
  function travelToGenre(id){
    if(wide||depth<=0||sector===null)return enter(id)
    if(sector===id)return steer(1)
    // Leave the current branch before changing its projection and labels.
    // During both legs snapshot() omits the intermediate overview from Back.
    steer(0)
    resume=()=>enter(id)
  }
  function enterStyle(s){
    style=s;chosen=null
    arrange()
    steer(2)
  }
  function route(a,id){
    let g=data.groups[id??origin(a)]
    if(!g.members.has(a.id))g=data.groups.find(node=>node.members.has(a.id))||g
    sector=g.id
    const preferred=level===2&&style?.members.has(a.id)?style.name:a===via?.artist?via.style:null
    style=g.styles.find(s=>s.name===preferred&&s.members.has(a.id))||g.styles.find(s=>s.members.has(a.id))
    chosen=style?a:null
  }
  function travel(a,step=null){
    if(trip.active&&trip.progress>1.49&&trip.focused===a){
      go(a)
      return
    }
    local()
    route(a,level?sector:null)
    if(!chosen){go(a);return}
    arrange()
    if(level)populate(currentLevel())
    steer(3)
    pending=step
  }
  // Only swap the branch at its shared scale. The camera has the same world
  // position on either path there, so no frame cuts across two galaxies.
  function follow(artist,id,info){
    const shared=id!==sector?0:style?.members.has(artist.id)?2:1
    steer(Math.min(depth,shared),{artist,id,info,from:sector,progress:0,outbound:true})
  }
  function descendRoute(){
    const leg=journey
    leg.outbound=false
    route(leg.artist,leg.id)
    arrange()
    populate(currentLevel())
    steer(3,leg)
  }
  function out(){
    if(trip.active){trip.leave();resume=out;return}
    local();steer(0)
  }
  function back(){
    if(trip.active){trip.back();return}
    if(wide){field.reset();steer(-1);return}
    if(depth<=0&&goal<=0){world();return}
    steer(Math.max(0,Math.ceil(depth-.001)-1))
  }
  function pick(x,y){
    return buttons.find(({item})=>Math.hypot(x-item.x,y-item.y)<Math.max(15,item.px*(level===2?1.06:.73)))
  }
  function nearest(i,x,y){
    if(i===level){
      const hovered=buttons.find(({b})=>b.matches(':hover'))||pick(x,y)
      if(hovered)return hovered.item
    }
    return items(i).reduce((a,b)=>{
      const d=o=>Math.hypot(x-o.x,y-o.y)
      return d(b)<d(a)?b:a
    })
  }
  function forward(){
    if(flight){flight.manual=false;flight.to=1;return}
    if(trip.active){trip.select(0);return}
    if(depth<0){out();return}
    select(level,nearest(level,w*.5,h*.43))
  }
  function wheel(delta,x,y,inspect=false){
    if(!delta)return
    if(!flight&&delta>0&&lastVisit?.manual&&depth===goal&&depth===lastVisit.end&&lastVisit.id===sector&&
       (depth===1||lastVisit.branch===style))flight={...lastVisit,t:1,to:1}
    if(flight){
      if(!flight.manual||Math.sign(flight.to-flight.t)===Math.sign(delta))flight.to=flight.t
      flight.to=clamp(flight.to-delta/unit)
      flight.manual=true
      flight.launch=false
      return
    }
    resume=null
    cancelJourney()
    if(trip.active){trip.wheel(delta,x,y);return}
    if(wide){
      if(inspect||delta>0&&field.state().zoom>1){field.wheel(delta,x,y);return}
      if(delta<0&&depth===goal){
        const point=field.target(x,y)
        if(point?.count&&point.pos&&depth===-1&&genres.includes(point.family)){
          dive(point,clamp(-delta/unit));return
        }
        if(point&&(!point.count||!point.pos)){dive(point);trip.wheel(delta,x,y);return}
      }
    }
    if(automatic||Math.sign(goal-depth)===Math.sign(delta))goal=depth
    automatic=false
    aim={x,y}
    const next=Math.max(-1,Math.min(3,goal-delta/unit))
    if(next>0&&next>goal&&(goal<=0||sector===null)){
      sector=nearest(0,x,y).id;style=chosen=null;arrange()
    }
    goal=next
    preview()
  }
  function steerKeys(drive,dt,pointer){
    const aim=pointer||{x:w*.5,y:h*.43}
    // Integrate with the same zoom path as the wheel, including the outer arms.
    const delta=drive.factor*dt
    if(drive.z)wheel(drive.z*unit*.86*delta,aim.x,aim.y)
    const x=Math.sign(drive.x+drive.lookX),y=drive.y
    if(x||y){
      const rate=Math.min(w,h)*.42*delta/Math.hypot(x,y)
      rotate((wide?-1:1)*x*rate,y*rate)
    }
  }
  function rotate(dx,dy){
    if(trip.active){trip.pan(dx,dy);return}
    if(wide){field.pan(dx,dy);return}
    const limit=compact?.13:.25
    turn[0]=Math.max(-limit,Math.min(limit,turn[0]+dx/w*1.3))
    turn[1]=Math.max(-limit,Math.min(limit,turn[1]+dy/h*1.3))
  }
  function advance(dt,still){
    const distance=goal-depth
    if(!distance)return
    const speed=journey?2.45:resume?3.1:automatic?1.48:3.3
    const step=Math.min(speed*dt,Math.abs(distance)*(1-Math.exp(-dt*13)))
    const next=still||Math.abs(distance)<.003?goal:depth+Math.sign(distance)*step
    // Pick each child only when the camera crosses its parent, even on a long fling.
    if(!automatic&&distance>0){
      if(next>1&&depth<=1){
        style=nearest(1,aim.x,aim.y).style;chosen=null
        arrange()
      }
      if(next>2&&depth<=2){
        chosen=nearest(2,aim.x,aim.y).a
        arrange()
      }
    }
    // Pick a pose only when entering a new scale. Manual zoom and a
    // continuous click flight then share the same final camera position.
    if(depth<=2&&next>2&&chosen)shot=shotFor(chosen)
    if(!still){
      if(depth<=0&&next>0&&sector!==null)galaxies[sector].visit=(Math.random()-.5)*.84
      if(depth<=1&&next>1&&star)star.visit=(Math.random()-.5)*.84
    }
    depth=next
    dirty=true
  }
  // Nested local coordinates keep every child anchored to the same parent throughout the flight.
  // Interpolate the distance geometrically so a wheel tick changes apparent size by a fixed ratio.
  function frame(time,dt,still,pointer){
    // At overview distances the orbit's millimetre near plane loses enough
    // depth precision for the back of a ring to bleed through a planet.
    const near=depth<0&&!trip.active?1:depth<=2?.05:.002
    const far=Math.max(5000,5*focal)
    if(camera.near!==near||camera.far!==far){
      camera.near=near;camera.far=far;camera.updateProjectionMatrix()
    }
    const angle=new T.Euler(angles[1],angles[0],0,'YXZ')
    const center=h/2-top-area*.5
    const keys=[V(0,0,focal)],ratios=[]
    let origin=V(),scale=1
    function place(list){
      for(const o of list){
        o.mesh.position.copy(o.point).applyEuler(angle).multiplyScalar(scale).add(origin)
        o.radius=o.localRadius*scale
      }
    }
    function approach(position,offset){
      const start=keys.at(-1).z-position.z
      keys.push(position.clone().add(offset))
      ratios.push(offset.z/start)
    }
    function descend(o,list){
      const spread=Math.max(4,Math.min(11,Math.min(w,area*1.9)*.69/o.r))
      scale=(keys.at(-1).z-o.mesh.position.z)/focal/spread
      origin=o.mesh.position.clone()
      origin.y-=center*scale
      approach(o.mesh.position,V(0,-center*scale,focal*scale))
      place(list)
    }
    place(galaxies)
    const g=galaxies[sector]
    if(g)descend(g,items(1))
    if(star)descend(star,items(2))
    if(pivot){
      const offset=viewpoint(chosen,w/h,shot).sub(chosen.p).multiplyScalar(pivot.radius/yearRadius(chosen,year))
      approach(pivot.mesh.position,offset)
    }
    const index=Math.max(0,Math.min(keys.length-1,Math.floor(depth)))
    camera.position.copy(keys[index])
    if(depth>=0&&index<ratios.length){
      const r=ratios[index],f=depth-index
      camera.position.lerp(keys[index+1],Math.abs(1-r)<.001?f:(1-r**f)/(1-r))
    }
    if(depth<0)field.prepare(context())
    const arrival=flight?ease(flight.t):1
    if(flight)field.approach(camera,focal,(flight.branch?planets[0]:g).mesh.position,flight,arrival,time,dt,still)
    else field.project(camera,depth,focal,center,trip,dt,still,time,pointer)
    arcs.track(camera)
    camera.updateMatrixWorld()
    background.position.copy(camera.position)
    background.material.uniforms.now.value=time
    background.rotation.y=angles[0]*.15*(1-fade(2,3,depth))
    const projected=V()
    function project(o){
      const diff=camera.position.z-o.mesh.position.z
      o.z=diff
      projected.copy(o.mesh.position).project(camera)
      o.x=(projected.x+1)*w/2;o.y=(1-projected.y)*h/2
      o.px=diff>0?o.radius*focal/diff:0
    }
    function light(o,alpha){
      project(o)
      const mesh=o.mesh,u=mesh.material.uniforms
      mesh.visible=alpha>.002&&o.px>0
      if(!mesh.visible)return
      mesh.scale.setScalar(o.radius)
      if(scan.active&&(level===0&&o===galaxies[o.id]||level===1&&o===clusters[o.id]))alpha*=1+scan.glow(o)*1.5
      u.alpha.value=alpha
      u.radius.value=Math.min(700,o.px)*2
      u.zoom.value=Math.max(.4,o.px/o.r)
      mesh.rotation.y=angles[0]
      const bank=o===g?fade(0,1,depth):o===star?fade(1,2,depth):0
      mesh.rotation.z=mesh.userData.angle+Math.sin(time*.15+o.id)*.038+bank*(o.visit||0)
      if(mesh.children.length)mesh.children[0].material.opacity=alpha*.36
    }
    for(const o of galaxies){
      const normal=(1-fade(0,.66,trip.progress))*(1-fade(.35,.95,-depth))*o.light*(level===0&&hot!==null&&hot!==o.id?.46:1.04)
      const close=fade(.38,1.08,depth)
      light(o,arrival*(o===g?(normal*(1-close)+.29*close)*(1-fade(1,1.76,depth)):normal*(1-fade(.07,.67,depth))))
    }
    for(const c of clusters){
      if(!g||!c.style){c.mesh.visible=false;continue}
      const enter=fade(.18,.86,depth)
      const exit=c===star?1-.69*fade(1.37,2,depth)-.31*fade(2,2.77,depth):1-fade(1.05,1.72,depth)
      light(c,arrival*enter*exit*c.light*(level===1&&hot===c.id?1.32:1))
    }
    for(const p of planets){
      const m=p.mesh
      if(!star||!p.a){m.visible=false;continue}
      project(p)
      const grow=fade(1.18,1.83,depth)*(p===pivot?1:1-fade(2.44,2.94,depth))*fade(.14,.68,arrival)
      m.visible=grow>.001&&p.px>0
      p.px=m.visible?p.px*grow:0
      if(!m.visible)continue
      const local=1-fade(2,2.85,depth)
      const emphasis=p.id===0?local:p===pivot?1-local:hot===p.id?.65:0
      illuminate(m,p.a,genres[sector],emphasis)
      m.material.uniforms.flatten.value=local
      if(p.id&&p.a.family!==genres[sector]&&p.a.family!=='Unknown'){
        m.material.uniforms.planetTint.value=planetLight(p.a,genres[sector]).clone().lerp(planetLight(p.a),local*.68)
      }
      scan.fill(m,dpr.value,level===2)
      m.scale.setScalar(p.radius*grow)
      m.material.uniforms.drift.value=time*.026
    }
    const primary=planets[0]
    const disk=fade(1.38,1.98,depth)*(1-fade(2,2.42,depth))*fade(.14,.68,arrival)
    system.ring.visible=primary.mesh.visible&&disk>.001
    if(system.ring.visible){
      const m=primary.mesh
      if(host!==primary.a||system.genre!==sector){
        host=primary.a
        system.genre=sector
        system.setup({...host,tracks:[],p:m.position},genres[sector],{bank:host.id%2?.28:-.24,incline:.34,face:0})
      }
      system.react(m,hot===0||pointer&&Math.hypot(pointer.x-primary.x,pointer.y-primary.y)<primary.px,dt,still)
      system.ring.position.copy(m.position)
      system.update(time,{r:primary.radius*disk})
    }
    const belt=fade(2.19,2.65,depth)
    orbit.ring.visible=!!pivot&&belt>.001
    if(orbit.ring.visible){
      if(chosen!==ringArtist||sector!==ringGenre||shot!==ringShot){
        orbit.setup(chosen,genres[sector],shot)
        ringArtist=chosen;ringGenre=sector;ringShot=shot
      }
      orbit.react(pivot.mesh,pointer&&Math.hypot(pointer.x-pivot.x,pointer.y-pivot.y)<pivot.px,dt,still)
      orbit.ring.position.copy(pivot.mesh.position)
      orbit.update(time,{r:pivot.radius*belt},pivot.radius/yearRadius(chosen,year))
    }
  }
  function labels(){
    const at=depth-level
    const opacity=at<0?.42+.58*fade(-.51,-.18,at):level===2?1-fade(.37,.84,at):1-.62*fade(.16,.51,at)
    if(approaching!==!!(level===2&&chosen&&at>.54)){
      approaching=!approaching
      $('mapTitle').textContent=approaching?chosen.name:caption(style.name)
      $('mapStats').textContent=approaching?num(style.members.get(chosen.id))+' plays in '+caption(style.name):num(style.members.size)+' artists  ·  '+num(style.plays)+' plays'
      $('mapStatus').textContent=approaching?'↑  '+caption(style.name)+'  /  Artist':'↑  '+genres[sector]+'  /  Subgenre'
    }
    nodes.style.opacity=opacity*(1-fade(.13,.45,-depth))
    const links=level?opacity:1-fade(.05,.51,depth)
    svg.style.opacity=links*(1-fade(.06,.43,-depth))
    map.classList.toggle('noEdges',links<.3)
    const end=$('mapHud').getBoundingClientRect().top-6
    const used=[]
    for(const {b,item,half,height} of buttons){
      const off=item.px*[.27,.72,1][level]
      const x=Math.max(half,Math.min(w-half,item.x))
      const y=Math.max(top-25,Math.min(item.y+off,end-height))
      const outside=item.px<=0||item.x<0||item.x>w||item.y<top-50||item.y>end
      const overlap=used.some(box=>Math.abs(box.x-x)<box.half+half-8&&Math.abs(box.y-y)<height-2)
      b.hidden=outside||overlap||opacity<.04
      if(b.hidden)continue
      used.push({x,y,half,height})
      b.style.transform='translate3d('+Math.round(x)+'px,'+Math.round(y)+'px,0) translateX(-50%)'
      const dim=journey?item.id!==journey.from&&item.id!==journey.id:
        hot!==null&&item.id!==hot&&!data.edges.some(e=>adjacent(e,hot)&&adjacent(e,item.id))
      b.classList.toggle('dim',!level&&dim)
      b.classList.toggle('endpoint',arcs.touches(item))
    }
    if(!level)updateCurves()
    else network.forEach(edge=>{
      const {a,b,weight,trim}=edge
      const d=a.mesh.visible&&b.mesh.visible?curve(a,b,edge.bend,trim):''
      const highlight=level===2&&hot!==null
      plot(edge,d,highlight?(a.id===hot||b.id===hot?.58:.04):.09+weight*.18)
    })
    // CSS path() on a group moves with its bounding box. Projected disks
    // share the viewport origin with the SVG paths, including while zooming.
    if(level===2){
      routeSky.setAttribute('d',diskMask(items(2)))
      inner.setAttribute('clip-path','url(#routeDisks)')
    }else inner.removeAttribute('clip-path')
    dirty=false
    return used
  }
  // Reuse the actual node projections and bends at this scale. A crossing
  // outside the branch continues to the edge of the view as we dive inside.
  let trailVersion=-1
  function drawTrail(moving,obstacles){
    trailVersion=history.version
    if(!history.steps.length)return
    const local=items(level)
    const resolve=stop=>{
      if(stop.catalogue)return null
      if(!level||stop.genre!==sector)return galaxies[stop.genre]
      const branch=stopStyle(stop)
      const cluster=branch&&clusters.find(c=>c.style===branch)
      if(level===2&&branch===style){
        const body=planets.find(p=>p.a&&p.a.id===stop.artist)
        if(body)return body
      }
      return cluster||galaxies[sector]
    }
    const name=p=>level===2?p.a.name:level===1?caption(p.style.name):genres[p.id]
    const routes=segments(history.steps,resolve)
    history.draw(steps[level],routes,({a,b,step})=>{
      const first=local.includes(a),last=local.includes(b)
      const parent=level===1?galaxies[sector]:star
      // An arrival at a galaxy or a subgenre ends at the parent core, even
      // when the camera is now inside it and no child has been chosen yet.
      const source=first||a===parent,dest=last||b===parent
      if(!source&&!dest)return
      if(source!==dest){
        const near=source?a:b,far=source?b:a
        if(near.z<=0||near.x<0||near.x>w||near.y<0||near.y>h)return
        const remote=boundary(near,far.x-near.x,far.y-near.y)
        const point=near===parent?{x:near.x,y:near.y,r:Math.min(w,h)*.145}:near
        return {a:source?point:remote,b:source?remote:point,bend:.09,trim:level===2||near===parent}
      }
      if(!first||!last)return
      if(a.z<=0||b.z<=0||a===b&&level===2)return
      if(a===b)return {a,b}
      const original=network.find(e=>e.a===a&&e.b===b||e.a===b&&e.b===a)
      const bend=!level?genreBend(a.id,b.id):original?original.bend*(original.a===a?1:-1):.12
      const reason=original?.reason||'On your trail · '+step.reason
      const edge=!moving&&!scan.active&&!original?link(a,b,name(a),name(b),reason,1,level):null
      return {a,b,bend,trim:level===2,edge}
    },obstacles)
  }
  const travelSpeed=V()
  function draw(time,dt,still,mouse,drag,factor){
    if(flight){
      const gap=flight.to-flight.t
      const step=flight.manual?Math.abs(gap)*(1-Math.exp(-dt*13)):dt/1.16
      flight.t=still||Math.abs(gap)<.001?flight.to:flight.t+Math.sign(gap)*Math.min(step,Math.abs(gap))
      dirty=true
      map.style.setProperty('--arrival',fade(.6,.95,flight.t))
      if(flight.t===0&&flight.to===0){
        const view=flight.view
        flight=null
        world({...view,depth:-1},true)
      }else if(flight.t===1){
        if(flight.launch)steer(3)
        else flight=null
      }
    }
    map.classList.toggle('diving',!!flight)
    advance(dt,still)
    trip.tick(dt,still)
    if(journey?.outbound&&depth===goal){
      journey.progress=still||journey.from===journey.id?1:Math.min(1,journey.progress+dt/.48)
      dirty=true
      if(journey.progress>=1){
        descendRoute()
        if(still)advance(dt,true)
      }
    }
    if(pending&&depth===goal){
      if(depth===3&&chosen)pending.to={genre:sector,style:style.name,artist:chosen.id}
      history.record(pending)
      pending=null
    }
    if(depth===3&&goal===3&&chosen){
      via={artist:chosen,sector,style:style.name}
      go(chosen,journey?.info,shot);return
    }
    for(let i=0;i<2;i++){
      if(Math.abs(turn[i]-angles[i])>.0001)dirty=true
      angles[i]+=(turn[i]-angles[i])*(still?1:1-Math.exp(-dt*9))
    }
    const next=currentLevel()
    if(next!==level)populate(next)
    if(depth<=-.45&&!wide){
      arcs.leave();scan.stop();preview()
      hot=null
      outerHud()
    }else if(depth>-.45&&wide){
      wide=false
      scan.stop()
      rebuild()
    }
    if(resume&&depth===goal&&!trip.active){
      const fn=resume;resume=null;fn()
    }
    const moving=!!flight||depth!==goal||!!journey||arcs.busy||trip.moving
    map.classList.toggle('moving',moving)
    map.dataset.depth=(flight?flight.t*(1+flight.end)-1:depth).toFixed(4)
    travelSpeed.copy(camera.position)
    frame(time,dt,still,drag||moving?null:mouse)
    travelSpeed.subVectors(camera.position,travelSpeed).divideScalar(dt)
    streaks.update(travelSpeed,factor,dt,still)
    if(depth<0)field.draw(time,mouse,drag,wide&&!trip.active,camera,listeningRoutes)
    const home=wide&&!trip.active&&!moving&&!scan.active&&depth===-1&&field.ready&&context().personal
    launch.draw(home?context():null,mouse,drag,dt,still)
    if(wide&&!trip.active){
      if(listeningRoutes.length)drawRoutes()
      if(scan.active)scan.draw('world',listeningRoutes,context().personal?context().ranked.slice(0,4):[],moving||drag||field.moving?null:
        {key:'world',world:true,sources:galaxies.map(point=>({point,ids:data.groups[point.id].list}))})
      if(history.steps.length){
        const model=context()
        const stops=segments(history.steps,s=>s.catalogue?model.items[s.point]:galaxies[s.genre])
        history.draw('world',stops,({a,b})=>({a,b,bend:.13}))
      }
    }
    if(wide){
      trip.draw(camera,{w,h,focal,time,mouse:drag?null:mouse,dt,still})
      map.classList.toggle('scanning',scan.active)
      renderer.render(scene,camera)
      return
    }
    if(dirty||arcs.busy||trailVersion!==history.version||map.classList.contains('scanning')!==scan.active||
       map.classList.contains('tracing')!==moving){
      const obstacles=labels()
      drawTrail(moving,obstacles)
      map.classList.toggle('tracing',moving)
    }
    map.classList.toggle('scanning',scan.active)
    if(scan.active)scanMap(moving||!!drag||turn.some((v,i)=>Math.abs(v-angles[i])>.001))
    const hit=mouse&&!moving&&!drag&&pick(mouse.x,mouse.y)
    $('sky').style.cursor=hit?'pointer':'grab'
    const p=level===2&&!moving&&!drag&&(hit?.item||planets[hot])
    if(moving||drag||level!==2||scan.active)preview()
    else preview(p?.a,p&&{x:p.x,y:p.y,r:p.px,z:p.z},
      ()=>planets.filter(q=>q.a&&q.mesh.visible).map(q=>({artist:q.a,x:q.x,y:q.y,r:q.px,z:q.z})),genres[sector],year)
    renderer.render(scene,camera)
  }
  svg.addEventListener('pointerout',e=>{
    if(hot!==null&&!e.relatedTarget?.matches?.('.sensor')){
      hot=null;dirty=true
    }
  })
  $('mapStatus').onclick=back
  $('allStyles').onclick=()=>trip.active?trip.back():wide?out():world()
  $('resetField').onclick=()=>field.reset()
  $('directory').onclick=()=>trip.active?trip.list():wide?directory():level===0?openGenres(data):openArtists(level===2?style:data.groups[sector])
  $('styles').onclick=()=>openStyles(data.groups[sector])
  $('bridges').onclick=()=>trip.active?trip.info():openPairs(data,level?sector:null,level===2?network:null)
  return {show,hide,world,dive,cross,locate,launch,selectAct:trip.select,snapshot,restore,enter,enterStyle,draw,resize,address,updateData,out,back,forward,origin,rotate,wheel,steerKeys,travel,travelToGenre,follow,
    changeLens,
    pause(){
      if(flight){flight.manual=false;flight.to=flight.t<.5?0:1}
      cancelJourney();goal=depth;automatic=false;dirty=true
      if(trip.active)trip.pause()
      turn.splice(0,2,...angles)
    },
    tap(x,y){if(flight){forward();return}if(trip.active){trip.tap(x,y);return}if(wide){field.tap(x,y);return}if(!journey&&depth===goal)pick(x,y)?.b.click()},
    get scanSource(){return trip.scanSource},
    get hasOrbit(){return hasOrbit},
    get exploring(){return trip.active},get wide(){return wide},get active(){return active},get group(){return !wide&&(level||depth>0)?sector:null},get data(){return data}}
}
