import {Vector3} from 'three'
import {coreScale} from './expedition.mjs'
import {galaxy} from './galaxy.mjs'

// Home and the inner atlas use the same stellar disks. Only artists have a surface.
const wide=[[-.135,-.065],[.60,.25],[-.82,.54],[.55,-.65]]
const tall=[[-.22,-.075],[.55,.45],[-.45,.63],[.60,-.69]]
const clamp=x=>Math.max(0,Math.min(1,x))
const tilt=[.83,.62,.98,.72],bank=[.33,-.46,.24,-.29]

export function styleGalaxies(scene,dpr,scan){
  function create(i,small=false){
    const body=galaxy(i+38,dpr,small?1100:18600,true)
    body.rotation.x=tilt[i%4]
    body.rotation.z=bank[i%4]
    body.userData.plane=body.quaternion.clone()
    body.visible=false
    scene.add(body)
    return {body,attention:0}
  }
  const bodies=wide.map((_,i)=>create(i)),satellitesPool=[]
  let spin=0
  function place(model,portrait){
    for(const [i,p] of bodies.entries()){
      const style=model.ranked[i]
      if(!style)continue
      const [u,v]=(portrait?tall:wide)[i]
      style.u=u;style.v=v
      p.style=style
    }
  }
  function paint(body,s,r,scale,time,alpha){
    const u=body.material.uniforms
    body.scale.setScalar(r/scale)
    body.quaternion.copy(body.userData.plane)
    body.rotateZ(time*.042+s.id%7)
    u.colour.value.copy(s.tone)
    u.alpha.value=alpha
    u.radius.value=2*r
    u.zoom.value=Math.max(.28,r/116)
  }
  function draw(model,view,rx,ry,center,visibility,time,dt,still,mouse){
    spin=still?0:time
    for(const p of satellitesPool)p.body.visible=false
    for(const [i,p] of bodies.entries()){
      const {body}=p
      const s=model?.ranked[i]
      body.visible=!!s&&visibility>.01
      if(!body.visible)continue
      const relative=Math.sqrt(s.mass/model.ranked[0].mass)
      const base=Math.min(rx*.31,ry*.43)*(i?.22+.78*relative:1)
      const r=base*Math.min(1.45,Math.sqrt(view.k))
      const x=view.x+view.k*rx*s.u,y=view.y+view.k*ry*s.v
      const over=mouse&&Math.hypot(x-mouse.x,y-mouse.y)<=r+3
      const scale=view.scale||view.k*coreScale
      const arrival=s===view.source?view.arrival:0
      if(view.camera)body.position.set(view.camera.x+(x-innerWidth/2)/scale,view.camera.y+(innerHeight/2-y)/scale,view.z)
      else body.position.set(s.u*rx/coreScale,center-s.v*ry/coreScale,0)
      p.attention+=((over?1:0)-p.attention)*(still?1:1-Math.exp(-dt*7))
      const alpha=visibility*(1-clamp((arrival-.1)/.59))*(.8+.41*p.attention+scan.glow({x,y}))
      paint(body,s,r*(i?1.42:1.65)*(1+3*arrival),scale,spin,alpha)
      if(!view.camera)s.galaxyRadius=r
    }
  }
  // Pool small galaxies for the few labelled neighbours. The rest are point sources.
  function satellites(labels,scale,center,rx,ry){
    let n=0
    for(const {s,r} of labels){
      if(!r)continue
      const {body}=satellitesPool[n]??=create(n+4,true)
      n++
      body.visible=true
      body.position.set(s.u*rx/coreScale,center-s.v*ry/coreScale,0)
      paint(body,s,r*1.35,scale,spin,(s.count?.92:.22+.3*s.light)+scan.glow(s))
    }
  }
  function footprints(camera,w,h){
    const outlines=new Map()
    for(const {body,style} of bodies){
      if(!body.visible)continue
      body.updateMatrix()
      const points=[]
      for(let j=0;j<32;j++){
        const a=j*Math.PI/16
        const p=new Vector3(Math.cos(a),Math.sin(a),0).applyMatrix4(body.matrix).project(camera)
        points.push({x:(1+p.x)*w/2,y:(1-p.y)*h/2})
      }
      outlines.set(style,points)
    }
    return outlines
  }
  return {place,draw,satellites,footprints}
}
