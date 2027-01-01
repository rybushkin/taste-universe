import {explain} from './evidence.mjs'
const clamp=t=>Math.max(0,Math.min(1,t))
const duration=6.7
// Geometry is expressed in CSS pixels. The same front controls the SVG aperture,
// the shader's radial fill and the discovery of targets in the camera view.
export function scanFrame(seconds,width,height,still,body,focal=Infinity){
  let x=width/2,y=height/2,limb=0
  const r=body?.px??body?.r
  if(r>0&&r<focal&&body.x>=0&&body.x<=width&&body.y>=0&&body.y<=height){
    // The projected silhouette of an off-axis sphere is slightly larger
    // and farther from the reticle than its centre plane.
    const dx=body.x-x,dy=body.y-y,k=1/(1-(r/focal)**2)
    x+=dx*k;y+=dy*k
    limb=r*Math.sqrt(k*(1+k*(dx*dx+dy*dy)/(focal*focal)))
  }
  const range=Math.hypot(Math.max(x,width-x),Math.max(y,height-y))+60
  const t=still?1:clamp(seconds/2.2)
  return {x,y,limb,radius:limb+(range-limb)*t,alpha:clamp((duration-seconds)/.55),ring:still?0:clamp((1-t)*6)}
}

// Limit the web to the strongest ties, with a connection for each non-isolated node.
function strongest(pairs,n){
  const used=new Set(),out=[]
  for(const entry of pairs.sort((a,b)=>b.weight-a.weight)){
    if(out.length>=n&&used.has(entry.a)&&used.has(entry.b))continue
    used.add(entry.a);used.add(entry.b)
    out.push(entry)
  }
  return out
}
export function clusterPairs(nodes){
  const links=[]
  for(const [i,a] of nodes.entries())for(const b of nodes.slice(i+1)){
    const [small,big]=a.style.list.length<b.style.list.length?[a.style,b.style]:[b.style,a.style]
    let count=0
    const examples=[]
    for(const id of small.list)if(big.members.has(id)){
      count++
      if(examples.length<2)examples.push(id)
    }
    if(!count)continue
    const weight=count/Math.sqrt(small.list.length*big.list.length)
    links.push({a,b,count,examples,weight,reason:count+' shared '+(count===1?'artist':'artists')})
  }
  return strongest(links,nodes.length)
}
export function planetPairs(nodes,year,linksFor=a=>a.links){
  const links=[]
  for(const [i,a] of nodes.entries())for(let j=i+1;j<nodes.length;j++){
    const b=nodes[j],x=a.a,y=b.a
    const l=linksFor(x).find(l=>l.to===y.id)
    const evidence=l&&explain(x,y,year,l)
    if(evidence)links.push({a,b,weight:Math.min(1,.55+l.rank/200),...evidence})
  }
  return strongest(links,nodes.length)
}
// On a quadratic arc the distance along the chord is linear. Evaluate each
// obstacle at its projection there, then choose a shallow bend with room to pass.
export function clearBend(a,b,bend,obstacles,trim){
  const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)
  if(len<1)return bend
  const start=trim?a.px+2:0
  const span=len-start-(trim?b.px+2:0)
  if(span<1)return bend
  const tests=[]
  for(const p of obstacles){
    const x=p.x-a.x,y=p.y-a.y,t=((x*dx+y*dy)/len-start)/span
    if(t<=0||t>=1)continue
    tests.push({offset:(y*dx-x*dy)/len,scale:2*t*(1-t)*span,r:p.r})
  }
  let cost=Infinity,best=bend
  for(const k of [bend,-bend,bend*.45,-bend*.45,bend*1.6,-bend*1.6,bend*2.35,-bend*2.35]){
    let score=Math.abs(bend-k)*4
    for(const {offset,scale,r} of tests)score+=Math.max(0,r-Math.abs(offset-scale*k))**2
    if(score<cost){best=k;cost=score}
    if(!score)break
  }
  return best
}
export function quadratic(a,b,bend,trim=false){
  const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)
  if(!Number.isFinite(len)||len<1)return ''
  const start=trim?(a.px??a.r??0)+2:0,end=trim?(b.px??b.r??0)+2:0
  if(len<=start+end)return ''
  const x=a.x+dx*start/len,y=a.y+dy*start/len,u=b.x-dx*end/len,v=b.y-dy*end/len
  return {x,y,cx:(x+u)*.5-(v-y)*bend,cy:(y+v)*.5+(u-x)*bend,u,v}
}
export function curve(a,b,bend,trim=false){
  const points=quadratic(a,b,bend,trim)
  if(!points)return ''
  const {x,y,cx,cy,u,v}=points
  return 'M'+x+' '+y+' Q '+cx+' '+cy+' '+u+' '+v
}

