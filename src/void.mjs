import {Vector3} from 'three'
import {makeVortex,jump} from './vortex.mjs'

// Pick artists first so a long discography doesn't crowd the selection.
// Each deck contains at most one real track per artist for this period.
export function voidDeck(artists,year,rand=Math.random){
  const eligible=t=>t.title&&(year<0||t.counts[year])
  const pool=artists.filter(a=>!a.hidden&&!a.guest&&(year<0?a.plays:a.years[year])&&a.tracks.some(eligible))
  let left=0
  return ()=>{
    if(!pool.length)return
    if(!left)left=pool.length
    const i=Math.floor(rand()*left),artist=pool[i]
    pool[i]=pool[--left];pool[left]=artist
    const tracks=artist.tracks.filter(eligible)
    return {artist,track:tracks[Math.floor(rand()*tracks.length)]}
  }
}

const clamp=x=>Math.max(0,Math.min(1,x))
const smooth=x=>clamp(x)**2*(3-2*clamp(x))

// Camera-space z decreases at constant speed. Recycle a label only after
// it has disappeared at the rim. Use the same travel distance for the dust.
export function passage(t){
  const distance=(.13+.39*t)/(1-.52*t)
  return {distance,scale:.58+.61*distance,
    opacity:smooth(t/.18)*(.48+.52*smooth((t-.12)/.5))*(1-smooth((distance-.67)/.22))}
}

