import {clock} from './ranking.mjs'
import {unmapped} from './outer.mjs'
import {styleGalaxies} from './style-galaxies.mjs'
import {belowRing,mapObstacles} from './map-labels.mjs'
import {coreScale} from './expedition.mjs'
import * as T from 'three'
import palette from './orbit-colors.json'
import {label,proximity} from './context.mjs'
import {random} from './world.mjs'
import {distance,duration} from './listening.mjs'

const $=id=>document.getElementById(id)
const tau=2*Math.PI
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v))
const tint=s=>palette[s.family]||palette.Other
const grey=new T.Color('#b5bdcc').convertLinearToSRGB()
const color=s=>new T.Color(tint(s)).convertLinearToSRGB().lerp(grey,s.count?0:1-s.light)
const fmt=n=>n.toLocaleString('en-US')

// Build a single point field. The first attribute of each style is also
// retained on the CPU for picking. Only the dust (layer -1) can drift.
function fieldGeometry(model){
  const rand=random(22579),pos=[],ink=[],size=[]
  const gauss=()=>rand()+rand()+rand()-1.5
  function dot(x,y,c,alpha,r,layer=0){
    pos.push(x,y,layer)
    ink.push(c.r,c.g,c.b,alpha)
    size.push(r)
  }
  // The unmeasured rim is deliberately separate from the distance bands.
  for(const s of unmapped(model.items)){
    s.tone=s.count?color(s):grey
    if(model.personal&&!s.count)continue
    dot(s.u,s.v,s.tone,s.light*.75,2.2)
    dot(s.u,s.v,s.tone,.07,8)
  }
  const ranks=new Map(model.ranked.map((s,i)=>[s,i]))
  const max=model.ranked[0]?.mass||1
  for(const s of model.placed){
    const rank=ranks.get(s)
    const power=Math.sqrt(s.mass/max)
    // The inner disk holds heard styles. The outer arms use a monotonic
    // compression of Euclidean distance. Angle is solely for composition.
    const r=s.count?(model.personal?.42+.52*Math.sqrt(rank/Math.max(1,ranks.size)):.365*Math.sqrt(rank/Math.max(1,ranks.size)))+.055*rand():
      .37+.705*(1-Math.exp(-5.3*(s.distance??1)))
    const arm=(s.count?rank:s.near?.id??s.id)%4
    const a=arm*tau/4+r*5.25+gauss()*(s.count?.58:.31)+(rand()<.25?rand()*tau:0)
    s.u=r*Math.cos(a)
    s.v=r*Math.sin(a)
    if(model.personal&&rank>=4&&rank<13){
      const orbit=(rank-4)*2.39996+.49
      s.u=.93*Math.cos(orbit);s.v=.87*Math.sin(orbit)
    }
    s.tone=color(s)
    if(model.personal&&!s.count)continue
    s.radius=s.count?2.45+power*7:1.6+1.3*s.light
    if(rank===undefined||rank>=4){
      dot(s.u,s.v,s.tone,s.light,s.radius)
      dot(s.u,s.v,s.tone,s.light*(s.count?.25:.14),s.radius*5)
    }
    // Fine-grained wakes cohere into spiral arms at a distance.
    for(let i=0;i<(s.count?22:5);i++){
      const radius=r+gauss()*.041
      const angle=a+gauss()*.22
      dot(radius*Math.cos(angle),radius*Math.sin(angle),s.tone,s.light*(.09+rand()*.31),.5+rand()*1.23,-1)
    }
    if(rank>=4&&rank<32){
      dot(s.u,s.v,s.tone,.22,65*power+24)
      dot(s.u,s.v,grey,.96,s.radius*.6)
    }
  }
  // A finer layer joins the arms at the nucleus and fades along the same spiral.
  for(let i=0;i<32000;i++){
    const r=rand()**1.25,angle=(i%4)*tau/4+r*5.25+gauss()*.21
    const offset=.014+r*.018
    const c=model.ranked[i%4]?.tone||grey
    dot(r*Math.cos(angle)+gauss()*offset,r*Math.sin(angle)+gauss()*offset,c,(1-r)**2*(.12+rand()*.28),.48+rand()*.78,-1)
  }
  for(const r of [.37,.603,.831,1.022]){
    for(let i=0;i<2600;i++)dot(r*Math.cos(i*tau/2600),r*Math.sin(i*tau/2600),grey,.148-r*.087,1)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('ink',new T.Float32BufferAttribute(ink,4))
  geo.setAttribute('diameter',new T.Float32BufferAttribute(size,1))
  return geo
}

export function makeField(scene,dpr,scan,onOpen){
  const galaxies=styleGalaxies(scene,dpr,scan)
  const uniforms={dpr,alpha:{value:0},screenSize:{value:new T.Vector2()},origin:{value:new T.Vector2()},axes:{value:new T.Vector2()},factor:{value:1},wave:{value:new T.Vector2()},time:{value:0}}
  const pullPoint=new T.Vector4(0,0,0,0)
  uniforms.pull={value:pullPoint}
  function pull(target,strength,dt,still){
    if(!target||still){pullPoint.z=0;return}
    if(!strength&&!pullPoint.z)return
    const k=1-Math.exp(-dt*10)
    if(strength){
      const aim=pullPoint.z?k:1
      pullPoint.x+=(target.s.x-pullPoint.x)*aim
      pullPoint.y+=(target.s.y-pullPoint.y)*aim
      pullPoint.w+=((target.s.galaxyRadius||target.r)-pullPoint.w)*aim
    }
    pullPoint.z+=(strength-pullPoint.z)*k
    if(pullPoint.z<.001)pullPoint.z=0
  }
  const shader=new T.ShaderMaterial({
    uniforms,transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    vertexShader:`
      attribute vec4 ink;
      attribute float diameter;
      uniform vec2 screenSize,origin,axes,wave;
      uniform vec4 pull;
      uniform float dpr,factor,time,alpha;
      varying vec4 tone;
      varying float soft;
      void main(){
        bool bg=position.z>0.;
        vec2 p=bg?position.xy*screenSize:origin+position.xy*axes;
        float drift=0.;
        if(position.z<0. && pull.z>0.){
          vec2 offset=p-pull.xy;
          float phase=fract(time*.46+diameter*7.+position.y*12.);
          float reach=180.+2.*pull.w;
          drift=pull.z*(1.-smoothstep(.0,reach,length(offset)))*sin(phase*3.14159);
          p+=drift*(vec2(-offset.y,offset.x)*.58-offset*.7);
        }
        gl_Position=vec4((p/screenSize*2.-1.)*vec2(1.,-1.),1.,1.);
        float d=wave.x-distance(p,screenSize*.5);
        float fill=bg?0.:wave.y*smoothstep(-12.,12.,d)*(.32+.68*(1.-smoothstep(0.,85.,d)));
        float w=diameter*dpr*(bg?1.:factor)*(1.+fill*.3+drift*1.6);
        gl_PointSize=max(1.,w);
        tone=ink;
        tone.rgb=mix(tone.rgb,vec3(1.),max(fill,.55*drift));
        tone.a*=1.+drift*4.;
        tone.a*=alpha*min(w,1.)*(.92+.08*sin(position.x*98.+position.y*879.+time*.74))*(1.+fill);
        soft=step(7.,diameter);
      }`,
    fragmentShader:`
      varying vec4 tone;
      varying float soft;
      void main(){
        float r=distance(gl_PointCoord,vec2(.5))*2.;
        gl_FragColor=vec4(tone.rgb,tone.a*mix(1.-smoothstep(.2,1.,r),pow(max(0.,1.-r),3.),soft));
      }`
  })
  const cloud=new T.Points(new T.BufferGeometry(),shader)
  cloud.frustumCulled=false
  cloud.visible=false
  scene.add(cloud)
  const root=$('constellation'),tip=$('fieldTip')
  let model,landmarks,w,h,top,end,rx,ry,cx,cy,zoom,goal,dx,dy,pin,hot,dirty=true,labels=[]
  let located,centering=false,projection,planeCenter,visibility,targets=[]
  const state=()=>({zoom,dx,dy,id:located?.id})
  function reset(view){
    zoom=goal=view?.zoom||1;dx=view?.dx||0;dy=view?.dy||0
    hot=pin=null;dirty=true;tip.hidden=true
    located=model.items[view?.id]
    centering=false
  }
  function resize(){
    w=innerWidth;h=innerHeight;top=w<=760?58:h<620?54:83
    end=$('mapHud').getBoundingClientRect().top-10
    if(w<=870&&h>600&&$('game').dataset.scale!=='world')end-=32
    rx=w*.448;ry=Math.max(65,(end-top)*.455)
    cx=w/2;cy=(top+end)/2
    if(model)galaxies.place(model,h>w)
    uniforms.screenSize.value.set(w,h)
    dirty=true
  }
  function prepare(next){
    if(model!==next){
      model=next
      cloud.geometry.dispose()
      cloud.geometry=fieldGeometry(model)
      resize()
      // Prefer musical styles to utility playlists in the initial labels.
      // All entries remain equally accessible by pointer and name.
      const music=/metal|trance|synth|guitar|opera|baroque|chant|jazz|piano|indie|ambient|folk|house|blues|techno|hip hop|rap|pop|soul|rock|punk|country|drill|samba|bollywood|reggaeton|classical/
      const unplayed=model.placed.filter(s=>!s.count)
      landmarks=unplayed.filter(s=>music.test(s.name)&&!s.name.includes(':')).concat(unplayed.filter(s=>!music.test(s.name)||s.name.includes(':')))
    }
  }
  function show(next,view){
    prepare(next)
    reset(view)
    $('mapStats').textContent=fmt(model.heard)+' of '+fmt(model.items.length)+' styles in your history'
    $('mapStatus').textContent=model.personal?'Your universe  /  '+model.period:'All styles  /  '+(100*model.heard/model.items.length).toFixed(1)+'% explored'
    if(model.personal){
      const meter=document.createElement('button')
      meter.id='odometer'
      meter.textContent=distance(model.ms)
      meter.title='Listening distance · Open Stats'
      meter.onclick=()=>$('analytics').click()
      $('mapTitle').replaceChildren(meter)
      const hours=Math.round(model.ms/36e5)
      const span=hours<2?clock(model.ms):fmt(hours)+' hours'
      $('mapStats').textContent=span+' of listening  ·  '+fmt(model.heard)+(model.heard===1?' style':' styles')
      const stats=document.createElement('button')
      stats.id='homeStats'
      stats.textContent='Stats ↗'
      stats.onclick=meter.onclick
      const source=document.createElement('button')
      source.id='homeImport'
      source.textContent=document.body.dataset.source==='demo'?'Demo · Import ↗':'Manage history ↗'
      source.onclick=()=>$('importer').showModal()
      $('mapStats').append(stats,source)
    }
    resize()
  }
  function locate(s){
    if(!s)return
    located=s
    goal=zoom
    centering=true
    tip.hidden=true
    hot=null
  }
  function wheel(delta,x,y){
    centering=false
    pin={x,y}
    goal=clamp(goal*Math.exp(-delta*.0019),1,14)
  }
  function pan(x,y){
    centering=false
    dx+=x;dy+=y;dirty=true
  }
  function hit(x,y,touch=false){
    if(y<top||y>end)return
    for(let i=0;i<4;i++){
      const s=model.ranked[i]
      if(s&&Math.hypot(x-s.x,y-s.y)<=s.galaxyRadius)return s
    }
    for(const {s,r} of labels)if(r&&Math.hypot(x-s.x,y-s.y)<=r+2)return s
    let best=touch?22:11,choice
    for(const s of model.items){
      if(model.personal&&!s.count)continue
      const vx=Math.abs(x-s.x),vy=Math.abs(y-s.y)
      if(vx>best||vy>best)continue
      const d=Math.sqrt(vx*vx+vy*vy)
      if(d<best){best=d;choice=s}
    }
    return choice
  }
  function open(s){
    if(s)onOpen(s)
  }
  function layout(camera,routes){
    const mobile=w<=760
    const {x,y,k}=projection
    for(const s of model.items){
      s.x=x+rx*k*s.u;s.y=y+ry*k*s.v
    }
    const used=[],limit=model.personal?(mobile?6:w<1100?7:9):
      mobile?7:Math.min(14,Math.max(9,Math.floor(w*(end-top)/68000)))
    const featured=model.ranked.slice(0,4)
    const rims=galaxies.footprints(camera,w,h)
    const blocked=model.personal&&mapObstacles([...rims.values()],routes)
    const selected=[]
    const inBounds=s=>s.x>12&&s.x<w-12&&s.y>top+5&&s.y<end-9
    function add(list,max){
      let n=0
      for(const s of list){
        if(model.personal&&!s.count)continue
        if(!inBounds(s)||selected.includes(s)||w<=1100&&s.y<112&&Math.abs(s.x-w/2)<133)continue
        const small=!s.galaxyRadius&&s!==located
        const r=small?(model.personal?clamp((.55+s.radius*.15)*Math.min(rx,ry)*.061,8,24):mobile?9:13):0
        const radius=s.galaxyRadius||r
        const half=Math.min(w*.46,Math.max(s.galaxyRadius?mobile?56:69:0,10+label(s.name).length*(mobile?3.6:s.count?5.4:4.15)))
        const x=clamp(s.x,half+8,w-half-8),y=belowRing(rims.get(s),x,half,s.y+radius)
        const height=s.galaxyRadius?(mobile?43:53):32
        if(small){
          const cy=s.y+height/2,hh=r+height/2
          if(s.y-r<top+8||blocked&&blocked(x,cy,half+9,hh+9))continue
          if(used.some(b=>b.r&&Math.hypot(x-b.x,y-b.y)<Math.min(ry*.62,rx*.36)))continue
          if(used.some(b=>Math.abs(x-b.x)<b.half+half+20&&Math.abs(cy-b.y-b.height/2)<hh+b.height/2+24))continue
          if(featured.some(a=>Math.hypot(s.x-a.x,s.y-a.y)<a.galaxyRadius+r+32))continue
        }
        if((s!==located&&(half>w*.23||Math.abs(x-s.x)>Math.min(18,half*.45)))||y+height>end||used.some(b=>Math.abs(x-b.x)<b.half+half+8&&Math.abs(y-b.y)<Math.max(height,b.height)+12))continue
        if(s!==located&&featured.some(a=>a!==s&&Math.hypot(Math.max(0,Math.abs(a.x-x)-half),Math.max(0,Math.abs(a.y-y-height/2)-height/2))<a.galaxyRadius+18))continue
        used.push({x,y,half,height,r});selected.push(s)
        if(++n===max||selected.length>=limit)break
      }
    }
    if(located)add([located],1)
    add(featured,4)
    if(model.personal){
      if(selected.length<limit)add(model.ranked.slice(4),limit-selected.length)
    }else{
      if(selected.length<limit)add(model.items.filter(s=>!s.pos&&!s.count&&/jazz|folk|metal|techno|pop|funk|blues|soul|ambient/.test(s.name)),1)
      for(const band of ['Distant','Further out','Close to your taste']){
        if(selected.length>=limit)break
        add(landmarks.filter(s=>proximity(s)===band),mobile?1:Math.ceil((limit-5)/3))
      }
      if(selected.length<limit)add(model.placed,limit-selected.length)
    }
    // Retain keyboard focus while panning or resizing when possible.
    if(labels.length!==selected.length||selected.some((s,i)=>s!==labels[i]?.s)){
      labels=selected.map(s=>{
        const b=document.createElement('button')
        b.textContent=label(s.name)
        b.className=s.count?'familiar':'beyond'
        if(s.galaxyRadius)b.dataset.plays=model.personal?distance(duration(s,model.year)):fmt(s.count)+(s.count===1?' play':' plays')
        b.dataset.point=s.id
        b.title=proximity(s)+(s.near?' · near '+label(s.near.name):'')
        b.setAttribute('aria-label',label(s.name)+' · '+(b.dataset.plays||proximity(s)))
        b.style.setProperty('--tone','#'+s.tone.getHexString())
        b.style.setProperty('--light',s.count?1:.53+.6*s.light)
        b.onclick=()=>open(s)
        return {s,b}
      })
      root.replaceChildren(...labels.map(x=>x.b))
    }
    labels.forEach(({s,b},i)=>{
      labels[i].r=used[i].r
      b.classList.toggle('satellite',!!used[i].r)
      b.classList.toggle('located',s===located)
      b.style.left=used[i].x+'px';b.style.top=used[i].y+'px'
      b.style.setProperty('--offset',(s.x-used[i].x)+'px')
    })
    // Large galaxies stay visible even when their captions have no room.
    // Smaller galaxies only exist when their captions fit.
    if(model.personal){
      targets=featured.filter(s=>s.x+s.galaxyRadius>0&&s.x-s.galaxyRadius<w&&
        s.y+s.galaxyRadius>top&&s.y-s.galaxyRadius<end)
        .map(s=>labels.find(t=>t.s===s)||{s}).concat(labels.filter(t=>t.r))
      // Cut both the listening routes and the flight path around captions.
      let cut='M0 0H'+w+'V'+h+'H0Z'
      for(const {x,y,half,height} of used){
        cut+='M'+(x-half-4)+' '+y+'h'+(2*half+8)+'v'+(height+2)+'h-'+(2*half+8)+'Z'
      }
      $('listeningPaths').style.clipPath=$('launchAim').style.clipPath='path(evenodd,"'+cut+'")'
    }
    $('resetField').hidden=!located&&Math.abs(dx)+Math.abs(dy)<2&&zoom===1
    dirty=false
  }
  // Keep the selected style on a continuous path to the primary artist.
  // Reproject its neighbours into the artist frame while the camera closes in.
  function approach(camera,focal,target,{source},t,time,dt,still){
    const endScale=focal/(camera.position.z-target.z)
    const scale=endScale*(.18+.82*t)
    const x=(cx+dx+rx*source.u*zoom)*(1-t)+(cx+(target.x-camera.position.x)*endScale)*t
    const y=(cy+dy+ry*source.v*zoom)*(1-t)+(h/2-(target.y-camera.position.y)*endScale)*t
    camera.position.set(target.x+(cx-x)/scale,target.y+(y-h/2)/scale,target.z+focal/scale)
    const k=zoom*(1+4.6*t)
    const view={x:x-rx*source.u*k,y:y-ry*source.v*k,k,source,arrival:t,scale,camera:camera.position,z:target.z}
    galaxies.draw(model,view,rx,ry,0,clamp(1.42-2*t,0,1),time,dt,still,null)
    cloud.visible=true
    uniforms.origin.value.set(view.x,view.y)
    uniforms.axes.value.set(rx*k,ry*k)
    uniforms.factor.value=Math.min(1.7,k**.32)
    uniforms.alpha.value=clamp(Math.sqrt(rx*ry)*k/630,.28,.84)*(1-t)
    uniforms.time.value=time
    uniforms.wave.value.set(0,0)
  }
  function project(camera,depth,focal,center,trip,dt,still,time,pointer){
    const amount=clamp(-depth,0,1)
    cloud.visible=amount>0
    if(!cloud.visible){galaxies.draw(null);return}
    if(!Number.isFinite(zoom))reset()
    if(centering){
      const k=still?1:1-Math.exp(-dt*12)
      const aim=w<=760?2.45:2.1
      zoom+=(aim-zoom)*k
      const x=-rx*located.u*aim,y=-ry*located.v*aim
      dx+=(x-dx)*k;dy+=(y-dy)*k
      if(Math.abs(x-dx)+Math.abs(y-dy)+Math.abs(zoom-aim)<.2){
        dx=x;dy=y;zoom=aim;centering=false
      }
      goal=zoom;dirty=true
    }
    if(goal!==zoom){
      const next=still||Math.abs(goal-zoom)<.001?goal:zoom+(goal-zoom)*(1-Math.exp(-dt*13))
      const q=next/zoom
      dx=(pin.x-cx)*(1-q)+dx*q;dy=(pin.y-cy)*(1-q)+dy*q
      zoom=next
      if(zoom===1)dx=dy=0
      dirty=true
    }
    const margin=located?zoom*1.1:zoom-.72
    dx=clamp(dx,-rx*margin,rx*margin)
    dy=clamp(dy,-ry*margin,ry*margin)
    const k=coreScale**(amount-1)
    const blend=clamp((amount-.36)/.64,0,1)
    // The same plane projection drives the WebGL cloud, atlas camera, galaxy
    // anchors and pointer coordinates. No switch of scene or camera at zero.
    const base={x:cx+dx*blend,y:(h/2-center)*(1-amount)+cy*amount+dy*blend,k:k*(1+(zoom-1)*blend)}
    const view=trip.project(base,{w,h,rx,ry,cx,cy,center,focal})
    const show=clamp((amount-.43)/.57,0,1)*clamp(1-trip.progress*3,0,1)
    planeCenter=center
    visibility=show*show*(3-2*show)
    galaxies.draw(model,view,rx,ry,center,visibility,time,dt,still,pointer)
    if(!projection||projection.x!==view.x||projection.y!==view.y||projection.k!==view.k)dirty=true
    projection=view
    const f=view.k*coreScale
    camera.position.set((cx-view.x)/f,center+(view.y-h/2)/f,focal/f)
    uniforms.origin.value.set(view.x,view.y)
    uniforms.axes.value.set(rx*view.k,ry*view.k)
    uniforms.factor.value=Math.min(1.7,view.k**.32)
    const density=clamp(Math.sqrt(rx*ry)*view.k/630,.28,.84)
    uniforms.alpha.value=density*clamp(amount*1.7,0,1)*(1-.97*clamp(trip.progress*1.25,0,1))
    root.style.opacity=clamp((amount-.39)*4,0,1)*(1-clamp(trip.progress*3,0,1))
    root.hidden=trip.progress>.34
  }
  function draw(time,mouse,drag,active,camera,routes){
    if(dirty&&active)layout(camera,routes)
    uniforms.time.value=time
    uniforms.wave.value.set(scan.wave?.radius||0,scan.wave?.alpha||0)
    if(!active){tip.hidden=true;hot=null;return}
    if(visibility>.01)galaxies.satellites(labels,projection.k*coreScale/visibility,planeCenter,rx,ry)
    const s=!drag&&mouse&&hit(mouse.x,mouse.y)
    $('sky').style.cursor=s?'pointer':'grab'
    if(s!==hot){
      hot=s;tip.hidden=!s||!!s.galaxyRadius||labels.some(l=>l.s===s&&l.r)
      if(s){
        tip.firstElementChild.textContent=label(s.name)
        tip.lastElementChild.textContent=s.count?fmt(s.count)+' plays':proximity(s)+(s.near?' · near '+label(s.near.name):'')
      }
    }
    if(s){
      tip.style.left=clamp(s.x+16,8,w-tip.offsetWidth-8)+'px'
      tip.style.top=Math.max(top,s.y-tip.offsetHeight-12)+'px'
    }
    for(const {b,s} of labels)b.classList.toggle('scanHit',scan.reached(s))

  }
  function target(x,y){
    const named=labels.find(({b})=>{
      const r=b.getBoundingClientRect()
      return x>=r.left&&x<=r.right&&y>=r.top-15&&y<=r.bottom
    })
    if(named)return named.s
    if(located&&Math.hypot(x-located.x,y-located.y)<32)return located.count&&located.pos?null:located
    const p=hit(x,y,true)
    return p&&(!p.count||p.galaxyRadius)?p:null
  }
  return {show,prepare,project,approach,target,locate,resize,pan,wheel,draw,state,reset,pull,
    get targets(){return targets},
    get ready(){return zoom===1&&goal===1&&!centering&&!located},
    inside(x,y){return x>=0&&x<w&&y>=top&&y<=end},
    get moving(){return centering||zoom!==goal},tap:(x,y)=>open(hit(x,y,true))}
}
