import {describe} from './evidence.mjs'
import {curve} from './scan.mjs'

// A stop is a catalogue address, never a screen coordinate or a layout slot.
export function readSteps(raw,genres,artists){
  const valid=p=>p&&Number.isInteger(p.genre)&&genres[p.genre]&&
    (p.artist==null||Number.isInteger(p.artist)&&artists[p.artist])&&
    (p.style==null||typeof p.style==='string')
  try{
    const rows=JSON.parse(raw)
    if(Array.isArray(rows))return rows.filter(s=>valid(s?.from)&&valid(s?.to))
  }catch{}
  return []
}
export function visibleWithStops(list,size,pins){
  const sample=list.slice(0,size)
  const keep=new Set()
  for(const pin of pins){
    if(keep.size>=size)break
    if(pin==null||keep.has(pin)||!list.includes(pin))continue
    keep.add(pin)
    if(!sample.includes(pin))sample[sample.findLastIndex(x=>!keep.has(x))]=pin
  }
  return sample
}
export function genreBend(a,b){
  return ((a+b)%2?1:-1)*(a<b?1:-1)*.142
}
// Keep all hops in the log. When the same address pair projects onto one
// stroke, paint it once, in the most recent direction, with its latest number.
export function segments(steps,resolve){
  const keys=new Map(),groups=new Map()
  function index(p){
    if(!keys.has(p))keys.set(p,keys.size)
    return keys.get(p)
  }
  steps.forEach((step,i)=>{
    const a=resolve(step.from),b=resolve(step.to)
    if(a==null||b==null)return
    const u=index(a),v=index(b)
    const key=Math.min(u,v)+'/'+Math.max(u,v)
    const count=(groups.get(key)?.count||0)+1
    groups.delete(key)
    groups.set(key,{a,b,step,count,number:i+1})
  })
  return [...groups.values()]
}
function loop(p){
  const r=Math.min(innerWidth<680?32:52,Math.max(25,p.px*.6))
  return 'M'+(p.x-r)+' '+p.y+'a'+r+' '+r*.58+' 0 1 1 '+r*2+' 0a'+r+' '+r*.58+' 0 1 1 '+(-2*r)+' 0'
}
const move=p=>'translate('+p.x+' '+p.y+')'
const inside=p=>p&&p.z>0&&p.x>=0&&p.x<=innerWidth&&p.y>=0&&p.y<=innerHeight

// Extend an incoming or outgoing track to the edge of the viewport when the
// opposite galaxy or star is behind the camera or outside the current branch.
export function boundary(p,dx,dy){
  if(Math.abs(dx)+Math.abs(dy)<.01){dx=-1;dy=-.3}
  const k=Math.min(dx?(dx>0?innerWidth-p.x:-p.x)/dx:Infinity,dy?(dy>0?innerHeight-p.y:-p.y)/dy:Infinity)
  return {x:p.x+dx*k*1.08,y:p.y+dy*k*1.08,r:0}
}

