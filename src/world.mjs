import {Vector3,Quaternion} from 'three'
export const V=(...xyz)=>new Vector3(...xyz)
export function random(seed=42){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
}
const anchors=[[1.55,1.15,-22],[-16,3.8,-43],[23,8,-47],[19,-8,-39],[-34,19,-68],[-37,-3,-54],[7,21,-57],[10,-8,-46],[6,-15,-40],[-11,13,-24],[50,17,-73],[45,37,-67],[25,28,-84],[24,-23,-64],[-77,-20,-78],[45,-12,-65],[34,6,-23],[-21,1,-17],[-5,-19,-12]]
// A missing measurement is a modest neutral planet. A measured zero
// still has a visible disk and a pickable target.
export function planetScale(reach){
  return .22+.78*((reach??24)/100)**2.3
}
export function arrange(artists){
  const rand=random(123),groups=new Map(),placed=new Map()
  // Place the wider library in stable clouds, independent of the year.
  for(const a of artists){
    const fixed=anchors[a.id]
    if(!groups.has(a.family)){
      const n=groups.size,phi=2.4*n
      groups.set(a.family,V(Math.cos(phi)*300,Math.sin(phi*2.7)*140,Math.sin(phi)*300))
    }
    const p=fixed?V(...fixed):V()
    const base=3.8*planetScale(a.reach)
    if(!fixed){
      const center=groups.get(a.family)
      for(let i=0;i<80;i++){
        p.copy(center).add(V(rand()-.5,rand()-.5,rand()-.5).multiplyScalar(180+rand()*120))
        if(p.length()<130)continue
        // The cell spans the two largest radii plus the flight clearance.
        const cell=p.toArray().map(x=>Math.floor(x/11))
        let ok=true
        for(let x=-1;x<=1&&ok;x++)for(let y=-1;y<=1&&ok;y++)for(let z=-1;z<=1;z++){
          const list=placed.get([cell[0]+x,cell[1]+y,cell[2]+z].join())
          if(list?.some(b=>p.distanceTo(b.p)<base+b.base+3)){ok=false;break}
        }
        if(ok){
          const k=cell.join()
          if(!placed.has(k))placed.set(k,[])
          placed.get(k).push(a);break
        }
      }
    }
    Object.assign(a,{p,base,r:base,fixed:!!fixed})
  }
}
export function yearRadius(a,year){
  if(year<0||a.hidden)return a.base
  const n=a.years[year]
  return a.base*(n?.95+.05*Math.sqrt(n/Math.max(...a.years)):.18)
}
// Choose one pose per approach, with room for the name and controls. The
// incoming bearing biases the orbital plane without rolling the pilot's view.
export function arrivalShot(previous,dx=0,dy=0,rand=Math.random){
  const bearing=Math.atan2(dy,Math.abs(dx)||.001)*Math.sign(dx||1)
  let bank=(rand()-.5)*1.62+bearing*.21
  if(previous&&Math.abs(bank-previous.bank)<.37)bank+=bank>0?-.76:.76
  return {bank,incline:.24+rand()*.4,face:rand()*Math.PI*2,
    x:rand()*.21-.046,y:rand()*.09-.10,distance:.91+rand()*.16}
}
export function viewpoint(a,aspect,shot){
  const narrow=aspect<1
  const framing=a.reach==null?1:1.15-.24*planetScale(a.reach)
  const d=a.base*(narrow?Math.max(5.3,2.85/aspect):4.84)*framing
  const offset=shot?
    V(narrow?-(shot.x-.06)*aspect*.44:-shot.x,narrow?-.127+(shot.y+.055)*.57:shot.y,1).multiplyScalar(d*shot.distance):
    V(narrow?0:-.07,narrow?-.127:-.052,1).multiplyScalar(d)
  // Keep the reticle over the disk even on tall, narrow screens.
  if(shot){
    const limit=Math.min(1,.93*a.base/Math.hypot(offset.x,offset.y))
    offset.x*=limit;offset.y*=limit
  }
  return a.p.clone().add(offset)
}
// Ease along a single line between docking poses. Geometric depth spacing
// avoids a last-frame rush when zooming towards a much smaller neighbour.
export function approach(t,fromDepth,toDepth){
  const u=t*t*(3-2*t)
  if(fromDepth<=0||toDepth<=0)return u
  const ratio=Math.max(.08,Math.min(12,toDepth/fromDepth))
  return Math.abs(ratio-1)<.001?u:(1-ratio**u)/(1-ratio)
}
const forward=new Quaternion(),turnAxis=V()
export class Pilot{
  constructor(camera,home){
    this.cam=camera; this.home=home;this.v=V(); this.cam.rotation.order='YXZ'
    this.park(home)
  }
  park(a,shot=this.shot){
    this.shot=shot
    this.cam.position.copy(viewpoint(a,this.cam.aspect,shot));this.cam.quaternion.identity()
    this.v.set(0,0,0);this.trip=null;this.dock=a
  }
  fly(a,reduced,shot=null){
    if(reduced){this.park(a,shot);return}
    const from=this.cam.position.clone(),to=viewpoint(a,this.cam.aspect,shot)
    const dist=from.distanceTo(to)
    this.trip={a,from,to,shot,start:this.cam.quaternion.clone(),duration:Math.min(1.22,.48+Math.sqrt(dist)*.065),t:0}
    this.dock=null;this.v.set(0,0,0)
  }
  cancel(){this.dock=null;this.trip=null}
  look(x,y){
    const angle=Math.hypot(x,y)
    if(!angle)return
    this.cancel()
    // Rotate about the screen-space axis perpendicular to the gesture.
    // Keeping the quaternion avoids a pole clamp or a change of yaw at 90°.
    turnAxis.set(-y/angle,-x/angle,0)
    this.cam.rotateOnAxis(turnAxis,angle)
    this.cam.quaternion.normalize()
  }
  step(dt,move,throttle,near,brake,still){
    const cam=this.cam,pos=cam.position
    if(move.lengthSq()||brake)this.cancel()
    if(this.trip){
      const tr=this.trip
      tr.t+=dt/tr.duration
      const t=Math.min(1,tr.t)
      const u=approach(t,tr.from.z-tr.a.p.z,tr.to.z-tr.a.p.z)
      pos.lerpVectors(tr.from,tr.to,u)
      this.cam.quaternion.slerpQuaternions(tr.start,forward,t*t*(3-2*t))
      if(t>=1){this.park(tr.a,tr.shot);return tr.a}
      // Free-flight collision response must not steer the autopilot off course.
      return
    }else if(!this.dock){
      const speed=15*throttle*Math.min(1,Math.max(.18,(pos.distanceTo(near.p)-near.r)/9))
      const target=move.clone().clampLength(0,1).applyQuaternion(cam.quaternion).multiplyScalar(speed)
      this.v.lerp(target,1-Math.exp(-dt*(brake?17:move.lengthSq()?8:6.4)))
      const r=pos.distanceTo(near.p)
      if(!brake&&r<near.r*5.2 && this.v.length()>.45){
        if(move.z<0&&r<near.r*2.25){
          const normal=pos.clone().sub(near.p).normalize()
          const sign=normal.x>0?1:-1
          const tangent=V(0,1,0).cross(normal).multiplyScalar(sign)
          this.v.addScaledVector(tangent,Math.min(speed,7)*dt*3.1*(1-r/(near.r*2.25)))
        }
        const gravity=Math.min(12,(1+Math.log1p(near.plays))*near.r*near.r*3/(r*r))
        this.v.addScaledVector(near.p.clone().sub(pos).normalize(),dt*gravity)
      }
      pos.addScaledVector(this.v,dt)
    }
    if(!this.dock){
      const delta=pos.clone().sub(near.p),limit=near.r+Math.max(.85,near.r*.23)
      if(delta.length()<limit){
        const normal=delta.normalize()
        pos.copy(near.p).addScaledVector(normal,limit)
        this.v.addScaledVector(normal,-Math.min(0,this.v.dot(normal)))
      }
    }
  }
}