export function makeVoid(horizon,cam,artists,{pause,visit,year,years,reduced,input,guide}){
  const $=id=>document.getElementById(id)
  const modal=$('void'),list=$('voidTracks'),gate=$('horizon'),boost=$('voidBoost')
  const guideName=$('voidGuide').querySelector('strong')
  const canvas=list.querySelector('canvas'),dust=canvas.getContext('2d')
  const flow=$('voidFlow'),vortex=makeVortex(flow)
  const motes=Array.from({length:168},(_,i)=>[i*2.4,Math.random(),30+Math.random()*22])
  const {portal}=horizon
  const forward=new Vector3(),delta=new Vector3(),point=new Vector3()
  let run=0,age=0,travel=0,after=0,captured=false,next,items=[],memory,shuffleAt=0
  let width=0,height=0,radius=0,settled=false,exit=null
  function dismiss(){
    gate.hidden=true
    portal.visible=false
    run=0
  }
  function fill(o){
    if(memory===o)memory=null
    const sample=next()
    if(!sample){o.b.hidden=true;return}
    const {track,artist}=sample
    const once=track.n===1&&years[track.counts.indexOf(1)]
    o.b.children[0].textContent=track.title
    o.b.children[1].textContent=artist.name
    o.b.children[2].textContent=once?'1 play · '+once:''
    o.b.children[2].hidden=true
    o.b.onclick=()=>eject(artist)
    o.bearing=o.angle+(Math.random()-.5)*.09
  }
  function arrange(){
    width=innerWidth;height=innerHeight
    radius=Math.min(width*.452,height*.35)
    vortex.resize(width,height,radius)
    modal.style.setProperty('--radius',radius+'px')
    canvas.width=canvas.height=Math.min(1024,Math.ceil(2*radius*devicePixelRatio))
    const ratio=canvas.width/512
    dust.setTransform(ratio,0,0,ratio,0,0)
    dust.lineCap='round'
    dust.lineWidth=.68
    dust.strokeStyle='rgba(255,255,255,.34)'
    settled=false
    const n=radius<245?4:8
    if(items.length===n)return
    memory=null
    items=Array.from({length:n},(_,i)=>{
      const b=document.createElement('button')
      const o={b,angle:(i+(n===4?.5:.39))*Math.PI*2/n,t:(.42+i*3/n)%1}
      b.innerHTML='<strong></strong><small></small><em hidden></em>'
      b.onpointermove=b.onpointerdown=()=>{o.held=true}
      b.onpointerleave=b.onpointercancel=b.onpointerup=()=>{o.held=false}
      fill(o)
      return o
    })
    list.replaceChildren(canvas,...items.map(o=>o.b))
  }
  function shuffle(){
    if(exit)return
    shuffleAt=age
    for(const o of items)fill(o)
    if(!reduced.matches)list.animate([{opacity:.12},{opacity:1}],{duration:380})
  }
  function open(fall=false){
    if(modal.open)return
    exit=null
    flow.hidden=true
    guideName.textContent=guide()
    pause();dismiss()
    next=voidDeck(artists,year())
    captured=fall
    age=travel=shuffleAt=0
    arrange()
    $('game').classList.add('inVoid')
    modal.style.opacity=0
    modal.showModal()
    modal.focus({preventScroll:true})
    draw(0)
  }
  function eject(artist=null){
    if(!modal.open||exit)return
    input.clear()
    exit={artist,start:performance.now()}
    modal.style.opacity=0
    modal.style.pointerEvents='none'
    if(reduced.matches)escapeFrame(exit.start)
  }
  function close(){
    modal.close()
    modal.style.pointerEvents=''
    $('game').classList.remove('inVoid')
    list.replaceChildren(canvas);items=[];memory=next=null
    after=6
    $('game').focus({preventScroll:true})
  }
  function escapeFrame(now){
    const ms=Math.max(0,now-exit.start)
    const {scale,land,power,done}=jump(reduced.matches?380:ms)
    if(!land)horizon.draw(width,height,Math.min(age,captured?1.27:.84),1,radius*scale)
    else if(modal.open){
      close()
      if(exit.artist)visit(exit.artist)
    }
    if(done){
      flow.hidden=true
      exit=null
    }else vortex.burst(ms,power,scale,travel*8)
  }
  function traces(factor){
    // One bounded surface and one stroke. The tails follow the same
    // curved paths as the heads, with longer exposure under thrust.
    dust.clearRect(0,0,512,512)
    dust.beginPath()
    const exposure=.0018*factor*factor
    for(const [bearing,seed,base] of motes){
      const z=1-((travel*1.7+seed)%1)*.93
      const r=base/z,tail=base/(z+exposure)
      const angle=bearing+.21*travel-.65*z*z
      const previous=angle-exposure*(.13+1.3*z)
      dust.moveTo(256+Math.cos(previous)*tail,256+Math.sin(previous)*tail)
      dust.lineTo(256+Math.cos(angle)*r,256+Math.sin(angle)*r)
    }
    dust.stroke()
  }
  function draw(dt,now){
    if(exit){escapeFrame(now);return}
    const still=reduced.matches
    age+=dt
    const drive=input.read(dt,true)
    const step=still?0:dt*drive.factor/8
    travel+=step
    if(width!==innerWidth||height!==innerHeight)arrange()
    const intro=still?1:smooth((age-(captured?.43:0))/.84)
    if(!settled){
      modal.style.opacity=still?1:smooth((age-(captured?.53:.08))/.61)
      const falling=captured&&!still&&age<.43
      horizon.draw(width,height,age,falling?1-smooth((age-.12)/.31):intro,
        falling?radius*(1.7+age*9):radius*(1+.16*(1-intro)))
      settled=intro===1
    }
    if(boost.hidden!==still)boost.hidden=canvas.hidden=still
    if(boost.ariaPressed!==String(drive.boost))boost.ariaPressed=String(drive.boost)
    if(still)flow.hidden=true
    else{
      vortex.swirl(travel*8,drive.factor,smooth((intro-.81)/.19))
      traces(drive.factor)
    }
    for(const [i,o] of items.entries()){
      const held=o.held||document.activeElement===o.b&&o.b.matches(':focus-visible')
      if(!held){
        o.t+=step
        if(o.t>=1){o.t-=1;fill(o)}
      }
      const {distance,scale,opacity}=still?
        {distance:i%2?.46:.61,scale:1,opacity:1}:passage(o.t)
      // On phones leave a narrow gutter between opposite streams, even
      // when a long title is held near the vanishing point.
      const compact=items.length===4
      const angle=o.bearing-(still?0:compact?.11:.28)*(.5-o.t)
      const ray=Math.cos(angle)
      const x=compact?Math.sign(ray)*.16+ray*distance*.69:ray*distance
      const y=Math.sin(angle)*distance
      const style=o.b.style
      style.transform='translate3d('+x*radius+'px,'+y*radius+'px,0) translate(-50%,-50%) scale('+scale+')'
      style.opacity=held?1:opacity
      const enabled=held||opacity>.3
      if(o.enabled!==enabled){
        o.enabled=enabled
        style.pointerEvents=enabled?'':'none'
        o.b.tabIndex=enabled?0:-1
      }
      if(!memory&&opacity>.62&&o.b.lastElementChild.textContent){
        memory=o
        o.b.lastElementChild.hidden=false
      }
    }
  }
  function flight(dt,drive,speed,blocked){
    if(after>0)after-=dt
    if(blocked||after>0||reduced.matches){dismiss();return}
    if(!portal.visible){
      run=drive.boost&&drive.z<0&&speed>24?run+dt:0
      if(run<3.6)return
      cam.getWorldDirection(forward)
      portal.position.copy(cam.position).addScaledVector(forward,157)
        .add(new Vector3(7,3,0).applyQuaternion(cam.quaternion))
      portal.scale.setScalar(12)
      gate.querySelector('b').textContent=guide()
      portal.visible=true
      horizon.time.value=0
      run=0
    }
    run+=dt
    delta.subVectors(portal.position,cam.position)
    const z=delta.dot(cam.getWorldDirection(forward))
    if(delta.length()<22){open(true);return}
    if(z<2||run>22||delta.length()>245){dismiss();return}
    portal.quaternion.copy(cam.quaternion)
    portal.rotateZ(.184)
    horizon.time.value+=dt*drive.factor
    horizon.alpha.value=smooth(run/.68)
    point.copy(portal.position).project(cam)
    const r=innerHeight*6*cam.projectionMatrix.elements[5]/z
    gate.hidden=false
    gate.style.left=(point.x+1)*innerWidth/2+'px'
    gate.style.top=(1-point.y)*innerHeight/2+'px'
    gate.style.width=gate.style.height=2*r+'px'
    gate.style.opacity=smooth((run-.24)/.42)
  }
  modal.oncancel=e=>{e.preventDefault();eject()}
  modal.onkeydown=e=>{
    e.stopPropagation()
    if(exit){e.preventDefault();return}
    if(e.altKey||e.ctrlKey||e.metaKey)return
    if(e.code.startsWith('Shift')&&!e.repeat)input.press(e.code)
    if(['Escape','Backspace','KeyB','Space'].includes(e.code)){
      e.preventDefault()
      if(!e.repeat)e.code==='Space'?shuffle():eject()
    }
  }
  modal.onwheel=e=>{e.preventDefault();if(Math.abs(e.deltaY)>3&&age-shuffleAt>1.3)shuffle()}
  gate.onclick=()=>open(true)
  $('voidExit').onclick=()=>eject()
  $('voidShuffle').onclick=shuffle
  boost.onpointerdown=e=>{boost.setPointerCapture(e.pointerId);input.press('Boost')}
  boost.onpointerup=boost.onpointercancel=boost.onlostpointercapture=()=>input.release('Boost')
  return {open,eject,draw,flight,dismiss,get active(){return modal.open},get exiting(){return !!exit}}
}
