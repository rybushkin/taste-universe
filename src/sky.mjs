import * as T from 'three'
import {makeHorizon} from './horizon.mjs'
import {makeStreaks} from './streaks.mjs'
import colors from './orbit-colors.json' with {type:'json'}
import {V,random} from './world.mjs'
// The custom shaders write display RGB, just like the orbital bands.
const palette=new Map(Object.entries(colors).map(([name,hex])=>[name,new T.Color(hex).convertLinearToSRGB()]))
const neutral=new T.Color(1,1,1)
export function planetLight(artist,genre=artist.family){
  return artist.plays&&!artist.dormant?palette.get(genre)||palette.get('Unknown'):neutral
}
const tau=2*Math.PI
const rand=random(87)
const normal=()=>rand()+rand()+rand()+rand()-2
function geometry(points){
  return new T.BufferGeometry().setFromPoints(points)
}
function cloud(coords,detail,dpr){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(coords,3))
  g.setAttribute('star',new T.Float32BufferAttribute(detail,2))
  const material=new T.ShaderMaterial({
    uniforms:{dpr,now:{value:0},tint:{value:new T.Color(0xffffff)}},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      attribute vec2 star;
      uniform float dpr,now;
      varying float glow;
      void main(){
        vec4 mv=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mv;
        float px=star.x*dpr;
        gl_PointSize=max(px,1.);
        glow=star.y*min(1.,px)*(.92+.08*sin(position.x*73.+now));
      }`,
    fragmentShader:`
      varying float glow;
      uniform vec3 tint;
      void main(){
        float d=distance(gl_PointCoord,vec2(.5))*2.;
        gl_FragColor=vec4(tint,glow*(1.-smoothstep(.15,1.,d)));
      }`
  })
  const obj=new T.Points(g,material);obj.frustumCulled=false
  return obj
}
function stars(dpr){
  const xyz=[],tone=[]
  for(let i=0;i<123000;i++){
    const a=rand()*tau
    const y=i<45000?rand()*2-1:Math.max(-1,Math.min(1,normal()*(.031+rand()*.26)+.06*Math.sin(7*a)))
    const r=Math.sqrt(1-y*y)
    xyz.push(900*r*Math.sin(a),900*y,900*r*Math.cos(a))
    const b=rand()**8
    tone.push(.64+b*1.7,(i<45000?.28:.12)+b*(i<45000?.62:.32))
    if(i<45000&&b>.96){xyz.push(...xyz.slice(-3));tone.push(8,.09)}
  }
  const sky=cloud(xyz,tone,dpr)
  sky.rotation.z=-.42
  return sky
}
function grainTexture(){
  // Pack the next slice in green so the seamless surface still costs just
  // one filtered sample per octave. Red stays unchanged for the horizon.
  const data=new Uint8Array(256*256*2)
  for(let i=0;i<data.length;i+=2)data[i]=rand()*255
  for(let y=0;y<256;y++)for(let x=0;x<256;x++){
    data[2*(y*256+x)+1]=data[2*(((y+17)%256)*256+(x+37)%256)]
  }
  const tex=new T.DataTexture(data,256,256,T.RGFormat)
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearFilter
  tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.needsUpdate=true
  return tex
}
const planetVertex=`
  uniform float flatten;
  varying vec3 local;
  varying vec3 n;
  varying vec3 eye;
  void main(){
    local=position;
    n=normalMatrix*normal;
    vec4 pos=modelViewMatrix*vec4(position,1.);
    // On the map, project each globe about its own optical axis.
    // The correction fades as the camera moves into free flight.
    vec3 center=modelViewMatrix[3].xyz;
    vec2 shift=flatten*center.xy/min(-.0001,center.z);
    pos.xy+=(pos.z-center.z)*shift;
    eye=-vec3(pos.xy-pos.z*shift,pos.z);
    gl_Position=projectionMatrix*pos;
  }`
const planetFragment=`
  varying vec3 local,n,eye;
  uniform sampler2D grain;
  uniform float seed,dead,drift,fill,heard,emphasis,attention;
  uniform vec3 wave,planetTint;
  float noise(vec2 p){return texture2D(grain,(p+.5)/256.).r;}
  // Sample adjacent slices of the same tiled grain in object space.
  // A sphere has no longitude seam or pinched pole in this domain.
  float rockNoise(vec3 p){
    vec2 stepZ=vec2(37.,17.);
    vec2 q=p.xy+floor(p.z)*stepZ;
    float z=fract(p.z);
    vec2 slices=texture2D(grain,(q+.5)/256.).rg;
    return mix(slices.r,slices.g,z*z*(3.-2.*z));
  }
  void main(){
    vec3 N=normalize(n),look=normalize(eye);
    float v=max(dot(N,look),0.);
    vec3 P=normalize(local);
    vec3 p=P*5.2+vec3(mod(seed*9.1,256.)+drift,mod(seed*.312,256.),mod(seed,71.));
    float f=rockNoise(p*.57);
    p+=f*.78;
    float c=rockNoise(p*2.)*.46+rockNoise(p*6.)*.29+rockNoise(p*24.)*.16+rockNoise(p*64.)*.09;
    float flecks=rockNoise(p*176.);
    float dust=noise(gl_FragCoord.xy);
    vec3 right=normalize(vec3(look.z,0.,-look.x));
    vec3 up=cross(look,right);
    float tilt=sin(seed*123.)*.53;
    vec3 sun=normalize(-right*(.72-tilt)+up*(.68+tilt)+look*(.04+tilt*.46));
    float light=dot(N,sun);
    float L=smoothstep(-.28,.8,light+c*.2-.1);
    float rock=.033+L*(.155+smoothstep(.24,.83,c)*.66)+(.025+L*.11)*(flecks-.5);
    float rim=pow(1.-v,3.)*(.25+.75*L);
    float a=rock+rim*.94;
    a+=((dust-.5)*.16+(.5-fract(gl_FragCoord.y*.5))*.064)*smoothstep(.0,.32,a);
    float limb=pow(1.-v,2.4);
    vec3 neutralRock=vec3(.045+.52*a+.09*limb);
    vec3 lit=a*mix(planetTint,vec3(1.),.19+.45*smoothstep(.55,1.15,a));
    lit+=planetTint*(.085*L+.045*(1.-v)+limb*(.55+.48*emphasis));
    vec3 surface=mix(neutralRock,lit,heard);
    surface=mix(surface,vec3(.084+.13*L+.24*rim),dead);
    surface+=attention*mix(planetTint,vec3(1.),.3)*(.095+.14*L+.44*limb);
    float radius=distance(gl_FragCoord.xy,wave.xy);
    float edge=fill*(1.-smoothstep(wave.z-12.,wave.z,radius));
    float result=.76+.14*v+.055*(c-.5);
    vec3 reveal=mix(vec3(.48+.19*v+.08*c),mix(vec3(result),planetTint,.28),heard);
    gl_FragColor=vec4(mix(surface,reveal,edge),1.);
  }`
const lanes=[1.36,1.83,2.29,2.76]
function ringSystem(dpr,sphere,grain,particles=34500){
  const ring=new T.Group(),dust=[],style=[]
  for(let i=0;i<particles;i++){
    const theta=rand()*tau
    const band=rand()
    const r=band<.61?1.6+normal()*.19:band<.87?2.03+normal()*.078:2.48+normal()*.2
    dust.push(r*Math.cos(theta),normal()*.025,r*Math.sin(theta))
    style.push(.64+rand()**3*1.52,.13+rand()**2*.79)
  }
  const belt=cloud(dust,style,dpr);ring.add(belt)
  // One annulus for the four trajectories and the translucent dust between
  // them. Derivatives keep the thin cores legible as the camera tilts.
  const tint={value:new T.Color()},attention={value:0}
  const disk=new T.Mesh(new T.RingGeometry(1.13,2.97,320),new T.ShaderMaterial({
    uniforms:{tint,dpr,attention,lanes:{value:new T.Vector4(...lanes)}},
    side:T.DoubleSide,transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    vertexShader:`
      varying vec2 plane;
      void main(){
        plane=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 plane;
      uniform vec3 tint;
      uniform vec4 lanes;
      uniform float dpr,attention;
      float band(float r,float center,float width){
        float d=(r-center)/width;
        return exp(-d*d);
      }
      void main(){
        float r=length(plane);
        float px=max(.0004,fwidth(r)*dpr);
        vec4 dist=abs(vec4(r)-lanes);
        vec4 line=1.-smoothstep(vec4(.1*px),vec4(1.02*px),dist);
        float core=dot(line,vec4(.47,.59,.78,.49));
        float haze=.095*band(r,1.6,.21)+.13*band(r,2.03,.095)+.042*band(r,2.48,.21);
        float edge=dot(exp(-dist*36.),vec4(.055,.105,.15,.07));
        float alpha=(core+edge+haze)*(1.-smoothstep(.07,.38,px));
        float azimuth=atan(plane.y,plane.x);
        alpha*=.83+.58*pow(.5+.5*cos(azimuth*3.+r*5.),4.);
        gl_FragColor=vec4(mix(tint,vec3(1.),core*.22+attention*.18),alpha*(1.+attention*.58));
      }`
  }))
  disk.rotation.x=Math.PI/2
  ring.add(disk)
  const moons=Array.from({length:4},(_,i)=>{
    const mesh=new T.Mesh(sphere,material(grain))
    mesh.material.uniforms.seed.value=i+33
    mesh.scale.setScalar([.084,.055,.039,.025][i]);ring.add(mesh)
    return mesh
  })
  const specks=new T.BufferGeometry()
  const tracks=new T.Points(specks,new T.PointsMaterial({color:0xffffff,size:.044,opacity:.95,transparent:true,depthWrite:false}))
  ring.add(tracks)
  const rot=new T.Euler(.34,0,.32,'ZXY')
  ring.rotation.copy(rot)
  const rest=new T.Quaternion()
  let baseAngle=0,incline=.34,pose,spin={angle:0,boost:0}
  function setup(a,genre=a.family,shot){
    pose=shot
    spin=pose?.spin||{angle:0,boost:0};attention.value=0
    // Custom star and disk shaders output display RGB, while PointsMaterial
    // for the recordings performs its own linear-to-display conversion.
    const color=new T.Color(colors[genre]||colors.Unknown)
    tracks.material.color.copy(color).lerp(new T.Color(0xffffff),.46)
    tint.value.copy(color).convertLinearToSRGB()
    belt.material.uniforms.tint.value.copy(tint.value).lerp(new T.Color(0xffffff),.17)
    ring.position.copy(a.p)
    baseAngle=pose?.bank??(a.id===0?.32:Math.sin(a.id*82)*.57)
    incline=pose?.incline??.34
    ring.rotation.set(incline,0,baseAngle,'ZXY')
    rest.copy(ring.quaternion).invert()
    const points=[]
    for(let i=0;i<a.tracks.length;i++){
      const t=a.tracks[i],phi=i*2.39996
      const r=1.38+1.24*Math.sqrt(t.n/a.tracks[0].n)
      points.push(V(Math.cos(phi)*r,0,Math.sin(phi)*r))
    }
    tracks.geometry.dispose()
    tracks.geometry=geometry(points)
    tracks.visible=points.length>0
    const albums=new Map()
    for(const t of a.tracks) albums.set(t.album,(albums.get(t.album)||0)+t.n)
    a.albums=[...albums].sort((a,b)=>b[1]-a[1]).slice(0,4)
    moons.forEach((m,i)=>{m.visible=i<a.albums.length;m.userData.album=a.albums[i]})
  }
  // The planet and its inclined orbital plane share the same accumulated
  // rotation. The pointer changes velocity only, never the angle itself.
  function react(body,over,dt,still){
    spin=advanceRotation(spin,over,dt,still)
    attention.value=body.material.uniforms.attention.value=spin.boost
    if(pose)pose.spin=spin
    ring.rotation.set(incline,spin.angle,baseAngle+(pose?.fixedBank?0:spin.angle*.27),'ZXY')
    body.quaternion.copy(ring.quaternion).multiply(rest)
    if(pose)body.rotateY(pose.face)
    if(spin.boost>.01)body.children[0].visible=true
  }
  function update(time,a,sceneScale=1){
    tracks.material.size=.044*sceneScale
    ring.scale.setScalar(a.r)
    belt.rotation.y=spin.angle*.17
    tracks.rotation.y=spin.angle*.08
    moons.forEach((m,i)=>{
      const phi=[3.78,-.53,.81,4.2][i]-spin.angle*[.03,.22,.46,.12][i]
      const r=lanes[[3,2,0,1][i]]
      m.position.set(r*Math.cos(phi),0,r*Math.sin(phi))
    })
  }
  return {ring,belt,moons,setup,react,update}
}
export function advanceRotation({angle,boost},over,dt,still){
  const target=over?1:0
  if(still)return {angle,boost:target}
  const rate=over?5:3.6
  const next=target+(boost-target)*Math.exp(-dt*rate)
  const integrated=target*dt+(boost-next)/rate
  return {angle:angle+.044*dt+.38*integrated,boost:next}
}
function material(grain){
  return new T.ShaderMaterial({
    vertexShader:planetVertex,fragmentShader:planetFragment,
    uniforms:{grain:{value:grain},seed:{value:0},wave:{value:V()},fill:{value:0},planetTint:{value:neutral},heard:{value:1},emphasis:{value:0},attention:{value:0},dead:{value:0},drift:{value:0},flatten:{value:0}}
  })
}
// A thin back-facing shell is occluded by the planet itself. Its light
// follows the true silhouette at oblique angles and through camera zooms.
function planetBody(geometry,grain){
  const body=new T.Mesh(geometry,material(grain))
  const halo=new T.Mesh(geometry,new T.ShaderMaterial({
    uniforms:body.material.uniforms,vertexShader:planetVertex,
    side:T.BackSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    fragmentShader:`
      varying vec3 n,eye;
      uniform vec3 planetTint;
      uniform float emphasis,attention;
      void main(){
        vec3 N=normalize(n);
        float edge=abs(dot(N,normalize(eye)));
        float haze=pow(clamp(edge/.49,0.,1.),5.);
        float sun=.45+.55*max(0.,dot(N,normalize(vec3(-.75,.65,0.))));
        gl_FragColor=vec4(planetTint,haze*(sun*(.23+.22*emphasis)+attention*.68));
      }`
  }))
  halo.scale.setScalar(1.145)
  body.add(halo)
  return body
}
export function illuminate(body,artist,genre,emphasis,locked=false){
  const u=body.material.uniforms
  u.planetTint.value=planetLight(artist,genre)
  u.heard.value=artist.plays&&!artist.dormant?1:0
  body.rotation.set(0,0,0)
  u.attention.value=0
  u.emphasis.value=emphasis
  u.dead.value=locked?1:0
  body.children[0].visible=!!u.heard.value
}
function motionDust(){
  const pts=Array.from({length:6800},()=>V(rand()*100,rand()*100,rand()*100))
  const positions=new T.BufferAttribute(new Float32Array(pts.length*6),3)
  const cloud=new T.LineSegments(new T.BufferGeometry().setAttribute('position',positions),
    new T.LineBasicMaterial({color:0xffffff,transparent:true,opacity:.26,depthWrite:false}))
  cloud.frustumCulled=false
  const wrap=(v,p)=>v-100*Math.round((v-p)/100)
  function update(pos,vel,still){
    cloud.visible=!still && vel.lengthSq()>.00001
    if(!cloud.visible)return
    for(let i=0;i<pts.length;i++){
      const p=pts[i],x=wrap(p.x,pos.x),y=wrap(p.y,pos.y),z=wrap(p.z,pos.z)
      const mag=Math.min(1,((x-pos.x)**2+(y-pos.y)**2+(z-pos.z)**2)/20)
      positions.setXYZ(i*2,x,y,z)
      positions.setXYZ(i*2+1,x+vel.x*mag,y+vel.y*mag,z+vel.z*mag)
    }
    positions.needsUpdate=true
  }
  return {cloud,update}
}
export function makeSky(canvas,artists,cam){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})
  const dpr={value:1},scene=new T.Scene(),sky=stars(dpr),grain=grainTexture()
  scene.background=new T.Color(0x030303)
  const background=sky.clone(),streaks=makeStreaks(sky,background)
  const sphere=new T.SphereGeometry(1,80,56)
  const smallSphere=new T.SphereGeometry(1,24,16)
  const moons=ringSystem(dpr,sphere,grain),dust=motionDust()
  const pinpoints=cloud(artists.flatMap(a=>a.p.toArray()),artists.flatMap(a=>[1.1+Math.log1p(a.plays)*.27,a.hidden?0:.46]),dpr)
  scene.add(sky,moons.ring,pinpoints,dust.cloud)
  const meshes=Array.from({length:48},(_,i)=>{
    const m=planetBody(i<10?sphere:smallSphere,grain)
    scene.add(m);return m
  })
  let selected,selectedGenre
  const prevPos=cam.position.clone(),vel=V()
  function focus(a,genre,shot){
    selected=a;selectedGenre=genre;moons.setup(a,genre,shot)
  }
  function resize(w,h){
    dpr.value=Math.min(window.devicePixelRatio,1.8,Math.sqrt(4200000/(w*h)))
    streaks.resize(h)
    renderer.setPixelRatio(dpr.value);renderer.setSize(w,h,false)
  }
  function artistBody(small=false){return planetBody(small?smallSphere:sphere,grain)}
  function render(frame,time,dt,scan,still,open,results,over=false,factor=1){
    vel.subVectors(cam.position,prevPos).divideScalar(Math.max(.008,dt))
    prevPos.copy(cam.position)
    streaks.update(vel,factor,dt,still)
    dust.update(cam.position,vel.multiplyScalar(.016).clampLength(0,1.9),still)
    sky.position.copy(cam.position);sky.material.uniforms.now.value=time
    for(const [i,m] of meshes.entries()){
      const a=frame[i];m.visible=!!a
      if(!a)continue
      m.position.copy(a.p);m.scale.setScalar(a.drawR)
      const u=m.material.uniforms
      u.seed.value=a.id%81;u.drift.value=time*.026
      const locked=a.guest?a.id<0:a.hidden&&!open.has(a.id)
      illuminate(m,a,a===selected?selectedGenre:a.family,Number(a===selected),locked)
      if(a===selected)moons.react(m,over,dt,still)
      if(a.screen.r<7)m.children[0].visible=false
      scan.fill(m,dpr.value,results.has(a))
    }
    moons.ring.visible=selected.screen.r>16 && !selected.dormant && !selected.hidden
    if(moons.ring.visible)moons.update(time,selected)
    renderer.render(scene,cam)
  }
  const visitor=()=>({body:artistBody(),orbit:ringSystem({value:1},sphere,grain)})
  const styleRing=count=>ringSystem(dpr,sphere,grain,count)
  return {render,resize,focus,visitor,horizon:makeHorizon(scene,renderer,grain),moons:moons.moons,map:{renderer,dpr,artistBody,styleRing,orbit:ringSystem(dpr,sphere,grain),background,streaks}}
}
