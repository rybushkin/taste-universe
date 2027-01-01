import {destinations} from './destinations.mjs'
import {captionHeight,makePortrait} from './portrait.mjs'

const clamp=(v,min,max)=>Math.max(min,Math.min(max,v))
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
const intersects=(a,b)=>Math.abs(a.x-b.x)<(a.w+b.w)/2+8&&Math.abs(a.y-b.y)<(a.h+b.h)/2+8
const disk=p=>({x:p.x,y:p.y,w:p.r*2+12,h:p.r*2+12})
const rect=r=>({x:r.left+r.width/2,y:r.top+r.height/2,w:r.width,h:r.height})
function segmentDistance(p,a,b){
  const x=b.x-a.x,y=b.y-a.y
  const t=clamp(((p.x-a.x)*x+(p.y-a.y)*y)/(x*x+y*y||1),0,1)
  return distance(p,{x:a.x+x*t,y:a.y+y*t})
}

// Lay labels around actual projected neighbours first. Missing planets get
// directional markers in the open space, with the same address as the real one.
function layout(source,items,preview,w,h,points){
  const narrow=w<760,top=narrow?55:84,bottom=h-(narrow?118:140)
  const width=Math.min(narrow?148:208,w*.43),height=narrow?66:82
  const used=[disk(source)]
  const margin=narrow?12:Math.round(w*.033)
  const occupied=[...points.values()].map(disk)
  for(const el of document.querySelectorAll('#hud,#objective,#notice,#mapHud>div:first-child')){
    const r=el.getBoundingClientRect()
    if(r.width)used.push(rect(r))
  }
  const fits=b=>b.x>=b.w/2+6&&b.x<=w-b.w/2-6&&b.y>=top+b.h/2&&b.y<=bottom-b.h/2&&!used.some(a=>intersects(a,b))
  const fixed=[]
  for(const d of items){
    const p=d.point
    if(!p||distance(p,source)<p.r+source.r+30||p.r>w*.2)continue
    const box=disk(p)
    if(!fits(box))continue
    used.push(box)
    const x=clamp(p.x,width/2+10,w-width/2-10)
    const label=[1,-1].map(side=>({x,y:p.y+side*(p.r+height/2+17),w:width,h:height})).find(fits)
    if(!label){used.pop();continue}
    d.box=label;d.target=p;d.local=true
    used.push(label);fixed.push(d)
  }
  const grid=(bw,bh)=>{
    const spots=[]
    const nx=Math.max(2,Math.ceil(w/55)),ny=Math.max(2,Math.ceil(h/45))
    for(let i=0;i<=nx;i++)for(let j=0;j<=ny;j++){
      const b={x:bw/2+margin+(w-bw-margin*2)*i/nx,y:top+bh/2+(bottom-top-bh)*j/ny,w:bw,h:bh}
      if(fits(b))spots.push(b)
    }
    return spots
  }
  function best(spots,cost){
    let out,lowest=Infinity
    for(const p of spots){
      const value=cost(p)
      if(value<lowest){lowest=value;out=p}
    }
    return out
  }
  let art
  if(preview){
    let size=Math.round(Math.min(w*.24,h*.26,162+source.r*.25))
    // A crowded view may lack room for the default preview beside a real planet.
    // Shrink the art before allowing it to cover a route.
    const available=()=>grid(size,(preview.art?size:0)+captionHeight)
    let spaces=available()
    while(!spaces.length&&size>96){
      size=Math.max(96,size-16)
      spaces=available()
    }
    if(!spaces.length&&fixed.length){
      const remote=fixed.at(-1)
      remote.point=null
      for(const d of items){d.box=d.target=null;d.local=false}
      return layout(source,items,preview,w,h,points)
    }
    const offset=source.r+size/2+24
    art=best(spaces,p=>{
      const dx=Math.abs(p.x-source.x)
      const crosses=fixed.some(d=>segmentDistance(p,source,d.target)<size*.68)
      return Math.abs(dx-offset)+Math.abs(p.y-source.y)*.9+(crosses?w:0)
    })
    if(art)used.push(art)
  }
  for(const d of items){
    if(d.local)continue
    const opts=grid(width,height+40)
    const cost=p=>{
      const len=distance(p,source)
      const crowded=items.some(k=>k.target&&segmentDistance(k.target,source,p)<k.target.r+46)
      const arrow={x:p.x,y:p.y+(p.y<source.y?1:-1)*height/2}
      const crosses=art&&segmentDistance(art,source,arrow)<art.h*.66+16
      const overPlanet=occupied.some(b=>intersects(p,b))
      const separation=Math.min(w*.32,...items.filter(k=>k.target).map(k=>distance(k.target,p)))
      return Math.abs(len-source.r-Math.min(w*.24,310))-separation*.46+(crowded?w:0)+(crosses?w*2:0)+(overPlanet?w*.36:0)
    }
    const slot=best(opts,cost)
    if(!slot)continue
    used.push(slot)
    const side=slot.y<source.y?-1:1
    d.box={...slot,h:height,y:slot.y+20*side}
    d.target={x:slot.x,y:slot.y-side*height/2,r:16}
  }
  return art
}

