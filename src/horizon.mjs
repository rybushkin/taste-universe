import * as T from 'three'

// The encounter and the view inside share the same lensed accretion disk.
export function makeHorizon(scene,renderer,grain){
  const time={value:0},alpha={value:1}
  const geometry=new T.PlaneGeometry(9,9)
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{time,alpha,grain:{value:grain},interior:{value:0}},
    vertexShader:`
      varying vec2 plane;
      void main(){
        plane=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 plane;
      uniform sampler2D grain;
      uniform float time,alpha,interior;
      float noise(vec2 p){return texture2D(grain,p/256.).r;}
      float beam(float d,float s){return exp(-abs(d)*s);}
      // The texture provides continuous turbulence along a luminous orbit.
      // Filter the fine strands as they converge on the photon ring.
      float stream(float d,vec2 dir,float speed){
        vec2 st=vec2(4.*dir.x+dir.y+time*speed+.6*d,d*6.+1.2*dir.y);
        float broad=noise(st);
        float fine=noise(st*vec2(1.7,5.));
        float lace=noise(st*vec2(4.,15.));
        float thin=1.-smoothstep(.004,.023,fwidth(d));
        float v=.56*broad+.28*fine+.16*mix(.5,lace,thin);
        return .19+5.*v*v*v;
      }
      float stars(vec2 p,float density){
        vec2 uv=p*density;
        vec2 id=floor(uv);
        float h=fract(sin(dot(mod(id,251.),vec2(12.9898,4.1414)))*4375.55);
        vec2 offset=fract(h*vec2(53.431,91.87))*.8+.1;
        float d=length(fract(uv)-offset);
        float size=.012+.025*fract(h*153.73);
        return smoothstep(.91,1.,h)*(.62*beam(d,1./size)+.09*beam(d,10.));
      }
      void main(){
        vec2 p=plane;
        float r=max(length(p),.0001);
        if(r>4.45)discard;
        vec2 dir=p/r;
        float px=max(fwidth(r),.0006);
        float q=r-1.;
        float shadow=smoothstep(-px,px,q);
        float side=.5-.5*dir.x;
        float peak=pow(side,5.);
        float grainy=noise(gl_FragCoord.xy)-.5;

        // A thin photon ring, with reflected light reaching into the shadow.
        float rim=.22+.76*side+.58*peak;
        float light=rim*(1.55*beam(q,1.08/px)+.55*beam(q,123.)+
          .18*beam(q,33.)+.056*beam(q,8.));
        float bulge=beam(q-.029,205.)+.28*beam(q-.042,87.);
        light+=bulge*(.08+.22*peak);

        // A gently foreshortened disk. Follow each lensed orbit around the
        // shadow using its apparent impact parameter r - 1/r.
        float opening=mix(.046,.125,smoothstep(-.3,.42,dir.y));
        float u=max(0.,r-1./r);
        float d=u*length(vec2(dir.x,dir.y/opening));
        float arc=smoothstep(.57,1.04,d)*exp(-max(0.,d-1.08)*1.14);
        float threads=stream(d,dir,.32);
        float lobe=.18+.86*smoothstep(-.04,.5,dir.y);
        float lens=lobe*(.23+.46*side+1.48*peak);
        light+=lens*(arc*(.28+.8*threads)+.13*beam(d-1.03,1.4)*shadow);
        light+=lens*(.46*beam(d-.83,23.)+.12*beam(d-2.65,14.));

        // The bright approaching edge tapers into asymmetrical curved ribbons.
        float y=p.y+.21/(.68+r*r);
        float a=length(vec2(p.x,y/.11));
        float band=smoothstep(.94,1.34,a)*exp(-max(0.,a-1.32)*1.64);
        float near=smoothstep(.995,1.19,r);
        float brightness=.36+.88*pow(side,3.);
        float silk=stream(a,dir.yx,.5);
        float core=beam(y,46.)+.88*beam(y,155.);
        float mist=beam(y,6.8);
        light+=near*brightness*(band*(.24+.4*silk)+(core+.14*mist)*beam(r-1.27,1.36));
        float flare=length(vec2(p.x+1.27,3.*(p.y+.09)));
        light+=.52*beam(flare,4.3)+.21*beam(length(p+vec2(1.13,.14)),3.6);

        if(interior==0.){
          // On approach use the same clockwise drift as the inner view.
          float phase=.71+.19*time+3.8*sqrt(max(q,0.));
          float crest=max(0.,dot(dir,vec2(cos(phase),-sin(phase))));
          light+=pow(crest,6.)*(.42*beam(q,12.)+.32*bulge);
          if(q>0.&&r<3.1){
            float spin=.12*time+1.85/r;
            vec2 field=mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*dir*(r+.12*time);
            light+=1.55*stars(field,6.)*smoothstep(0.,.04,q)*(1.-smoothstep(1.7,3.1,r));
          }
        }else{
          // Lensed starlight outside and a faint, receding caustic inside.
          vec2 sky=p*(1.-.75/(r*r+.16));
          light+=smoothstep(1.04,1.62,r)*(.92*stars(sky,21.)+.51*stars(sky.yx,38.));
          float echo=length(vec2(p.x+.04*p.y,.98*p.y));
          light+=(.02+.14*pow(max(0.,dot(dir,vec2(.72,.69))),3.))*
            (beam(echo-.132,75.)+.49*beam(echo-.132,21.));
          light+=.026*beam(echo-.17,12.)+.014*beam(echo-.32,9.);
          light+=.08*beam(r-.91,27.)*pow(max(0.,-dir.y),3.);
          light+=.17*stars(p,49.)*smoothstep(.13,.21,r)*(1.-smoothstep(.68,.94,r));
        }
        // Filmic shoulder and a small amount of dithering in the light only.
        light=(1.-exp(-light*1.35))*(1.-smoothstep(2.1,4.4,r));
        light+=grainy*min(.016,light*.24);
        float mask=max(1.-shadow,clamp(light*5.,0.,1.));
        gl_FragColor=vec4(vec3(light/max(.001,mask)),mask*alpha);
      }`
  })
  const portal=new T.Mesh(geometry,material)
  // The shadow must cover the camera-centred star field, rendered as transparent points.
  portal.renderOrder=10
  portal.visible=false
  scene.add(portal)
  const inside=new T.Scene(),eye=new T.OrthographicCamera(-1,1,1,-1,.1,10)
  inside.background=new T.Color(0)
  eye.position.z=2
  const disk=new T.Mesh(geometry,material)
  inside.add(disk)
  function draw(w,h,t,opacity,scale){
    time.value=t;alpha.value=opacity
    eye.left=-w/2;eye.right=w/2;eye.top=h/2;eye.bottom=-h/2
    eye.updateProjectionMatrix()
    disk.rotation.z=.184+.031*Math.sin(t*.17)
    disk.scale.setScalar(scale)
    material.uniforms.interior.value=1
    renderer.render(inside,eye)
    material.uniforms.interior.value=0
  }
  return {portal,time,alpha,draw}
}
