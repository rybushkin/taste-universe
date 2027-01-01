import {random} from './world.mjs'

const tau=Math.PI*2
const unit=x=>Math.max(0,Math.min(1,x))

// Radius in horizon units. Angular speed rises as a star falls inward.
// Keep the clock continuous when the throttle changes.
export function infall(t,span){
  return {r:1+span*(1-t)*(1-.55*t),angle:1.04*t+1.86*t**3,
    light:unit(t*7)*unit((1-t)*28)*(.52+.48*t)}
}

// The scene becomes interactive again at the crest of the burst.
export function jump(ms){
  const approach=unit(ms/145)
  return {scale:1/(1-.89*approach**1.65),land:ms>=145,
    power:unit(ms/105)**.8*unit((380-ms)/235)**1.7,done:ms>=380}
}

// Bake a translucent, tapered bundle of filaments once. Two shells shear
// past each other without re-rendering the underlying lensed disk.
function filament(){
  const sheet=document.createElement('canvas'),s=sheet.getContext('2d')
  sheet.width=sheet.height=1024
  const rand=random(651)
  s.setTransform(374,0,0,374,512,512)
  s.globalCompositeOperation='lighter'
  s.strokeStyle='#fff'
  for(let i=0;i<620;i++){
    const spread=rand()**2,phase=(rand()-.5)*1.3
    const span=1.1+rand()*2.2
    s.lineWidth=i%5===0?.002:.009+.041*spread
    s.globalAlpha=i%5===0?.056:.006
    s.beginPath()
    for(let j=0;j<=84;j++){
      const t=j/84,a=phase-span*t
      const r=1.002+.046*spread+(.12+.26*spread)*t*t+.003*Math.sin(a*6+phase*2)
      s.lineTo(r*Math.cos(a),r*Math.sin(a))
    }
    s.stroke()
  }
  const fade=s.createRadialGradient(0,0,1.15,0,0,1.35)
  fade.addColorStop(0,'white');fade.addColorStop(1,'transparent')
  s.globalCompositeOperation='destination-in'
  s.globalAlpha=1
  s.fillStyle=fade
  s.fillRect(-1.4,-1.4,2.8,2.8)
  return sheet
}

// Draw a streak with a sharp leading edge and a halo, then project it
// along each star's path. No per-star gradients or blur passes.
function streak(){
  const sprite=document.createElement('canvas'),s=sprite.getContext('2d')
  sprite.width=256;sprite.height=32
  const g=s.createLinearGradient(0,0,256,0)
  for(const [x,a] of [[0,0],[.28,.18],[.76,.7],[.978,1],[1,0]]){
    g.addColorStop(x,'rgba(255,255,255,'+a+')')
  }
  s.fillStyle=g
  for(const [w,a] of [[16,.055],[9,.13],[4,.3],[1.6,1]]){
    s.globalAlpha=a
    s.beginPath();s.moveTo(0,16);s.lineTo(256,16-w);s.lineTo(256,16+w);s.fill()
  }
  return sprite
}

export function makeVortex(canvas){
  const ctx=canvas.getContext('2d'),rand=random(65)
  const stars=Array.from({length:196},(_,i)=>({
    seed:rand(),phase:i*2.4,span:.66+rand()*1.58,period:7+rand()*8,
    size:.54+rand()**3*1.25
  }))
  const rays=Array.from({length:460},(_,i)=>({
    a:i*2.4,offset:rand(),speed:.56+rand(),size:rand()**3
  }))
  let sheet,ray,radius,diagonal,width,height
  function resize(w,h,r){
    width=w;height=h;radius=r;diagonal=Math.hypot(w,h)/2
    const dpr=Math.min(devicePixelRatio,2,Math.sqrt(2350000/(w*h)))
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)
    ctx.setTransform(dpr,0,0,dpr,canvas.width/2,canvas.height/2)
    ctx.lineCap='round'
    ctx.strokeStyle=ctx.fillStyle='#fff'
    ctx.globalCompositeOperation='lighter'
  }
  function begin(){
    if(canvas.hidden)canvas.hidden=false
    ctx.clearRect(-width/2,-height/2,width,height)
  }
  function glow(angle,scale,opacity){
    const half=512/374*radius*scale
    ctx.save()
    ctx.rotate(angle)
    ctx.globalAlpha=opacity
    ctx.drawImage(sheet,-half,-half,half*2,half*2)
    ctx.restore()
  }
  function swirl(seconds,factor,opacity){
    begin()
    if(opacity<=0)return
    sheet??=filament()
    glow(.71+.19*seconds,1,opacity*.84)
    glow(4.08+.31*seconds,.995,opacity*.49)
    const exposure=.018*factor**1.5
    for(const star of stars){
      const {seed,phase,span,period,size}=star
      const t=(seed+seconds/period)%1
      const head=infall(t,span),r=head.r*radius
      const a=phase+head.angle,x=r*Math.cos(a),y=r*Math.sin(a)
      if(Math.abs(x)>width/2+72||Math.abs(y)>height/2+72)continue
      const light=opacity*head.light*Math.min(1,size)
      const tail=infall(Math.max(0,t-exposure/period),span)
      const b=phase+tail.angle,back=tail.r*radius
      const bend=(r+back)*.5/Math.cos((a-b)*.5)
      ctx.globalAlpha=light*.63
      ctx.lineWidth=size*.81
      ctx.beginPath()
      ctx.moveTo(back*Math.cos(b),back*Math.sin(b))
      ctx.quadraticCurveTo(bend*Math.cos((a+b)/2),bend*Math.sin((a+b)/2),x,y)
      ctx.stroke()
      ctx.globalAlpha=light
      ctx.beginPath();ctx.arc(x,y,size*.8,0,tau);ctx.fill()
      if(size>1.3){
        ctx.globalAlpha=.13*light
        ctx.beginPath();ctx.arc(x,y,size*2.2,0,tau);ctx.fill()
      }
    }
  }
  function burst(ms,power,scale,seconds){
    begin()
    if(sheet&&ms<84)glow(.71+.19*seconds,scale,.84*(1-ms/84))
    ray??=streak()
    // Project rays from different depths. The tails stretch at the
    // crossing and leave the centre clear as the destination appears.
    const t=ms/380
    const spread=radius*(.18+power*1.55)
    const flash=ctx.createRadialGradient(0,0,0,0,0,spread)
    flash.addColorStop(0,'#fff')
    flash.addColorStop(.08,'#ffffffbe')
    flash.addColorStop(.23,'#ffffff4d')
    flash.addColorStop(.56,'#ffffff17')
    flash.addColorStop(1,'#ffffff00')
    ctx.globalAlpha=power*unit((245-ms)/104)
    ctx.fillStyle=flash
    ctx.fillRect(-spread,-spread,spread*2,spread*2)
    ctx.fillStyle='#fff'
    for(const {a,offset,speed,size} of rays){
      const z=offset+speed*t
      const end=(.05+z*z)*diagonal
      const start=end*(1-(.65+.33*size)*power)
      if(start>diagonal)continue
      const half=3+size*10
      ctx.save()
      ctx.rotate(a)
      ctx.globalAlpha=power*(.48+.52*size)
      ctx.drawImage(ray,start,-half,end-start,half*2)
      ctx.restore()
    }
  }
  return {resize,swirl,burst}
}