export function makeTrail(artists,genres,arcs){
  const root=document.getElementById('flightTrail'),button=document.getElementById('trailBtn')
  const key='taste.flight.trail.01'
  let steps=[]
  try{steps=readSteps(sessionStorage.getItem(key),genres,artists)}catch{}
  // A former session may contain routes inferred only from listening order.
  // Keep the map and all routes for which the new graph still has credits.
  steps=steps.flatMap(s=>{
    if(s.from.artist==null||s.to.artist==null)return [s]
    const a=artists[s.from.artist],b=artists[s.to.artist]
    const edge=a.links.find(l=>l.to===b.id)
    if(!edge)return []
    const exact=edge.works.some(w=>describe(a,b,w).reason===s.reason)
    return exact?[s]:[{...s,reason:describe(a,b,edge.works[0]).reason}]
  })
  const slots=[]
  let orbit=[],version=0
  function update(){
    version++
    button.hidden=!steps.length
    button.querySelector('b').textContent=steps.length
    root.dataset.steps=steps.length
    root.replaceChildren();slots.length=0
    orbit=segments(steps,p=>artists[p.artist])
  }
  function save(){
    update()
    try{sessionStorage.setItem(key,JSON.stringify(steps))}catch{}
  }
  function record(step){
    if(!step)return
    steps.push(step)
    save()
  }
  function clear(){
    steps=[];save()
  }
  update()
  function create(){
    const g=document.createElementNS(root.namespaceURI,'g')
    g.innerHTML='<path class="aura"/><path class="track"/><path class="trailHit"/>'+
      '<circle class="arrival" r="3.1"/><path class="bearing" d="M-4 -4 L3 0 L-4 4"/>'+
      '<g class="order"><circle r="10"/><text y=".34em" text-anchor="middle"></text></g>'
    const [aura,path,hit,end,arrow,order]=g.children
    arcs.bind(hit,()=>g.edge)
    root.append(g)
    return {g,aura,path,hit,end,arrow,order}
  }
  function draw(view,groups,project,obstacles=[]){
    if(!steps.length)return
    if(root.dataset.view!==view){
      const anchor=document.getElementById(view==='orbit'?'shade':'nodes')
      anchor.before(root)
      root.dataset.view=view
    }
    let n=0
    for(const segment of groups){
      const shape=project(segment)
      if(!shape)continue
      const {a,b,bend,trim,edge}=shape
      const ring=a===b
      const d=ring?loop(a):curve(a,b,bend,trim)
      if(!d||d.includes('NaN'))continue
      const slot=slots[n]||create()
      if(!slot.g.isConnected)root.append(slot.g)
      slots[n++]=slot
      const {g,aura,path,hit,end,arrow,order}=slot
      g.edge=edge
      hit.style.pointerEvents=edge?'stroke':'none'
      const last=segment.number===steps.length
      if(slot.d===d&&slot.number===segment.number&&slot.last===last&&slot.view===view)continue
      Object.assign(slot,{d,number:segment.number,last,view})
      g.dataset.step=segment.number
      g.dataset.count=segment.count
      g.classList.toggle('latest',last)
      g.classList.toggle('loop',ring)
      for(const line of [aura,path,hit])line.setAttribute('d',d)
      const length=path.getTotalLength(),at=t=>path.getPointAtLength(t*length)
      const free=p=>obstacles.every(r=>Math.abs(p.x-r.x)>r.half+10||p.y<r.y-12||p.y>r.y+r.height+12)
      const choices=ring?[.25,.18,.32,.08,.42]:[.48,.57,.4,.64,.32,.72,.24]
      const f=choices.find(t=>free(at(t)))??choices[0]
      const mark=at(f)
      const arrowAt=ring?.44:f>.58?.33:.79
      const p=at(arrowAt),q=at(arrowAt+.01)
      end.setAttribute('transform',move(at(1)))
      arrow.setAttribute('transform',move(p)+' rotate('+Math.atan2(q.y-p.y,q.x-p.x)*180/Math.PI+')')
      arrow.style.display=length>72&&free(p)?'':'none'
      order.setAttribute('transform',move(mark))
      order.lastElementChild.textContent=segment.number
      order.firstElementChild.setAttribute('r',segment.number>99?13:10)
      order.style.display=length>53&&view!=='orbit'?'':'none'
      if(!order.style.display)obstacles.push({x:mark.x,y:mark.y-11,height:22,half:11})
    }
    while(slots.length>n)slots.pop().g.remove()
  }
  function drawOrbit(focus,camera,directions){
    draw('orbit',orbit,({a,b})=>{
      const start=a.screen,end=b.screen
      const inbound=b===focus
      const route=(inbound||a===focus)&&directions.get(inbound?a.id:b.id)
      if(route)return {a:inbound?route.b:route.a,b:inbound?route.a:route.b,bend:route.bend*(inbound?-1:1),trim:true}
      if(inside(start)&&inside(end)&&start.r>3&&end.r>3)return {a:start,b:end,bend:.12,trim:true}
      if(!inbound&&a!==focus||!inside(focus.screen)||focus.screen.r<4)return
      const other=inbound?a:b
      const dir=other.p.clone().sub(focus.p).applyQuaternion(camera.quaternion.clone().invert())
      const far=boundary(focus.screen,dir.x,-dir.y)
      return {a:inbound?far:focus.screen,b:inbound?focus.screen:far,bend:.09,trim:true}
    })
  }
  return {draw,drawOrbit,record,clear,get steps(){return steps},get version(){return version}}
}
