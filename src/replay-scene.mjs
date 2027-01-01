import * as T from 'three'
import {illuminate,planetLight} from './sky.mjs'
import {random,planetScale} from './world.mjs'
import {makeStreaks} from './streaks.mjs'

const $=id=>document.getElementById(id)
const smooth=x=>x<=0?0:x>=1?1:x*x*(3-2*x)
const TAU=Math.PI*2

// One point per artist and one line per distinct pair. Only the recent
// connections remain luminous. Both ranges shrink when travelling back.
function archive(scene,track,artists,dpr){
  const rand=random(730),coords=[],birth=[],tones=[],order=new Map()
  for(const [i,b] of track.births.entries()){
    const r=.13+Math.pow(rand(),.72)*1.23,a=(i%4)*TAU/4+r*3+rand()*.95
    coords.push(r*Math.cos(a),r*(rand()+rand()-1)*.21,r*Math.sin(a))
    tones.push(...planetLight({family:artists[b.id].family,plays:1}).toArray())
    birth.push(track.seconds(b.at))
    order.set(b.id,i)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(coords,3))
  geometry.setAttribute('tint',new T.Float32BufferAttribute(tones,3))
  geometry.setAttribute('born',new T.Float32BufferAttribute(birth,1))
  const now={value:0},still={value:0}
  const points=new T.Points(geometry,new T.ShaderMaterial({
    uniforms:{now,dpr,still},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      attribute float born;
      attribute vec3 tint;
      varying vec4 light;
      uniform float now,dpr,still;
      void main(){
        float fresh=(1.-still)*(1.-smoothstep(0.,1.4,now-born));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_PointSize=dpr*(1.3+fresh*4.+fract(position.z*102.)*1.35);
        light=vec4(mix(tint,vec3(1.),.24+fresh*.6),.42+.5*fresh);
      }`,
    fragmentShader:`
      varying vec4 light;
      void main(){
        float d=distance(gl_PointCoord,vec2(.5))*2.;
        gl_FragColor=vec4(light.rgb,light.a*(1.-smoothstep(.0,1.,d)));
      }`
  }))
  const lines=new T.BufferGeometry()
  lines.setAttribute('position',geometry.attributes.position)
  lines.setIndex(track.edges.flatMap(e=>[order.get(e.from),order.get(e.to)]))
  const threads=new T.LineSegments(lines,new T.LineBasicMaterial({
    color:0xcedafa,transparent:true,opacity:.066,depthWrite:false,blending:T.AdditiveBlending
  }))
  const group=new T.Group()
  group.add(points,threads)
  scene.add(group)
  return (state,time,reduced,aspect,eye,frame)=>{
    now.value=time;still.value=reduced?1:0
    geometry.setDrawRange(0,state.artists)
    const n=Math.min(state.links,reduced?0:54)
    lines.setDrawRange((state.links-n)*2,n*2)
    group.scale.setScalar(Math.min(aspect*.63,frame.height*1.12))
    group.position.set(frame.x*2.05,frame.y*2.05,eye-2.05)
    group.rotation.set(.41,2.4+(reduced?0:time*.025),-.21,'ZXY')
  }
}

// Spatial slots keep close-ups readable. Each route starts at a real
// transition in the featured artist's history, never a shared genre.
function cast(shot,track,limit){
  const result=[{id:shot.id,at:shot.start}]
  const routes=shot.routes
  if(routes.length){
    const count=Math.min(limit,routes.length)
    for(let i=0;i<count;i++){
      const route=routes[Math.floor(i*routes.length/count)]
      const id=route.from===shot.id?route.to:route.from
      result.push({id,at:track.byId.get(id).at,route})
    }
  }else{
    for(const b of track.births){
      if(result.length>limit||b.at>shot.end)break
      if(b.at>shot.start)result.push(b)
    }
  }
  return result
}
function line(){
  const path=document.createElementNS('http://www.w3.org/2000/svg','path')
  const spark=document.createElementNS(path.namespaceURI,'circle')
  path.setAttribute('pathLength','1')
  spark.setAttribute('r','2.3')
  $('replayLines').append(path,spark)
  return (a,b,age,reverse,opacity,still)=>{
    const alpha=age<0?0:opacity
    path.style.opacity=alpha
    const t=still?1:smooth(age/.56)
    spark.style.opacity=t===1?0:alpha
    if(!alpha)return
    if(reverse)[a,b]=[b,a]
    const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)
    const bend=(dx*dy<0?1:-1)*.125
    const cx=(a.x+b.x)/2-dy*bend,cy=(a.y+b.y)/2+dx*bend
    const rx=(a.r+3)/Math.hypot(cx-a.x,cy-a.y),ry=(b.r+3)/Math.hypot(cx-b.x,cy-b.y)
    if(len<a.r+b.r+8){path.style.opacity=spark.style.opacity=0;return}
    const ax=a.x+(cx-a.x)*rx,ay=a.y+(cy-a.y)*rx
    const bx=b.x+(cx-b.x)*ry,by=b.y+(cy-b.y)*ry
    path.setAttribute('d','M'+ax+' '+ay+' Q'+cx+' '+cy+' '+bx+' '+by)
    path.setAttribute('stroke-dasharray',t+' 1')
    if(t<1){
      spark.setAttribute('cx',ax*(1-t)**2+2*cx*(1-t)*t+bx*t*t)
      spark.setAttribute('cy',ay*(1-t)**2+2*cy*(1-t)*t+by*t*t)
    }
  }
}

const landscape=[[.5,.46],[.25,.25],[.80,.65],[.18,.79],[.69,.19],[.86,.27]]
const portrait=[[.5,.43],[.21,.21],[.81,.78],[.19,.82],[.78,.18]]
// All positions are relative to the space between the controls. Measure
// only on entry or resize, never as the standings change.
function framing(w,h){
  const board=$('replayLeaders').getBoundingClientRect()
  const stacked=board.width>w*.6
  const left=stacked?0:board.right+10
  const top=document.querySelector('.replayTop').getBoundingClientRect().bottom+7
  const bottom=(stacked?board.top:document.querySelector('.replayRow').getBoundingClientRect().top)-8
  const height=Math.max(100,bottom-top)/h,width=(w-left)/h
  return {w,h,width,height,x:left/(2*h),y:(h-top-bottom)/(2*h),
    layout:width<height*1.48?portrait:landscape}
}
const sizes=[1,.40,.36,.25,.31,.17]
export function replayScene(sky,artists,data,track,inspect){
  const {renderer,artistBody,styleRing,background,dpr}=sky
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(53.13,1,.01,1500)
  scene.background=new T.Color(0x030303)
  const stars=background.clone(false),orbit=styleRing(13500)
  stars.material=background.material.clone()
  stars.material.uniforms.dpr=dpr
  const streaks=makeStreaks(stars),velocity=new T.Vector3(0,0,-12)
  scene.add(stars,orbit.ring)
  const drawArchive=archive(scene,track,artists,dpr)
  const slots=sizes.map((_,i)=>{
    const body=artistBody(),label=document.createElement('div')
    body.material.uniforms.flatten.value=1
    scene.add(body)
    label.append(document.createElement('strong'))
    if(!i){label.className='featured';label.append(document.createElement('small'))}
    const planet=document.createElement('button')
    planet.className='replayPlanet'
    planet.setAttribute('aria-haspopup','dialog')
    label.onclick=()=>{if(!planet.hidden){planet.focus();planet.click()}}
    $('replayLabels').append(planet,label)
    return {body,label,planet,wire:i?line():null}
  })
  let last,layout,frame
  function select(index,positions){
    last=index;layout=positions
    const shot=track.shots[index],members=cast(shot,track,layout.length-1)
    slots.forEach((s,i)=>{
      const member=members[i]
      s.member=member
      s.body.visible=!!member
      s.label.hidden=!member
      if(!member){s.wire?.(null,null,-1,false,0,true);return}
      const artist=artists[member.id]
      // The map's current year can mark this artist dormant. History has
      // its own clock and must keep the original family colour.
      illuminate(s.body,{plays:1},artist.family,i?0:1)
      s.body.material.uniforms.seed.value=artist.id%81
      s.label.firstChild.textContent=artist.name
      if(!i){
        s.label.lastChild.textContent=artist.tracks[data.debuts[artist.id]]?.title||''
        $('replayStatus').style.setProperty('--tone','#'+s.body.material.uniforms.planetTint.value.getHexString(T.LinearSRGBColorSpace))
        // No all-time moons or track counts before their first play.
        orbit.setup({id:artist.id,p:s.body.position,tracks:[]},artist.family,{
          incline:.3+.08*Math.sin(index),bank:.32*Math.cos(index*2),face:0
        })
      }
    })
  }
  function draw(state,time,still,rate,paused){
    const w=innerWidth,h=innerHeight,aspect=w/h
    if(w!==frame?.w||h!==frame?.h)frame=framing(w,h)
    const positions=frame.layout
    if(last!==state.shot||layout!==positions)select(state.shot,positions)
    const shot=track.shots[last],elapsed=time-shot.time
    const turn=last%2?1:-1
    const departure=still||last===track.shots.length-1?0:smooth(1-(shot.span-elapsed)/.65)
    const approach=still?1:smooth(elapsed/.73)
    const pace=still?.5:elapsed/shot.span
    const eye=1.09-.13*pace+.35*(1-approach)-.42*departure
    const drift=still?0:.026*Math.sin(time*.7)
    camera.aspect=aspect;camera.updateProjectionMatrix()
    camera.position.set(drift*frame.width,0,eye)
    stars.position.copy(camera.position)
    stars.rotation.z=-.42+(still?0:time*.01)
    const rush=Math.max(departure,last?1-approach:0)
    streaks.resize(h)
    streaks.update(velocity,1+Math.min(3,2.4*rush+.39*Math.max(0,rate-1)),0,still,time*1.24)
    drawArchive(state,time,still,frame.width,eye,frame)
    const radius=Math.min(.205*frame.height,.156*frame.width)
    for(const [i,s] of slots.entries()){
      const {member,body,label,wire,planet}=s
      if(!member){planet.hidden=true;continue}
      const {at,route}=member
      const birth=track.seconds(at),age=time-birth
      const live=state.index>=at
      label.hidden=!live
      const growth=still?1:.22+.78*smooth(age/.43)
      const [u,v]=layout[i]
      const depth=i?.04+.17*Math.sin(i*17):0
      const z=eye-depth
      const pulse=route?time-track.seconds(route.at):age
      const lift=still?0:Math.sin(time*.53+i*4)*.009
      const r=radius*sizes[i]*(.54+.46*planetScale(artists[member.id].reach))*growth*(1-depth)
      const x=frame.x*z+(u-.5)*turn*frame.width*(1-depth)+departure*turn*.85*aspect
      const y=frame.y*z+(.5-v+lift)*frame.height*(1-depth)
      const scale=h/z
      s.x=w/2+(x-camera.position.x)*scale;s.y=h/2-y*scale;s.r=r*scale
      const selectable=paused&&live&&s.x+s.r>0&&s.x-s.r<w&&s.y+s.r>0&&s.y-s.r<h
      if(planet.hidden!==!selectable)planet.hidden=!selectable
      if(selectable){
        const size=Math.max(44,2*s.r)
        planet.style.cssText='left:'+s.x+'px;top:'+s.y+'px;width:'+size+'px;height:'+size+'px'
        planet.ariaLabel='Tracks for '+artists[member.id].name
        planet.onclick=()=>inspect(member.id,state)
      }
      body.visible=live
      body.position.set(x,y,depth)
      body.scale.setScalar(r)
      body.rotation.y=still?0:time*.093+i
      const uniforms=body.material.uniforms
      uniforms.attention.value=still||pulse<0?0:.93*(1-smooth(pulse/.86))
      uniforms.drift.value=still?0:time*.023
      if(!i){
        orbit.ring.position.copy(body.position)
        orbit.ring.rotation.set(.32+.09*Math.sin(last*2),still?0:time*.047,.32*Math.cos(last*2)+lift*3,'ZXY')
        orbit.update(time,{r})
      }
      const opacity=live?(1-departure)*(still?1:smooth((age+.06)/.28)*smooth((elapsed+.1)/.45)):0
      const over=i&&v<.35
      const top=s.y+(over?-1:1)*(s.r+(i?6:h<650?8:15))
      const gap=i>=4&&layout===landscape?.16:i?.285:.62
      label.style.maxWidth=Math.min(i?210:480,frame.width*h*gap)+'px'
      label.style.opacity=opacity
      label.style.transform='translate3d('+s.x+'px,'+top+'px,0) translate(-50%,'+(over?'-100%':'0')+')'
      if(wire)wire(slots[0],s,route?pulse:-1,route?.to===shot.id,opacity,still)
    }
    renderer.render(scene,camera)
  }
  return {draw}
}
