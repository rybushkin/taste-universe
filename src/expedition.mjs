import * as T from 'three'
import {arrivalShot,planetScale} from './world.mjs'
import {roster,artistKey,approach} from './outer.mjs'
import {label,proximity} from './context.mjs'
import {illuminate} from './sky.mjs'
import palette from './orbit-colors.json'

const $=id=>document.getElementById(id)
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const clamp=x=>Math.max(0,Math.min(1,x))
const fade=(lo,hi,x)=>{const a=clamp((x-lo)/(hi-lo));return a*a*(3-2*a)}
const count=n=>n.toLocaleString('en-US')+(n===1?' play':' plays')
export const coreScale=.292

// Normalized locations in the target plane. Small satellites remain
// pickable even when their full label would cover a larger planet.
const landscape=[
  [-.035,-.14,.216],[-.56,-.02,.16],[.52,-.04,.18],[.28,.52,.13],
  [-.32,-.72,.126],[-.38,.6,.148],[.28,-.73,.112],[-.86,-.57,.097],
  [.86,.33,.138],[.73,-.69,.097],[-.83,.48,.12],[.61,.64,.071],
  [-.09,.77,.069],[.23,-.27,.079],[-.65,-.67,.064]]
const portrait=[
  [-.115,-.105,.195],[.52,-.68,.153],[-.54,.48,.137],[.51,.49,.159],
  [-.54,-.74,.116],[.67,-.215,.102],[-.78,-.26,.072],[.1,-.87,.064],
  [-.39,-.33,.063],[.08,.32,.068],[-.03,.82,.078],[.85,.19,.052],
  [.26,-.37,.059],[-.79,.09,.056],[.79,.8,.046]]

