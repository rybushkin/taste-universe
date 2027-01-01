import {Vector3,Quaternion} from 'three'
import {approach} from './world.mjs'

const smooth=(a,b,t)=>{
  const u=Math.min(1,Math.max(0,(t-a)/(b-a)))
  return u*u*(3-2*u)
}
export function towardStart(a,b,x,y,fixed){
  return !fixed&&Math.hypot(x-a.x,y-a.y)<Math.hypot(x-b.x,y-b.y)
}
// Lift the actual SVG stroke into the camera's view frustum, including any
// trimming at the disks. Depth is measured along the camera's forward axis.
export function lift(camera,point,depth,w,h){
  const k=2*depth/(h*camera.projectionMatrix.elements[5])
  return new Vector3((point.x-w/2)*k,(h/2-point.y)*k,-depth)
    .applyQuaternion(camera.quaternion).add(camera.position)
}
export function makeArcs(prepare,reduced){
  const $=id=>document.getElementById(id)
  const game=$('game'),layer=$('arcFlight'),tip=$('scanTip')
  const [line,trail,arrow,bead]=layer.children
  let hover=null,flight=null
  function leave(path){
    if(path&&hover!==path)return
    hover=null
    if(!flight){tip.hidden=true;layer.style.display='none'}
  }
  function cancel(){
    flight=null;leave()
    game.classList.remove('riding')
    delete layer.dataset.to
  }
  function inspect(path,read,event){
    if(flight)return
    const edge=read(event)
    if(!edge){leave();return}
    const length=path.getTotalLength()
    if(!length)return
    const reverse=towardStart(path.getPointAtLength(0),path.getPointAtLength(length),event.clientX,event.clientY,edge.fixed)
    const from=reverse?edge.to:edge.from,to=reverse?edge.from:edge.to
    const sign=reverse?-1:1
    let mid=length*(reverse?.34:.66),p=path.getPointAtLength(mid)
    if(Math.hypot(p.x-event.clientX,p.y-event.clientY)<25){
      mid=length*(reverse?.53:.47)
      p=path.getPointAtLength(mid)
    }
    const q=path.getPointAtLength(mid+sign)
    hover=path
    layer.style.display='block';layer.style.opacity=1
    line.setAttribute('d',path.getAttribute('d'))
    arrow.setAttribute('transform','translate('+p.x+' '+p.y+') rotate('+Math.atan2(q.y-p.y,q.x-p.x)*180/Math.PI+')')
    tip.firstElementChild.textContent=from+' → '+to
    const [main,...detail]=edge.reason.split('\n')
    tip.querySelector('span').textContent=main
    tip.querySelector('small').textContent=detail.join('\n')
    tip.hidden=false
    const w=tip.offsetWidth,h=tip.offsetHeight
    const x=event.clientX,y=event.clientY
    // Prefer a position clear of the route, its endpoints and arrowhead.
    const avoid=Array.from({length:18},(_,i)=>path.getPointAtLength(i*length/17))
    const overlays=[...document.querySelectorAll('#portrait:not([hidden]),#crossings button:not([hidden]),.signal.open,.signal.open span,#artistRoutes button,#artistRoutes .destinationRim,#notice:not([hidden]),#objective:not([hidden])')]
      .map(el=>el.getBoundingClientRect()).filter(r=>r.width)
    let best=Infinity
    for(const [u,v] of [[x-w/2,y-h-23],[x-w/2,y+23],[x+26,y-h/2],[x-w-26,y-h/2],[x+22,y-h-23],[x-w-22,y-h-23],[x+22,y+23],[x-w-22,y+23],[x+65,y-h/2],[x-w-65,y-h/2],[x-w/2,y-h-66],[x-w/2,y+66]]){
      const left=Math.max(9,Math.min(innerWidth-w-9,u)),top=Math.max(8,Math.min(innerHeight-h-8,v))
      const inside=(a,b)=>a>left-12&&a<left+w+12&&b>top-12&&b<top+h+12
      const overlaps=overlays.filter(r=>r.right>left-6&&r.left<left+w+6&&r.bottom>top-6&&r.top<top+h+6).length
      const cost=overlaps*8+avoid.filter(q=>inside(q.x,q.y)).length+(inside(x,y)?50:0)+(inside(p.x,p.y)?20:0)
      if(cost<best){
        tip.style.transform='translate('+left+'px,'+top+'px)'
        best=cost
      }
      if(!cost)break
    }
    return {edge,reverse,to,length}
  }
  // A separate stroke keeps the complete hit path live during the reveal.
  let sequence=0
  function pulse(wire){
    const light=document.createElementNS(wire.namespaceURI,'path')
    light.setAttribute('class','linkPulse')
    light.setAttribute('pathLength','1')
    light.style.setProperty('--phase',((sequence++*.73)%3).toFixed(2)+'s')
    if(wire.hasAttribute('d'))light.setAttribute('d',wire.getAttribute('d'))
    wire.after(light)
    return light
  }
  function bind(path,read,button=null){
    // A zoom may bring a line under a stationary cursor. Keep the route
    // unobscured until the viewer deliberately moves over the stroke.
    path.onpointermove=e=>inspect(path,read,e)
    path.onpointerleave=()=>leave(path)
    if(button){
      const show=()=>{
        const r=button.getBoundingClientRect()
        inspect(path,read,{clientX:r.left+r.width/2,clientY:r.top-14})
      }
      button.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch')show()})
      button.addEventListener('focus',()=>{if(button.matches(':focus-visible'))show()})
      button.addEventListener('pointerleave',()=>leave(path))
      button.addEventListener('blur',()=>leave(path))
    }
    path.onclick=e=>{
      e.stopPropagation()
      const chosen=inspect(path,read,e)
      if(!chosen)return
      const {edge,reverse,to,length}=chosen
      const points=[]
      for(let i=0;i<=48;i++)points.push(path.getPointAtLength(length*(reverse?1-i/48:i/48)))
      const a=reverse?edge.b:edge.a,b=reverse?edge.a:edge.b
      const go=()=>edge.go(reverse)
      leave()
      prepare()
      if(reduced.matches){go();return}
      const landing=edge.landing?.(reverse)
      const duration=edge.map?1.37+Math.min(.48,length/1550):.72+Math.min(.42,length/1450)
      flight={points,a,b,z1:a.z,z2:b.z||a.z,t:0,go,landing,map:edge.map,remote:edge.remote,duration:edge.remote?.76:duration}
      tip.hidden=false
      game.classList.add('riding')
      layer.dataset.to=to
      layer.style.display='block'
    }
  }
  function tick(dt){
    if(hover&&!hover.isConnected)leave()
    if(!flight)return
    const f=flight
    f.t=reduced.matches?1:Math.min(1,f.t+dt/f.duration)
    // Let the normal map descent take over during the last part of the arc.
    if(f.map&&!f.started&&f.t>=.64){f.started=true;f.go()}
    if(f.t>=1){cancel();if(!f.started)f.go()}
  }
  function track(camera){
    if(!flight)return
    const f=flight,w=innerWidth,h=innerHeight,t=f.t
    // A scan bearing may join the orbit and atlas cameras. Follow the
    // selected screen stroke first, then let the atlas continue the descent.
    if(f.remote){
      const i=Math.round(48*smooth(0,.96,t))
      const p=f.points[i]
      trail.setAttribute('d','M'+f.points.slice(Math.max(0,i-10),i+1).map(q=>q.x+' '+q.y).join(' L'))
      bead.setAttribute('transform','translate('+p.x+' '+p.y+')')
      layer.style.opacity=1-smooth(.83,1,t)
      return
    }
    if(!f.world){
      f.origin=camera.position.clone()
      f.attitude=camera.quaternion.clone()
      f.world=f.points.map((p,i)=>lift(camera,p,1/((1-i/48)/f.z1+(i/48)/f.z2),w,h))
    }
    const u=smooth(0,.92,t)*48,i=Math.min(47,Math.floor(u))
    const head=f.world[i].clone().lerp(f.world[i+1],u-i)
    const forward=new Vector3(0,0,1).applyQuaternion(f.attitude)
    const depth=forward.dot(f.origin.clone().sub(head))
    const gain=smooth(0,.3,t)
    const ride=head.clone().addScaledVector(forward,depth*.62)
    // A real neighbouring planet has a docking pose. A remote marker instead
    // hands off to the existing journey through the shared parent galaxy.
    if(f.landing){
      // Follow the bend on screen while the camera advances directly to the
      // destination. Never fly to the middle of the scene and back to the dock.
      const dock=approach(t,f.z2,f.z2+f.landing.z-f.origin.z)
      camera.position.copy(f.origin).lerp(f.landing,dock)
      camera.quaternion.slerpQuaternions(f.attitude,new Quaternion(),smooth(0,1,t))
    }else if(f.map){
      const base=camera.position.clone()
      camera.position.copy(f.origin).lerp(ride,.77*gain).lerp(base,smooth(.68,1,t))
    }else{
      camera.position.copy(f.origin).lerp(ride,.44*gain*(1-smooth(.62,1,t)))
    }
    camera.updateMatrixWorld()
    const project=p=>{
      const v=p.clone().project(camera)
      return [(v.x+1)*w/2,(1-v.y)*h/2]
    }
    // Past the launch point the back of a long trail can go behind the camera.
    // Avoid projecting the stroke through the near plane while docking.
    const behind=p=>p.clone().applyMatrix4(camera.matrixWorldInverse).z>=-camera.near
    if(t>.92||behind(head)){layer.style.opacity=0;return}
    const xy=project(head),pts=f.world.map(p=>behind(p)?null:project(p))
    layer.style.opacity=1-smooth(.69,.91,t)
    line.setAttribute('d','M'+pts.filter(Boolean).join(' L'))
    trail.setAttribute('d','M'+pts.slice(Math.max(0,i-8),i+1).filter(Boolean).concat([xy]).join(' L'))
    bead.setAttribute('transform','translate('+xy+')')
  }
  return {bind,pulse,leave,cancel,tick,track,touches:item=>flight?.a===item||flight?.b===item,get busy(){return !!flight},get hovering(){return !!hover}}
}
