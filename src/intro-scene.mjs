import * as T from 'three'
import {illuminate} from './sky.mjs'
import {galaxy} from './galaxy.mjs'
import {makeStreaks} from './streaks.mjs'
import {label} from './context.mjs'
import {random,V} from './world.mjs'
import palette from './orbit-colors.json' with {type:'json'}

const fade=(a,b,x)=>T.MathUtils.smoothstep(x,a,b)
const tau=2*Math.PI
const ink=family=>new T.Color(palette[family]||palette.Other).convertLinearToSRGB()

// One perspective camera. Each stop is nearer than the previous one.
// The optical axis leaves room for the story without skewing the spirals.
export function openingShot({renderer,artistBody,styleRing,background,dpr},story,pins){
  const {first,track,leader,neighbours,ranked,years}=story
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(53.13,1,.006,1500)
  scene.background=new T.Color(0x030303)
  const stars=background.clone(false)
  stars.material=background.material.clone()
  stars.material.uniforms.dpr=dpr
  const trails=makeStreaks(stars)
  const velocity=V()
  scene.add(stars)
  const disks=ranked.slice(0,4).map((style,i)=>{
    const disk=galaxy(20+i,dpr,i?8200:73000,true)
    disk.material.uniforms.colour.value.copy(ink(style.family))
    // Keep the central bulge resolved even where the arms overlap in projection.
    if(!i){
      const {position,tone}=disk.geometry.attributes
      for(let k=4;k<tone.count;k++){
        const r=Math.hypot(position.getX(k),position.getY(k))
        tone.setY(k,tone.getY(k)*(.044+.9*fade(.025,.42,r)))
      }
    }
    disk.rotation.set(i?.76:1.02,0,[.42,-.6,.26,-.2][i],'ZXY')
    disk.userData.plane=disk.quaternion.clone()
    scene.add(disk)
    return disk
  })
  function planet(a,main){
    const body=artistBody()
    illuminate(body,a,a.family,main?1:.5)
    body.material.uniforms.seed.value=a.id%81
    body.material.uniforms.flatten.value=1
    scene.add(body)
    return body
  }
  const hero=planet(leader,true),birth=planet(first,true)
  const orbit=styleRing(23500)
  const spin={angle:0,boost:0}
  orbit.setup({...leader,p:hero.position},leader.family,{incline:.35,bank:.34,spin})
  const beltColour=orbit.belt.material.uniforms.tint.value.clone()
  scene.add(orbit.ring)

  // The curves and moving points use the same 3D endpoints as the planets.
  const slots=[[-.35,-.19,.048],[.29,.18,.061],[-.19,.30,.039],[.225,-.293,.047],[-.42,.1,.024],[.411,-.085,.03]]
  const routes=neighbours.map((a,i)=>{
    const body=planet(a,false)
    const [x,y,r]=slots[i],z=[-.54,.43,-.1,-.42,.19,-.33][i]
    const end=V(x*(4-z),y*(4-z),z)
    const arc=new T.QuadraticBezierCurve3(V(),V(end.x*.5-end.y*.22,end.y*.5+end.x*.22,z*.5),end)
    const path=new T.Line(new T.BufferGeometry().setFromPoints(arc.getPoints(96)),
      new T.LineBasicMaterial({color:0xe7ebff,transparent:true,depthWrite:false}))
    const beacon=new T.Mesh(new T.SphereGeometry(.006,10,8),new T.MeshBasicMaterial({color:0xffffff}))
    scene.add(path,beacon)
    return {a,body,arc,path,beacon,end,r:r*(4-z)}
  })
  const rand=random(778)
  // Layers of dust very close to the lens translate faster than the fixed sky.
  const dust=[]
  for(let i=0;i<5200;i++){
    const depth=52*rand()**3
    const s=.55+depth
    dust.push((rand()-.5)*s*2.6,(rand()-.5)*s*1.6,depth)
  }
  const grains=new T.BufferGeometry()
  grains.setAttribute('position',new T.Float32BufferAttribute(dust,3))
  scene.add(new T.Points(grains,new T.PointsMaterial({size:1.23,sizeAttenuation:false,
    color:0xd7e4ff,transparent:true,opacity:.51,blending:T.AdditiveBlending,depthWrite:false})))

  // Pass the rim of the artist's orbit and follow yearly light rings to day one.
  const tunnel=new T.Group()
  scene.add(tunnel)
  const rings=years.map((_,i)=>{
    const phase=i/Math.max(1,years.length-1)
    const radius=.065+phase*.047
    const points=Array.from({length:240},(_,j)=>{
      const angle=tau*j/240
      return V(Math.cos(angle)*radius,Math.sin(angle)*radius,0)
    })
    const ring=new T.LineLoop(new T.BufferGeometry().setFromPoints(points),
      new T.LineBasicMaterial({color:palette[first.family]||palette.Other,transparent:true,depthWrite:false}))
    ring.rotation.x=.22*Math.cos(phase*5)
    ring.rotation.y=.35*Math.sin(phase*4)
    ring.position.z=phase*.24
    tunnel.add(ring)
    return ring
  })
  const echo=galaxy(67,dpr,20800,true)
  echo.material.uniforms.colour.value.copy(ink(first.family))
  echo.rotation.x=.32
  tunnel.add(echo)
  // Text follows the projected points. No title moves independently of its body.
  function tag(name,detail=''){
    const tag=document.createElement('div')
    const title=document.createElement('strong'),sub=document.createElement('small')
    title.textContent=name;sub.textContent=detail
    tag.append(title,sub);pins.append(tag)
    return tag
  }
  const homePin=tag(ranked.length?label(ranked[0].name):leader.family,'Galaxy')
  const artistPin=tag(leader.name)
  const otherPins=neighbours.slice(0,3).map(a=>tag(a.name))
  const albumPin=leader.topAlbum&&tag(leader.topAlbum.title,'Top album')
  const firstPin=tag(track.title,first.name)
  const projected=V()
  function pin(el,obj,dy,dx=0){
    projected.copy(obj.position).project(camera)
    el.hidden=false
    el.style.transform='translate3d('+Math.round((projected.x+1)*innerWidth*.5+dx)+'px,'+
      Math.round((1-projected.y)*innerHeight*.5+dy)+'px,0) translateX(-50%)'
  }
  const depths=[64,4,1.16,.55]
  return (time,position,speed,opacity)=>{
    const w=innerWidth,h=innerHeight,ratio=w/h,portrait=ratio<=.96
    // Leave the controls and the two-line title a stable safe area on short screens.
    const centerY=portrait?Math.min(h*.36,(h-270)/2):h*.479
    const unit=portrait?Math.min(ratio*.96,.70,Math.max(.32,(centerY-59)/(.38*h)))
      :Math.min(1,ratio*.586,Math.max(.66,(1-180/h)*1.6))
    const i=Math.min(2,Math.floor(position)),t=position-i
    const z=depths[i]*(depths[i+1]/depths[i])**t*(1-.047*Math.sin(time*.38))
    const pass=fade(2,3,position)
    camera.setViewOffset(w,h,portrait?0:-w*(h<=520?.23:.214),h*.5-centerY,w,h)
    camera.position.set(1.1*unit*pass+.009*unit*z*Math.sin(time*.39),.21*unit*pass+.011*unit*z*Math.cos(time*.33),z)
    camera.updateMatrixWorld()
    stars.position.copy(camera.position)
    stars.rotation.z=-.36+.093*position+.006*time
    stars.material.uniforms.now.value=time
    velocity.set(0,0,-speed*30)
    trails.resize(h)
    trails.update(velocity,1+2.65*Math.abs(speed),0,false,time*1.62)
    const nebula=1-fade(.18,.85,position)
    for(const [j,disk] of disks.entries()){
      disk.visible=nebula>.002
      if(!disk.visible)continue
      const [x,y,size]=[[0,0,.52],[-.40,.29,.095],[.31,-.293,.11],[-.36,-.305,.055]][j]
      disk.position.set(x*unit*60,y*unit*60,5+j*4)
      const r=60*size*unit
      disk.scale.setScalar(r)
      disk.quaternion.copy(disk.userData.plane)
      disk.rotateZ(time*(.042+j*.013)+position*.58+j*2.17)
      const u=disk.material.uniforms
      const px=r*h/Math.max(1,z-disk.position.z)
      u.radius.value=Math.min(px*2,1200)
      u.zoom.value=Math.min(4,Math.max(.5,px/(j?90:200)))
      u.alpha.value=nebula*(j?.8:1.02)
    }
    const arrive=fade(.32,.92,position)*(1-fade(2.64,2.97,position))
    hero.visible=orbit.ring.visible=arrive>0
    const r=.268*unit*arrive
    if(hero.visible){
      hero.scale.setScalar(r)
      hero.rotation.y=time*.098
      hero.material.uniforms.drift.value=time*.028
      spin.angle=time*.077
      orbit.ring.rotation.set(.28+.12*Math.sin(time*.145),spin.angle,.27+position*.071,'ZXY')
      orbit.update(time,{r},r*.37)
      orbit.belt.material.uniforms.tint.value.copy(beltColour).multiplyScalar(.23+.77*fade(1,1.93,position))
    }
    const system=arrive*(1-fade(1.29,1.98,position))
    for(const [j,{body,arc,path,beacon,end,r}] of routes.entries()){
      body.visible=path.visible=beacon.visible=system>.001
      if(!body.visible)continue
      body.position.copy(end).multiplyScalar(unit)
      body.scale.setScalar(r*unit*system)
      body.rotation.y=.08*time+j
      path.scale.setScalar(unit)
      path.material.opacity=system*.56
      arc.getPoint((time*.145+j*.276)%1,beacon.position).multiplyScalar(unit)
      beacon.scale.setScalar(unit*system)
    }
    const arriveFirst=fade(2.22,2.86,position)
    birth.visible=tunnel.visible=arriveFirst>0
    if(birth.visible){
      tunnel.position.set(1.1*unit,.21*unit,.22)
      tunnel.scale.set(unit,unit,1)
      birth.position.copy(tunnel.position)
      birth.scale.setScalar(.043*unit*arriveFirst)
      birth.rotation.y=-time*.13
      birth.material.uniforms.drift.value=time*.04
      echo.scale.setScalar(.155)
      echo.rotation.z=time*.065
      echo.material.uniforms.alpha.value=.78*arriveFirst
      echo.material.uniforms.radius.value=h*unit*.85
      echo.material.uniforms.zoom.value=1.3
      rings.forEach((ring,j)=>{
        ring.rotation.z=time*.16+j*.34
        ring.material.opacity=arriveFirst*(.19+.31*(.5+.5*Math.cos(j*.91-time*1.7)))
      })
    }
    renderer.render(scene,camera)
    pins.style.opacity=opacity
    for(const el of pins.children)el.hidden=true
    if(opacity<=.02)return
    const size=h*unit
    switch(Math.round(position)){
      case 0: if(disks.length)pin(homePin,disks[0],size*.29);break
      case 1:
        pin(artistPin,hero,size*.096)
        otherPins.forEach((el,j)=>pin(el,routes[j].body,10+size*slots[j][2]))
        break
      case 2: if(albumPin)pin(albumPin,hero,size*.269,-size*.094);break
      case 3: pin(firstPin,birth,size*.17);break
    }
  }
}
