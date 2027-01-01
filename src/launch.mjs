import {label} from './context.mjs'
import {clock} from './ranking.mjs'

const radius=target=>target.s.galaxyRadius||target.r

// Aim at the visible edge. Keep a little slack between neighbouring targets.
export function aimAt(targets,x,y,previous=null,limit=Infinity){
  let best=null,score=Infinity
  for(const t of targets){
    const d=Math.hypot(x-t.s.x,y-t.s.y)-radius(t)
    const cost=d-(t===previous?16:0)
    if(d<=limit&&cost<score){best=t;score=cost}
  }
  return best
}

export function makeLaunch(field,artists,onFly){
  const $=id=>document.getElementById(id)
  const map=$('atlas'),button=$('launch'),cover=$('launchCover')
  const rim=$('launchRim'),path=$('launchPath')
  let rimX,rimY,rimRadius,lastMouse
  let model,current,state
  const leader=t=>t.s.leaders?.[model.year+1]
  function select(t){
    if(!t||current===t||!leader(t))return
    current=t
    const [id,ms]=leader(t),a=artists[id]
    map.style.setProperty('--beam','#'+t.s.tone.getHexString())
    $('launchGenre').textContent='#1 in '+label(t.s.name)+' · '+clock(ms)
    $('launchName').textContent=a.name
    button.setAttribute('aria-label','Fly to '+a.name+', '+$('launchGenre').textContent)
    cover.hidden=!a.art
    if(a.art)cover.src=a.art
    button.style.setProperty('--sleeve',a.art?'url("'+a.art+'")':'none')
  }
  function status(next){
    if(state===next)return
    state=next
    if(!next){delete map.dataset.launch;return}
    map.dataset.launch=next
    $('launchCue').textContent=next==='armed'?'Release to fly':'Drag to fly'
  }
  function gesture(d){
    if(!field.inside(d.x,d.y))return false
    select(aimAt(field.targets,d.x,d.y,current))
    return Math.hypot(d.x-d.startX,d.y-d.startY)>=36
  }
  function draw(next,mouse,drag,dt,still){
    if(model!==next){
      current=null
      model=next
    }
    if(model&&!field.targets.includes(current)){
      const previous=current
      current=null
      select(field.targets.find(t=>t.s===previous?.s)||field.targets.find(leader))
    }
    if(!current){status(null);field.pull(null,0,dt,still);return}
    const holding=drag?.launch&&drag.d>4
    if(holding){
      status(gesture(drag)?'armed':'aiming')
    }else{
      if(mouse&&mouse!==lastMouse&&!drag)select(aimAt(field.targets,mouse.x,mouse.y,current,14))
      status('idle')
    }
    lastMouse=mouse
    const {x,y}=current.s,r=radius(current)+7
    if(rimX!==x||rimY!==y||rimRadius!==r){
      rimX=x;rimY=y;rimRadius=r
      rim.setAttribute('cx',x)
      rim.setAttribute('cy',y)
      rim.setAttribute('r',r)
    }
    if(holding){
      const vx=drag.x-x,vy=drag.y-y,length=Math.hypot(vx,vy)
      const k=Math.min(1,r/Math.max(1,length))
      path.setAttribute('d','M'+drag.startX+' '+drag.startY+' Q'+(drag.x+.12*vy)+' '+(drag.y-.12*vx)+' '+drag.x+' '+drag.y+
        ' L'+(x+vx*k)+' '+(y+vy*k))
      $('launchPin').setAttribute('cx',drag.x)
      $('launchPin').setAttribute('cy',drag.y)
    }
    field.pull(current,holding?1:0,dt,still)
  }
  function fly(){
    if(!state||!current||!field.ready)return
    status(null)
    onFly(current.s,artists[leader(current)[0]])
  }
  button.onclick=fly
  cover.onerror=()=>{cover.hidden=true}
  function hover(e){
    if(state==='idle'&&e.pointerType!=='touch')select(field.targets.find(t=>t.b===e.target))
  }
  $('constellation').addEventListener('pointerover',hover)
  $('constellation').addEventListener('focusin',hover)
  return {draw,get enabled(){return !!state},release(d){
    if(state&&current&&gesture(d))fly()
  }}
}
