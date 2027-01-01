import * as T from 'three'
import {random} from './world.mjs'

// Factor already includes the input ramp. Let actual translation shorten
// the exposure near a surface, at a map limit, or while reversing.
export function starFlow(out,velocity,factor,still){
  const speed=velocity.length()
  const power=still?0:Math.min(1,(factor-1)/3)*Math.min(1,speed/12)
  if(power<.005){out.set(0,0,0);return 0}
  out.copy(velocity).multiplyScalar(power/speed)
  return power
}

export function makeStreaks(sky,background){
  // Use the bright part of the existing sky. Thin the dense galactic band
  // separately so its faint stars still read as distant dust.
  const {position,star}=sky.geometry.attributes
  const rand=random(397),sources=[],profiles=[]
  for(let i=0;i<position.count;i++){
    const size=star.getX(i)
    if(size<1.38||size>3||star.getY(i)<.5&&rand()>.24)continue
    sources.push(position.getX(i),position.getY(i),position.getZ(i))
    profiles.push(rand(),rand(),(size-1.38)/.96)
  }
  const geo=new T.InstancedBufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute([0,-1,0,1,-1,0,1,1,0,0,1,0],3))
  geo.setIndex([0,1,2,0,2,3])
  geo.setAttribute('source',new T.InstancedBufferAttribute(new Float32Array(sources),3))
  geo.setAttribute('profile',new T.InstancedBufferAttribute(new Float32Array(profiles),3))
  const flow=new T.Vector3(),phase={value:0},height={value:1}
  const material=new T.ShaderMaterial({
    uniforms:{flow:{value:flow},phase,height},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      attribute vec3 source,profile;
      uniform vec3 flow;
      uniform float phase,height;
      varying vec2 uvTrail;
      varying float light;
      void main(){
        vec3 ray=normalize(mat3(modelViewMatrix)*source);
        vec3 motion=mat3(viewMatrix)*flow;
        float age=fract(phase*(.8+.45*profile.y)+profile.x);
        float reach=.055+.19*profile.y*profile.y;
        // The integrated phase keeps the heads travelling forward on release.
        vec3 head=ray+normalize(motion)*((.42-age)*reach*3.);
        vec3 tail=head+motion*reach;
        if(max(head.z,tail.z)>-.09){
          gl_Position=vec4(2.,2.,2.,1.);
          return;
        }
        // Project both ends before widening, keeping the stroke thin on
        // wide displays and letting it shrink toward the vanishing point.
        vec2 a=head.xy/-head.z,b=tail.xy/-tail.z;
        float span=length(b-a);
        vec2 normal=vec2(a.y-b.y,b.x-a.x)/max(.00001,span);
        vec2 p=mix(a,b,position.x)+normal*position.y*(2.1+profile.z)/height;
        vec2 projected=p*vec2(projectionMatrix[0][0],projectionMatrix[1][1])-projectionMatrix[2].xy;
        gl_Position=vec4(projected,1.,1.);
        uvTrail=position.xy;
        light=length(flow)*(.35+.65*profile.z)*smoothstep(0.,.03,span)
             *smoothstep(0.,.18,age)*(1.-smoothstep(.76,1.,age));
      }`,
    fragmentShader:`
      varying vec2 uvTrail;
      varying float light;
      void main(){
        float x=uvTrail.x,y=uvTrail.y;
        float core=exp(-y*y*(24.+23.*x));
        float haze=exp(-y*y*4.);
        float fade=(1.-x)*(1.-x)*smoothstep(0.,.025,x);
        gl_FragColor=vec4(vec3(.94,.97,1.),light*fade*(core+.19*haze));
      }`
  })
  const mesh=new T.Mesh(geo,material)
  mesh.frustumCulled=false
  mesh.renderOrder=-10
  const twin=mesh.clone()
  sky.add(mesh);background?.add(twin)
  // The cameras render exclusively, and both copies share all uniforms.
  function update(velocity,factor,dt,still,clock){
    const power=starFlow(flow,velocity,factor,still)
    mesh.visible=twin.visible=power>0
    phase.value=clock??phase.value+dt*power*1.65
    sky.material.uniforms.tint.value.setScalar(1-.55*power)
  }
  return {update,resize(h){height.value=h}}
}