// A catalogue branch is anchored to its actual star in the overview plane.
// It has its own planet pool so it cannot change archive IDs or trail endpoints.
export function makeExpedition({scene,artistBody,orbit,nebula,dpr,artists,scan,openList,openPoint,visit,overview}){
  const pool=[],names=new Map(artists.filter(a=>a.plays).map(a=>[artistKey(a.name),a]))
  const root=$('cataloguePlanets')
  const halo=nebula
  halo.visible=false
  scene.add(halo)
  let trip=null,lastRing=null,auto=false
  function state(){
    if(!trip)return null
    const {style,t,index,via}=trip
    return {styleId:style.id,t,index,via,shot:trip.shot,bank:trip.bank,dx:trip.dx,dy:trip.dy}
  }
  function stop(){
    if(!trip)return
    for(const mesh of pool)mesh.visible=false
    halo.visible=false
    if(lastRing)orbit.ring.visible=false
    lastRing=null;trip=null
    delete $('atlas').dataset.destination
    delete $('atlas').dataset.flight
    root.replaceChildren()
    overview()
  }
  function setGoal(to,automatic=true){
    if(!trip)return
    if(trip.goal!==to)scan.stop()
    trip.goal=Math.max(0,Math.min(2,to))
    if(trip.goal!==2)trip.arrive=null
    auto=automatic
    $('atlas').classList.toggle('moving',trip.goal!==trip.t)
  }
  function begin(style,year,saved,via=saved?.via,arrive){
    if(trip)stop()
    scan.stop()
    const acts=roster(style,names,year)
    const t=saved?.t??0
    trip={style,acts,t,dx:saved?.dx||0,dy:saved?.dy||0,goal:saved?t:via?2:1,index:saved?.index??via?.index??0,level:-1,via,arrive}
    trip.shot=saved?.shot
    trip.bank=saved?.bank??(reduced.matches?0:(Math.random()-.5)*.84)
    if(via)acts[via.index].via=via
    auto=true
    $('atlas').classList.toggle('moving',trip.goal!==trip.t)
    const colour=palette[style.family]||palette.Other
    halo.material.uniforms.colour.value.set(colour).convertLinearToSRGB()
    halo.rotation.z=(style.id%11-5)*.11+trip.bank
    for(const [i,a] of acts.entries()){
      if(!pool[i]){
        const mesh=artistBody()
        mesh.visible=false
        scene.add(mesh);pool.push(mesh)
      }
      a.mesh=pool[i]
      a.mesh.material.uniforms.seed.value=(style.id*17+i*31)%81
      const b=document.createElement('button')
      const name=document.createElement('strong'),track=document.createElement('small')
      name.textContent=a.name;track.textContent=a.via?.caption||a.titles[0]
      b.dataset.act=i
      b.title=a.name+' · '+(a.via?.reason||a.titles.join(' / '))
      b.setAttribute('aria-label',b.title)
      b.append(name,track)
      b.onclick=()=>select(i)
      a.b=b
      root.append(b)
    }
    hud()
  }
  function hud(){
    const {style,acts,index,t}=trip
    const level=t>1.49?2:1
    if(level===trip.level)return
    trip.level=level
    const act=acts[index],near=level===2
    $('atlas').dataset.destination=near?'act':'catalogue'
    $('allStyles').title=near?'Back to artists':'Back to all styles'
    $('mapStatus').disabled=false
    $('mapStatus').title=near?'Back to '+label(style.name):'Back to all styles'
    $('mapStatus').textContent=near?'↑  '+label(style.name)+'  /  '+(act.heard?count(act.heard):'Outside your history'):'↑  All styles  /  '+proximity(style)
    $('mapTitle').textContent=near?act.name:label(style.name)
    $('mapStats').textContent=near?act.titles[0]:acts.length+(acts.length===1?' artist':' artists')+'  ·  '+(style.near?'Closest match · '+label(style.near.name):style.count?count(style.count)+' tagged': 'No distance data')
    if(near&&act.via){
      const via=act.via
      $('mapStats').textContent=via.host.name+' · '+(via.role==='remix'?'Remix':via.role==='feature'?'Feature':'Shared track')+' · '+via.caption
    }
    $('directory').innerHTML=ICONS['disc-3']+(near?'Recordings':'Artists')
    $('allStyles').innerHTML=ICONS['arrow-left']+(near?'Artists':'All styles')
    $('bridges').hidden=false
    $('bridges').innerHTML=ICONS[near&&act.heard?'orbit':'telescope']+(near&&act.heard?'My orbit':'Style info')
    $('resetField').hidden=true
  }
  function select(index){
    if(!trip?.acts[index])return
    if(trip.t>1.48&&index===trip.index){list();return}
    if(trip.t>1&&index!==trip.index){trip.t=1;trip.shot=null}
    if(index!==trip.index)trip.arrive=null
    trip.index=index
    setGoal(2)
  }
  function list(){
    openList(trip.style,trip.acts,trip.level===2?trip.index:null)
  }
  function info(){
    const act=trip.acts[trip.index]
    if(trip.level===2&&act.heard)visit(act.member)
    else openPoint(trip.style)
  }
  function back(){
    setGoal(trip.t>1.01?1:0)
  }
  function nearest(x,y,r=Infinity){
    let best=-1
    for(const [i,a] of trip.acts.entries()){
      const d=Math.hypot(a.x-x,a.y-y)
      if(d<r){best=i;r=d}
    }
    return best
  }
  function tap(x,y){
    if(trip.t>1.48){list();return}
    const i=nearest(x,y)
    if(i>=0&&Math.hypot(trip.acts[i].x-x,trip.acts[i].y-y)<Math.max(22,trip.acts[i].px+7))select(i)
  }
  function wheel(delta,x,y){
    const {t,goal}=trip
    const from=auto||Math.sign(goal-t)===Math.sign(delta)?t:goal
    if(from<=1&&delta<0&&from-delta/480>1)trip.index=Math.max(0,nearest(x,y))
    setGoal(from-delta/480,false)
  }
  function tick(dt,still){
    if(!trip)return
    const d=trip.goal-trip.t
    if(still||Math.abs(d)<.002)trip.t=trip.goal
    else trip.t+=Math.sign(d)*Math.min((auto?1.46:3.4)*dt,Math.abs(d)*(1-Math.exp(-dt*14)))
    if(!still&&trip.t>1&&trip.goal>1&&!trip.shot){
      trip.shot=arrivalShot(lastRing?.pose)
    }
    if(trip.t<=1&&trip.goal<=1)trip.shot=null
    if(!trip.t&&!trip.goal){stop();return}
    if(trip.t===2&&trip.arrive){trip.arrive();trip.arrive=null}
    $('atlas').dataset.flight=trip.t.toFixed(4)
    hud()
  }
  function project(base,{w,h,rx,ry,cx,cy,center,focal}){
    if(!trip)return base
    const {style:s,t,acts,index}=trip
    const mobile=w<=760&&h>w
    const layout=mobile?portrait:landscape
    const k=Math.max(8,base.k*3.6),mult=k*coreScale
    const u=s.u*rx,v=s.v*ry
    const styleView={x:cx-k*u+trip.dx,y:cy-k*v+trip.dy,k}
    halo.position.set(u/coreScale,center-v/coreScale,0)
    halo.scale.setScalar(Math.min(rx*1.25,ry*2.15)/mult)
    for(const [i,a] of acts.entries()){
      const [x,y,size]=acts.length===1?[0,-.08,.356]:acts.length===2?
        (mobile?[[.13,-.54,.254],[-.15,.33,.192]]:[[-.39,-.21,.305],[.41,.12,.246]])[i]:layout[i]
      const offX=x*rx,offY=y*ry
      const z=acts.length===1?0:Math.cos(i*2.34)*Math.min(.083,size*.51)
      // Keep the catalogue's tightest satellite slots within their clearance.
      a.r=Math.min(rx,ry)*size*(.52+.48*planetScale(a.reach))*(1-z)/mult
      a.major=i<(mobile?6:11)
      a.width=acts.length<4?Math.min(w*.62,260):Math.min(212,w*(mobile?.37:.169))
      a.mesh.position.set((u+offX*(1-z)/k)/coreScale,center-(v+offY*(1-z)/k)/coreScale,z*focal/mult)
    }
    if(t<=1)return approach(base,styleView,t)
    const focus=acts[index],p=focus.mesh.position
    const shot=trip.shot
    const zEnd=p.z+focal*focus.r*(shot?.distance??1)/Math.min(w*.242,h*.226)
    const finalK=focal/zEnd/coreScale
    const x=cx-finalK*coreScale*p.x+(shot?(shot.x-.05)*Math.min(w,h):0)
    const y=cy+finalK*coreScale*(p.y-center)+(shot?shot.y*h*.68:0)
    return approach(styleView,{x,y,k:finalK},t-1)
  }
  function draw(camera,{w,h,focal,time,mouse,dt,still}){
    if(!trip)return
    const {style:s,acts,index,t}=trip
    const u=halo.material.uniforms
    u.alpha.value=fade(.06,.68,t)*(.68-.23*fade(.63,1,t))*(1-fade(1,1.8,t))
    u.radius.value=Math.min(w,h)*.7
    u.zoom.value=1
    halo.visible=u.alpha.value>.001
    halo.rotation.y=.18+Math.sin(time*.06)*.06
    const labelAlpha=fade(.55,.9,t)*(1-fade(1.05,1.38,t))
    root.style.opacity=labelAlpha
    root.hidden=labelAlpha<.02
    let hover=-1
    const capY=$('mapHud').getBoundingClientRect().top-39
    for(const [i,a] of acts.entries()){
      const mesh=a.mesh
      const selected=i===index
      const grow=fade(.22,.88,t)*(selected?1:1-fade(1,1.55,t))
      const scale=focal/(camera.position.z-mesh.position.z)
      mesh.visible=grow>.002&&scale>0
      mesh.scale.setScalar(a.r*grow)
      a.px=a.r*grow*scale
      a.x=w*.5+(mesh.position.x-camera.position.x)*scale
      a.y=h*.5-(mesh.position.y-camera.position.y)*scale
      if(!mesh.visible)continue
      illuminate(mesh,{plays:a.heard},a.member?.family||s.family,selected?fade(1,2,t):0)
      scan.fill(mesh,dpr.value,!selected||t<=1.49)
      mesh.material.uniforms.drift.value=time*.026
      if(!root.hidden){
        const width=a.width
        if(mouse&&Math.hypot(a.x-mouse.x,a.y-mouse.y)<=Math.max(14,a.px+5))hover=i
        a.b.style.width=width+'px'
        a.b.style.left=Math.max(width/2,Math.min(w-width/2,a.x))+'px'
        a.b.style.top=Math.min(capY,a.y+a.px+6)+'px'
        a.b.classList.toggle('scanHit',scan.reached(a))
      }
    }
    if(!root.hidden){
      for(const [i,a] of acts.entries()){
        const active=hover===i||a.b.matches(':hover')
        a.b.hidden=!a.major&&!active
        a.b.classList.toggle('highlight',active)
      }
    }
    $('sky').style.cursor=hover>=0?'pointer':'default'
    const a=acts[index]
    const belt=fade(1.14,1.84,t)
    orbit.ring.visible=belt>.005
    if(orbit.ring.visible){
      if(lastRing?.artist!==a||lastRing.pose!==trip.shot){
        orbit.setup({name:a.name,id:s.id+index,p:a.mesh.position,tracks:[]},s.family,trip.shot)
        lastRing={artist:a,pose:trip.shot}
      }
      const over=mouse&&Math.hypot(a.x-mouse.x,a.y-mouse.y)<=a.px
      orbit.react(a.mesh,over,dt,still)
      $('sky').style.cursor=over?'pointer':'default'
      orbit.ring.position.copy(a.mesh.position)
      orbit.update(time,{r:a.r*belt},a.r)
    }
    if(scan.active){
      const near=t>1.49
      const sources=acts.map((point,index)=>({point,index})).filter(o=>o.point.mesh.visible&&(!near||o.index===index))
      scan.draw('catalogue',[],sources.map(o=>o.point),trip.t!==trip.goal?null:
        {key:'catalogue/'+s.id+'/'+(near?index:'all'),style:s,via:trip.via,disks:true,sources})
    }
  }
  return {state,begin,stop,leave:()=>setGoal(0),select,list,info,back,wheel,tap,tick,project,draw,
    pause(){setGoal(trip.t,false)},
    pan(x,y){
      if(trip.t>=1.49)return
      const limit=Math.min(innerWidth,innerHeight)*.32
      trip.dx=Math.max(-limit,Math.min(limit,trip.dx+x))
      trip.dy=Math.max(-limit,Math.min(limit,trip.dy+y))
    },
    restore(view){trip.dx=view.dx||0;trip.dy=view.dy||0;trip.index=view.index;trip.shot=view.shot;trip.level=-1;setGoal(view.t)},
    get scanSource(){return trip?.t>1.49?trip.acts[trip.index]:null},
    get active(){return !!trip},get focused(){return trip?.acts[trip.index]?.member},get progress(){return trip?.t||0},
    get moving(){return !!trip&&trip.t!==trip.goal}}
}
