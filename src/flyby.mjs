import * as T from 'three'
import {describe} from './evidence.mjs'
import palette from './orbit-colors.json' with {type:'json'}
const ease=(lo,hi,x)=>{
  const t=Math.max(0,Math.min(1,(x-lo)/(hi-lo)))
  return t*t*(3-2*t)
}

// Only roll once per arrival. An interrupted visit cancels its flyby.
const roles=new Set(['recording','feature','remix','edit'])
export function makeChance(rand=Math.random){
  let next=0
  return (time,links)=>{
    if(!links.length||time<next||rand()>=.06)return
    next=time+150
    return links[Math.floor(rand()*links.length)]
  }
}

export function makeFlyby(create,artists,demo){
  const chance=makeChance()
  const layer=document.getElementById('flyby')
  const [canvas,bloom,caption]=layer.children
  let pending,active,stage
  function stop(){
    pending=null
    if(!active)return
    active=null
    layer.hidden=true
    stage.renderer.setSize(1,1,false)
  }
  function queue(time,from,links,visit,still){
    stop()
    if(still||!demo&&!visit)return
    const options=links.filter(link=>{
      const a=artists[link.to]
      return a.plays&&!a.hidden&&link.works?.some(w=>roles.has(w.role))
    }).slice(0,8)
    const link=demo?options[0]:chance(time,options)
    demo=false
    if(!link)return
    const artist=artists[link.to]
    const work=link.works.find(w=>roles.has(w.role))
    const {caption}=describe(from,artist,work)
    const title=work.role==='remix'&&!/remix/i.test(caption)?caption+' · Remix':caption
    pending={artist,title,start:time+1.6}
  }
  function start(time){
    const {artist,title}=pending
    pending=null
    // Allocate the foreground layer only if this visit actually gets a flyby.
    if(!stage){
      const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true})
      const scene=new T.Scene(),camera=new T.PerspectiveCamera(55,1,.05,110)
      const {body,orbit}=create()
      scene.add(body,orbit.ring)
      stage={renderer,scene,camera,body,orbit}
    }
    const {body,orbit}=stage
    const side=Math.random()<.5?-1:1
    const pose={bank:-side*.52,incline:.29,face:2.1}
    orbit.setup({name:artist.name,id:artist.id,p:body.position,tracks:[]},artist.family,pose)
    const u=body.material.uniforms
    u.planetTint.value=new T.Color(palette[artist.family]||'#fff').convertLinearToSRGB()
    u.emphasis.value=1;u.heard.value=1;u.seed.value=artist.id%81
    layer.style.setProperty('--tone',palette[artist.family]||'#fff')
    caption.firstElementChild.textContent=artist.name
    caption.lastElementChild.textContent=title
    layer.hidden=false
    active={side,start:time}
  }
  function draw(time,dt,width,height,blocked){
    if(!pending&&!active)return
    if(blocked){stop();return}
    if(pending){
      if(time<pending.start)return
      start(time)
    }
    const t=(time-active.start)/2.95
    if(t>=1){stop();return}
    const {renderer,camera,body,orbit,scene}=stage
    if(canvas.width!==width||canvas.height!==height){
      renderer.setSize(width,height,false)
      camera.aspect=width/height
      camera.updateProjectionMatrix()
    }
    // Approach the lens on a grazing trajectory. The rim crosses the HUD
    // before leaving the frame. The player's real camera is never moved.
    const side=active.side,k=ease(0,.69,t),pass=(t/.88)**9
    const x=side*(.13+.16*k+.71*pass),y=.11+.14*k+.35*pass
    const radius=(.028+.115*k+.48*pass)*Math.min(1,width/height*1.35)
    const depth=camera.projectionMatrix.elements[5]/(2*radius)
    body.position.set(x*width/height/radius,y/radius,-depth)
    orbit.ring.position.copy(body.position)
    orbit.react(body,true,dt,false)
    orbit.update(time,{r:1})
    renderer.render(scene,camera)
    const glow=ease(.51,.76,t)*(1-ease(.76,1,t))
    layer.style.opacity=ease(0,.16,t)*(1-ease(.88,1,t))
    caption.style.transform='scale('+(.925+.15*t)+')'
    caption.style.opacity=ease(.07,.22,t)*(1-ease(.62,.8,t))
    bloom.style.opacity=glow
    bloom.style.left=(.5+side*(.1+.36*k**3)) *100+'%'
    bloom.style.top=(.42-.27*k)*100+'%'
  }
  return {queue,draw,stop}
}
