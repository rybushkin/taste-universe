import * as T from 'three'
import {random} from './world.mjs'

export function galaxy(index,dpr,count=13400,foreground=false){
  const rand=random(3612+index*111),points=[],tex=[]
  const gauss=()=>rand()+rand()+rand()+rand()-2
  // Two or three spiral arms. Depth, inclination and dust dispersion vary together.
  const arms=2+(index%2),pitch=(foreground?4.6:3)+rand()*2.2
  for(let i=0;i<count;i++){
    const r=rand()**(foreground?1.34:1.68),theta=(i%arms)*Math.PI*2/arms+pitch*r+gauss()*(.175+.32*r)
    const blur=i%4===0?.38:foreground?.037:.056
    points.push(Math.cos(theta)*r+blur*gauss(),Math.sin(theta)*r+blur*gauss(),(.055+blur*.25)*gauss())
    // Diffuse knots among the resolved stars give the arms a soft edge.
    if(foreground&&i%7===1)tex.push(-(.04+.08*rand()),.038*(1-.61*r))
    else tex.push(.55+rand()**4*1.95,(.19+rand()*.72)*(1-.56*r))
  }
  for(const [size,alpha] of [[.98,.12],[.41,.2],[.16,.45],[.064,.95]]){points.unshift(0,0,0);tex.unshift(-size,alpha)}
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setAttribute('tone',new T.Float32BufferAttribute(tex,2))
  const m=new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    uniforms:{dpr,colour:{value:new T.Color()},alpha:{value:1},radius:{value:100},zoom:{value:1}},
    vertexShader:`
      attribute vec2 tone;
      uniform float dpr,radius,zoom;
      varying vec2 tint;
      void main(){
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        float s=tone.x<0.?-tone.x*radius:tone.x*min(2.,sqrt(zoom));
        gl_PointSize=max(1.,s*dpr);
        tint=vec2(tone.x,tone.y*min(1.,s*dpr));
      }`,
    fragmentShader:`
      varying vec2 tint;
      uniform float alpha;
      uniform vec3 colour;
      void main(){
        float d=distance(gl_PointCoord,vec2(.5))*2.;
        float edge=tint.x<0.?pow(max(0.,1.-d),3.):1.-smoothstep(.1,1.,d);
        gl_FragColor=vec4(colour,tint.y*edge*alpha);
      }`
  })
  const cloud=new T.Points(g,m)
  cloud.rotation.order='ZXY';cloud.rotation.x=.63+rand()*.58
  cloud.rotation.z=(rand()-.5)*1.12
  cloud.userData.angle=cloud.rotation.z
  cloud.frustumCulled=false
  return cloud
}