export function makeRoutes(root,artists,genres,follow,arcs,localEdge,linksFor){
  const portrait=makePortrait(document.getElementById('portrait'))
  const game=document.getElementById('game')
  let current=null,candidate=null,since=0,last=0,art,anchor
  function clear(){
    if(current){
      root.hidden=true;root.replaceChildren()
      game.classList.remove('showingRoutes')
      delete root.dataset.artist
    }
    current=candidate=art=null
    portrait()
  }
  function build(a,point,visible,origin,year){
    const w=innerWidth,h=innerHeight
    anchor={...point}
    const points=new Map()
    for(const {artist,x,y,r,z} of visible){
      if(r>9&&x>r&&y>r+55&&x<w-r&&y<h-r-70)points.set(artist.id,{x,y,r,z})
    }
    const items=destinations(a,artists,genres,year,origin,points,linksFor(a)).slice(0,w<680?2:4)
    for(const d of items)d.point=points.get(d.artist.id)
    art=layout(point,items,a.topAlbum?a:null,w,h,points)
    root.replaceChildren()
    const targets=items.filter(d=>d.target)
    root.hidden=!targets.length
    game.classList.toggle('showingRoutes',!!targets.length)
    if(root.hidden)return
    root.dataset.artist=a.name
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
    const holes=[point,...targets.filter(d=>d.local).map(d=>d.target)]
    svg.setAttribute('aria-hidden','true')
    svg.innerHTML='<defs><mask id="litBodies"><rect width="100%" height="100%" fill="white"/>'+
      holes.map(p=>'<circle cx="'+p.x+'" cy="'+p.y+'" r="'+(p.r+3)+'"/>').join('')+
      '</mask></defs><rect width="100%" height="100%" fill="black" opacity=".66" mask="url(#litBodies)"/>'+
      '<circle class="sourceRim" cx="'+point.x+'" cy="'+point.y+'" r="'+(point.r+8)+'"/>'
    root.append(svg)
    for(const [index,d] of targets.entries()){
      const b=document.createElement('button')
      const name=document.createElement('strong'),genre=document.createElement('small'),reason=document.createElement('span')
      name.textContent=d.artist.name
      genre.textContent=d.genre
      const caption=document.createElement('span')
      reason.textContent=d.label
      caption.textContent=d.caption
      b.append(name,genre,reason,caption)
      b.dataset.destination=d.artist.name
      b.dataset.genreName=d.genre
      b.setAttribute('aria-label','Fly to '+d.artist.name+' · '+d.genre+' · '+d.reason)
      b.style.left=d.box.x+'px';b.style.top=d.box.y+'px'
      b.style.width=d.box.w+'px';b.style.height=d.box.h+'px'
      const t=d.target,dx=t.x-point.x,dy=t.y-point.y
      const len=Math.max(1,Math.hypot(dx,dy)),u=dx/len,v=dy/len
      const start=point.r+9,end=t.r+(d.local?6:1)
      let bow=Math.min(58,Math.max(0,len-start-end)*.17)*(dx>0?1:-1)
      const x1=point.x+u*start,y1=point.y+v*start,x2=t.x-u*end,y2=t.y-v*end
      if(art){
        const clearance=k=>Math.min(...[.15,.3,.45,.6,.75,.9].map(f=>distance(art,{
          x:x1+(x2-x1)*f+2*f*(1-f)*v*k,y:y1+(y2-y1)*f-2*f*(1-f)*u*k
        })))
        if(clearance(bow)<art.h*.64&&clearance(-bow)>clearance(bow))bow=-bow
      }
      const path='M'+x1+' '+y1+' Q '+((x1+x2)/2+v*bow)+' '+((y1+y2)/2-u*bow)+' '+x2+' '+y2
      const g=document.createElementNS(svg.namespaceURI,'g')
      g.dataset.to=d.artist.name
      g.innerHTML='<path class="arc" pathLength="1" d="'+path+'"/><path class="pickArc" d="'+path+'"/>'+
        '<circle class="destinationRim" cx="'+t.x+'" cy="'+t.y+'" r="'+end+'"/>'+
        (d.local?'':'<path class="tip" transform="translate('+t.x+' '+t.y+')" d="M-5 5 L5 -5 M-4 -5 H5 V4"/>')
      const delay=index*65+'ms'
      g.style.setProperty('--wait',delay)
      b.style.setProperty('--wait',delay)
      arcs.pulse(g.firstElementChild)
      const activate=()=>{clear();follow(a,d,origin)}
      const highlight=()=>{b.classList.add('lit');g.classList.add('lit')}
      const reset=()=>{b.classList.remove('lit');g.classList.remove('lit')}
      b.onclick=g.onclick=activate
      const reasonText=d.reason
      const edge=localEdge(a,d.artist,reasonText)
      const route=d.local||!edge.map?edge:{
        from:a.name,to:d.artist.name,fixed:true,reason:reasonText,go:activate
      }
      arcs.bind(g.querySelector('.pickArc'),()=>({...route,a:point,b:t}),b)
      b.onpointerenter=g.onpointerenter=b.onfocus=highlight
      b.onpointerleave=g.onpointerleave=b.onblur=reset
      svg.append(g);root.append(b)
    }
  }
  return function preview(a,point,nearby,origin,year){
    if(!arguments.length){clear();return}
    const now=performance.now()
    const following=current&&(root.matches(':hover')||root.matches(':focus-within'))
    if(following){last=now;portrait(current,anchor,art);return}
    if(!a||!point||point.r<=0){
      candidate=null
      if(current&&now-last<480){portrait(current,anchor,art);return}
      clear();return
    }
    if(candidate!==a){candidate=a;since=now}
    if(current!==a&&now-since<(current?170:85))return
    last=now
    if(a!==current||distance(anchor,point)>4||Math.abs(anchor.r-point.r)>4){
      current=a
      build(a,point,nearby(),origin,year)
    }
    portrait(a,point,art)
  }
}
