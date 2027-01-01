import {quadratic} from './scan.mjs'

// Perspective can put the near side of a ring below the body. Find the
// lowest point under the full width of its caption, including edge cuts.
export function belowRing(rim,x,half,baseline){
  if(!rim)return baseline
  let low=baseline,a=rim.at(-1)
  for(const b of rim){
    if(Math.abs(b.x-x)<=half)low=Math.max(low,b.y)
    if(a.x!==b.x)for(const edge of [x-half,x+half]){
      const t=(edge-a.x)/(b.x-a.x)
      if(t>0&&t<1)low=Math.max(low,a.y+(b.y-a.y)*t)
    }
    a=b
  }
  return low
}

// A rectangle and a segment are disjoint if their projections separate
// along x, y or the segment normal. Project only on layout changes.
function touches(a,b,x,y,w,h){
  const dx=b.x-a.x,dy=b.y-a.y
  return Math.abs(x-(a.x+b.x)/2)<=w+Math.abs(dx)/2&&
    Math.abs(y-(a.y+b.y)/2)<=h+Math.abs(dy)/2&&
    Math.abs((x-a.x)*dy-(y-a.y)*dx)<=w*Math.abs(dy)+h*Math.abs(dx)
}
export function mapObstacles(rings,edges){
  const routes=[]
  for(const [i,{a,b}] of edges.slice(0,3).entries()){
    const arc=quadratic({...a,px:a.galaxyRadius},{...b,px:b.galaxyRadius},i%2?-.12:.12,true)
    if(!arc)continue
    const {x,y,cx,cy,u,v}=arc
    let start={x,y}
    for(let j=1;j<=24;j++){
      const t=j/24,k=1-t
      const end={x:x*k*k+2*cx*k*t+u*t*t,y:y*k*k+2*cy*k*t+v*t*t}
      routes.push([start,end])
      start=end
    }
  }
  return (x,y,w,h)=>{
    for(const rim of rings){
      let inside=false,prev=rim.at(-1)
      for(const p of rim){
        if(touches(prev,p,x,y,w,h))return true
        if((p.y>y)!==(prev.y>y)&&x<p.x+(prev.x-p.x)*(y-p.y)/(prev.y-p.y))inside=!inside
        prev=p
      }
      if(inside)return true
    }
    return routes.some(([a,b])=>touches(a,b,x,y,w,h))
  }
}