export function diskMask(bodies){
  let region='M0 0 H'+innerWidth+' V'+innerHeight+' H0 Z'
  for(const p of bodies){
    const r=p.px??p.r
    if(!r||r<4)continue
    region+='M'+(p.x-r)+' '+p.y+'a'+r+' '+r+' 0 1 0 '+(r*2)+' 0a'+r+' '+r+' 0 1 0 '+(-r*2)+' 0Z'
  }
  return region
}
export function makeScanner(arcs,crossings){
  const $=id=>document.getElementById(id)
  const field=$('scanField'),button=$('scan'),paths=$('echoes'),front=$('waveFront')
  const aperture=$('aperture'),gradient=$('scanLight')
  const clearSky=$('clearSky'),wires=[]
  let seconds=duration,state=null,key=null
  function stop(){
    if(!state)return
    crossings?.clear()
    state=null;key=null;seconds=duration
    delete field.dataset.view
    field.style.display='none'
    button.setAttribute('aria-pressed','false')
    button.classList.remove('active')
    button.querySelector('span').textContent='Scan'
    arcs.leave()
    for(const b of document.querySelectorAll('.scanHit'))b.classList.remove('scanHit')
    paths.replaceChildren();wires.length=0
  }
  function tick(dt,still,body,focal){
    if(!state)return
    if(seconds<2.2||!arcs.hovering)seconds+=dt*(seconds>2.2&&crossings?.active ? .72 : 1)
    else seconds=Math.min(seconds,duration-.6)
    if(seconds>=duration){stop();return}
    const {x,y,limb,radius,ring,alpha}=state=scanFrame(seconds,innerWidth,innerHeight,still,body,focal)
    for(const circle of [aperture,gradient]){
      circle.setAttribute('cx',x);circle.setAttribute('cy',y);circle.setAttribute('r',radius)
    }
    front.setAttribute('transform','translate('+x+' '+y+') scale('+radius+')')
    for(const echo of front.children){
      echo.style.opacity=limb?clamp((radius*echo.r.baseVal.value-limb+1)/7):1
    }
    front.style.opacity=ring
    field.style.opacity=alpha
  }
  function start(still,body,focal){
    stop()
    seconds=0;state={}
    field.style.display='block'
    button.setAttribute('aria-pressed','true')
    button.classList.add('active')
    button.querySelector('span').textContent='Scanning'
    tick(0,still,body,focal)
  }
  function distance(p){return Math.hypot(p.x-state.x,p.y-state.y)}
  function reached(p){return !!state&&distance(p)<=state.radius}
  function glow(p){
    if(!state)return 0
    const delta=state.radius-distance(p)
    return state.alpha*clamp((delta+16)/32)*(.64+.88*clamp(1-Math.abs(delta-12)/88))
  }
  function fill(mesh,dpr,enabled){
    const u=mesh.material.uniforms
    u.fill.value=enabled&&state?state.alpha:0
    // WebGL counts y upwards, while SVG and pointer hits count downwards.
    if(u.fill.value)u.wave.value.set(state.x*dpr,(innerHeight-state.y)*dpr,state.radius*dpr)
  }
  function makeWire(){
    const g=document.createElementNS(field.namespaceURI,'g')
    g.innerHTML='<path class="echo"/><path class="echoPick"/>'
    paths.append(g)
    const [wire,pick]=g.children
    arcs.bind(pick,()=>g.edge)
    const item={g,wire,pick,pulse:arcs.pulse(wire)}
    wires.push(item)
    return item
  }
  function draw(view,edges,bodies=[],scope){
    if(!state)return
    // Cut out the projected disks from both the trails and their pointer targets.
    // The wave itself still sweeps over the entire view.
    const region=diskMask(bodies)
    if(clearSky.getAttribute('d')!==region)clearSky.setAttribute('d',region)
    if(view!==key){key=view;arcs.leave();field.dataset.view=view}
    crossings?.draw(scope,reached,state.alpha)
    for(let i=0;i<edges.length;i++){
      const e=edges[i],{g,wire,pick,pulse}=wires[i]||makeWire()
      const d=e.path??curve(e.a,e.b,i%2?-.12:.12,e.trim)
      const active=!!d&&e.a.visible!==false&&e.b.visible!==false
      g.style.display=active?'':'none'
      if(!active)continue
      g.edge=e
      if(wire.getAttribute('d')!==d){
        wire.setAttribute('d',d);pick.setAttribute('d',d);pulse.setAttribute('d',d)
      }
      wire.style.strokeWidth=(.95+e.weight*.9)+'px'
      wire.style.strokeDasharray=e.secret?'4 5':'none'
      const swept=seconds>=2.2||reached(e.a)&&reached(e.b)
      pulse.style.display=swept&&e.go?'':'none'
      pick.style.pointerEvents=e.go&&swept&&(!e.secret||reached(e.b))?'stroke':'none'
    }
    while(wires.length>edges.length)wires.pop().g.remove()
  }
  return {start,stop,tick,fill,draw,reached,glow,get wave(){return state},get active(){return !!state}}
}
