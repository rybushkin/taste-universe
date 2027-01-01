import {curve,clearBend} from './scan.mjs'
import {label} from './context.mjs'
import palette from './orbit-colors.json' with {type:'json'}

const $=id=>document.getElementById(id)
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi))
const kind={recording:'Shared track',feature:'Feature',remix:'Remix'}
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
function candidates(scope,graph){
  const found=new Map()
  for(const {point,ids,index} of scope.sources){
    const routes=scope.style?(graph.into.get(scope.style.id)||[]).filter(r=>r.index===index):
      ids.flatMap(id=>graph.from.get(id)||[])
    for(const r of routes){
      const prev=found.get(r)
      if(!prev||distance(point,{x:innerWidth/2,y:innerHeight*.42})<distance(prev.point,{x:innerWidth/2,y:innerHeight*.42}))found.set(r,{r,point})
    }
  }
  const ranked=[...found.values()].sort((a,b)=>b.r.score-a.r.score)
  if(scope.via){
    const i=ranked.findIndex(({r})=>r.host.id===scope.via.host.id&&r.index===scope.via.index)
    if(i>0)ranked.unshift(...ranked.splice(i,1))
  }else if(scope.sources.length>1&&ranked.length>3){
    // Put distinct origin points and credit types at the front of each scan.
    const first=ranked[0]
    const second=ranked.find(x=>x.point!==first.point&&x.r.role!==first.r.role&&x.r.host!==first.r.host)
    const third=ranked.find(x=>x.point!==first.point&&x.point!==second?.point&&x.r.host!==first.r.host&&x.r.host!==second?.r.host)
    const front=[first,second,third].filter(Boolean)
    return front.concat(ranked.filter(r=>!front.includes(r)))
  }
  return ranked
}

// Local branches use an outbound bearing. On the full map, anchor the
// endpoint to the actual projection of the unplayed catalogue star.
function layout(scope,list,offset){
  const w=innerWidth,h=innerHeight,mobile=w<740
  const orbit=scope.key.startsWith('orbit/')
  const top=$('game').querySelector('header').getBoundingClientRect().bottom+8
  const end=$(orbit?'hud':'mapHud').getBoundingClientRect().top-9
  const height=mobile?61:70,width=Math.min(w-25,mobile?scope.key.startsWith('universe/')?Math.min(206,w*.48):222:clamp(w*.195,225,306))
  const max=mobile||end-top<245?1:w<1150||scope.sources.length===1?2:3
  const boxes=[...document.querySelectorAll('#nodes button:not([hidden]),#constellation button,.signal,.signal span,#beacons button,#cataloguePlanets button:not([hidden])')]
    .filter(el=>!mobile||!orbit||!el.hasAttribute('data-beacon'))
    .map(el=>el.getBoundingClientRect()).filter(b=>b.width)
  if(scope.disks)for(const {point} of scope.sources){
    const {x,y}=point,r=point.px??point.r
    boxes.push({left:x-r,top:y-r,right:x+r,bottom:y+r,width:r*2,height:r*2})
  }
  const avoid=boxes.filter(b=>b.height<100).flatMap(box=>[-.32,0,.32].map(d=>({
    x:box.left+box.width*(.5+d),y:box.top+box.height*.5,r:Math.min(31,box.height*.5+7)
  })))
  const exits=[],placed=new Set()
  const center={x:w*.5,y:(end+top)*.5}
  const overlap=(a,b)=>Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top))
  const points=[]
  for(const y of [top+height/2,end-height/2,center.y,top+(end-top)*.31,top+(end-top)*.69]){
    for(const x of [width*.5+16,w-width*.5-16])points.push({x,y})
  }
  if(mobile){
    for(let y=top+height/2;y<=end-height/2;y+=9)points.push({x:w*.5,y})
    for(const t of [.29,.71])for(let y=top+height/2;y<=end-height/2;y+=12)points.push({x:w*t,y})
    if(orbit)points.unshift({x:w*.5,y:end-height/2})
  }
  for(let i=0;i<list.length&&exits.length<max;i++){
    const {r,point}=list[(i+offset)%list.length]
    const key=scope.style?r.host.id:r.id
    // Prefer a complete artist pair on narrow overview labels.
    if(mobile&&width<210&&i<Math.min(32,list.length/2)&&r.host.name.length+r.name.length>21)continue
    if(placed.has(key))continue
    if(!scope.style&&exits.some(e=>e.r.name===r.name||e.r.host===r.host&&scope.sources.length>1))continue
    const radius=scope.disks?(point.px??point.r):6
    const a={x:point.x,y:point.y,px:radius}
    if(!(a.x>0&&a.x<w&&a.y>top-30&&a.y<end+10))continue
    let best
    const direct=scope.world
    const star=r.style
    if(direct&&(!(star.x>17&&star.x<w-17&&star.y>top&&star.y<end)||distance(star,a)<Math.min(126,w*.27)))continue
    const positions=direct?[-1,1].flatMap(sign=>[0,-.32,.32].map(dx=>({x:star.x+width*dx,y:star.y+sign*(height*.5+21)}))):points
    for(const p of positions){
      const x=clamp(p.x,width/2+9,w-width/2-9),y=p.y
      const box={left:x-width/2,right:x+width/2,top:y-height/2,bottom:y+height/2}
      if(box.top<top-1||box.bottom>end+1||exits.some(e=>overlap(box,e.box)))continue
      const b=direct?{x:star.x,y:star.y,px:7}:{x,y:y+(y<a.y?1:-1)*(height/2+12),px:7}
      if(direct&&(b.y>y)===(b.y>a.y))continue
      if(distance(a,b)<radius+32||exits.some(e=>distance(e.b,b)<75))continue
      const gap=Math.hypot(Math.max(0,Math.abs(x-a.x)-width/2),Math.max(0,Math.abs(y-a.y)-height/2))
      const cost=boxes.reduce((n,r)=>n+overlap(r,box)+
        (b.x>r.left-10&&b.x<r.right+10&&b.y>r.top-10&&b.y<r.bottom+10?2300:0),0)+Math.max(0,radius+8-gap)*100+
        (mobile&&orbit?Math.abs(end-y-height*.5)*22:0)+
        Math.abs(distance(a,b)-Math.min(w,h)*.47)*.44+(exits.some(e=>(e.b.x<w/2)===(b.x<w/2))?300:0)
      if(!best||best.cost>cost)best={r,a,b,box,cost,width,height}
    }
    if(!best||best.cost>120&&scope.world&&i<Math.min(80,list.length/2))continue
    best.bend=clearBend(best.a,best.b,exits.length%2?-.15:.15,avoid,true)
    best.next=(offset+i+1)%list.length
    exits.push(best);placed.add(key)
  }
  return exits
}

export function makeCrossingLayer(arcs,getGraph,travel){
  const root=$('crossings'),lines=$('crossingLines'),offsets=new Map()
  let current=null,picks=[]
  function clear(){
    if(!current)return
    root.replaceChildren();lines.replaceChildren()
    picks=[];current=null
    delete $('game').dataset.crossings
  }
  function draw(scope,reached,alpha){
    if(!scope){clear();return}
    const key=scope.key
    if(current!==key){
      clear()
      current=key
      const list=candidates(scope,getGraph())
      if(!list.length)return
      const start=offsets.get(key)||0
      picks=layout(scope,list,start)
      offsets.set(key,picks.at(-1)?.next||0)
      for(const p of picks){
        const {r,a,b,box}=p
        const back=!!scope.style
        const style=label(r.style.name),destination=back?r.host.family:style
        const from=back?r.name:r.host.name,to=back?r.host.name:r.name
        const edge={from,to,reason:r.reason+'\n↗  '+destination,fixed:true,remote:true,a,b,go:()=>travel(r,back)}
        const g=document.createElementNS(lines.namespaceURI,'g')
        g.innerHTML='<path class="beam"/><path class="catch"/><circle r="7"/><circle r="2.6" class="spark"/>'
        const [beam,path,...dots]=g.children
        const d=curve(a,b,p.bend,true)
        for(const el of [path,beam])el.setAttribute('d',d)
        for(const el of dots){el.setAttribute('cx',b.x);el.setAttribute('cy',b.y)}
        arcs.pulse(beam)
        lines.append(g)
        const button=document.createElement('button')
        button.innerHTML='<small></small><strong></strong><span></span>'
        const [genre,pair,record]=button.children
        genre.textContent='↗  '+destination
        pair.textContent=from+' → '+to
        record.textContent=kind[r.role]+' · '+r.caption
        button.dataset.crossing=r.id
        button.dataset.artist=to
        button.setAttribute('aria-label','Fly to '+to+' · '+destination+'. '+r.reason)
        Object.assign(button.style,{width:p.width+'px',height:p.height+'px',left:box.left+'px',top:box.top+'px'})
        const color=palette[back?r.host.family:r.style.family]||'#fff'
        button.style.setProperty('--tone',color)
        g.style.setProperty('--tone',color)
        root.append(button)
        arcs.bind(path,()=>edge,button)
        button.onclick=e=>path.onclick(e)
        for(const dot of dots){
          dot.onclick=e=>path.onclick(e)
          dot.onpointermove=path.onpointermove
          dot.onpointerleave=path.onpointerleave
        }
        Object.assign(p,{button,path,g})
      }
    }
    root.style.opacity=lines.style.opacity=alpha
    for(const {a,b,button,path,g} of picks){
      const visible=reached(a)&&reached(b)
      button.hidden=!visible
      g.classList.toggle('arrived',visible)
      path.style.pointerEvents=visible?'stroke':'none'
      if(visible)$('game').dataset.crossings='active'
    }
  }
  return {draw,clear,get reserved(){return picks.map(p=>p.box)},replaces:name=>picks.some(p=>p.r.name===name)||innerWidth<740&&picks.length>0,get active(){return picks.length>0}}
}
