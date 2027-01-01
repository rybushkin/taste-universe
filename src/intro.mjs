import {openingShot} from './intro-scene.mjs'
import {distance,duration,listeningLinks} from './listening.mjs'
import {label,profile} from './context.mjs'
import {clock} from './ranking.mjs'

const $=id=>document.getElementById(id)
const num=n=>n.toLocaleString('en-US')
const seen='taste.flight.intro.2'
const span=6.25
const ease=t=>t<=0?0:t>=1?1:t*t*(3-2*t)

function story({artists,styles,listens,stats,years}){
  const data=listens.replay
  const first=artists[Math.abs(data.sequence[0])-1]
  const track=first.tracks[data.tracks[0]]
  const date=new Date(data.days[0][1]*86400000)
  const day=date.toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'})
  const {ranked,heard}=profile(styles,-1)
  const leader=artists[ranked[0]?.leaders?.[0]?.[0]]||first
  const links=listeningLinks(artists,listens.pairs)(leader,-1)
  const neighbours=[]
  // Show the strongest connection, then introduce other styles where possible.
  for(const edge of links){
    const a=artists[edge.to]
    if(!neighbours.some(b=>b.family===a.family))neighbours.push(a)
    if(neighbours.length===4)break
  }
  for(const edge of links){
    if(neighbours.length>=6)break
    const a=artists[edge.to]
    if(!neighbours.includes(a))neighbours.push(a)
  }
  const demo=document.body.dataset.source==='demo'
  const genre=ranked.length?label(ranked[0].name):leader.family
  return {first,track,leader,neighbours,ranked,years,copy:[
    [(demo?'Fictional demo  /  ':'My music  /  ')+years[0]+' – '+years.at(-1),'Your music.\nYour universe.',
      clock(stats.ms)+' of listening took you '+distance(stats.ms)+'. '+(heard===1?'Your music is in one galaxy.':'Each of your '+num(heard)+' styles is a galaxy.')],
    [demo?'My music  /  Discovery':'My music  /  Connections','Follow the\nlines.',
      demo?'My music links artists you played back to back. Discovery connects collaborators and remixers.':'Explore artists you played back to back. Select a connection to fly to the next planet.'],
    ['Artist orbit  /  '+genre,leader.name,
      'You spent '+clock(duration(leader,-1))+' listening to '+leader.name+'. In orbit, pick a moon to explore an album.'],
    ['First play  /  '+day,'Back to\n'+date.getUTCFullYear()+'.',
      'Watch your top five change as you fly through the years. Pause and pick a planet to see what you played then.']
  ]}
}

export function makeIntro(sky,library,reduced,about){
  const modal=$('intro'),toggle=$('introToggle'),segments=[...modal.querySelectorAll('[data-chapter]')]
  const copy=modal.querySelector('.introCopy'),last=segments.length-1
  const next=$('introNext'),prev=$('introPrev')
  let script,render,time,elapsed,chapter,position,travel,running,automatic,dirty
  function setRunning(value){
    running=value
    const done=chapter===last&&elapsed>=span
    toggle.ariaLabel=running?'Pause intro':done?'Replay intro':'Play intro'
    toggle.innerHTML=ICONS[running?'pause':done?'rotate-ccw':'play']
  }
  function display(i){
    chapter=i
    const [kicker,title,detail]=script.copy[i]
    $('introKicker').textContent=kicker
    $('introTitle').textContent=title
    $('introTitle').classList.toggle('longName',i===2&&title.length>12)
    $('introDetail').textContent=detail
    prev.disabled=i===0
    next.innerHTML=i===last?ICONS.play+'Play history':'Next'+ICONS['arrow-right']
    segments.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)))
  }
  function go(i){
    const to=Math.max(0,Math.min(last,i))
    elapsed=0
    const duration=reduced.matches?0:Math.min(2,.95+.45*Math.abs(to-position))
    if(duration&&position!==to)travel={from:position,to,elapsed:0,duration}
    else{position=to;travel=null;display(to)}
    dirty=true
    setRunning(running)
    draw(0)
  }
  function draw(dt){
    if(!running&&!dirty&&(!travel||travel.paused))return
    dirty=false
    if(running&&!reduced.matches)time+=dt
    let speed=0,opacity=1
    if(travel){
      if(!travel.paused)travel.elapsed+=dt
      const k=reduced.matches?1:Math.min(1,travel.elapsed/travel.duration)
      position=travel.from+(travel.to-travel.from)*ease(k)
      speed=Math.sin(Math.PI*k)**2*Math.sign(travel.to-travel.from)
      opacity=1-ease(Math.min(k,1-k)*2.8)
      if(k>=.5&&chapter!==travel.to)display(travel.to)
      if(k===1)travel=null
    }else if(running){
      elapsed=Math.min(span,elapsed+dt)
      if(elapsed===span){
        if(chapter<last){go(chapter+1);return}
        setRunning(false)
        if(automatic){modal.close();return}
      }
    }
    copy.style.opacity=opacity
    copy.style.transform='translateY('+(1-opacity)*8+'px)'
    for(const [i,b] of segments.entries()){
      b.style.setProperty('--progress',i<chapter?1:i===chapter?Math.max(.025,elapsed/span):0)
    }
    render(reduced.matches?0:time,position,speed,opacity)
  }
  function open(auto=false){
    script??=story(library)
    render??=openingShot(sky,script,$('introPins'))
    automatic=auto
    elapsed=time=position=0
    travel=null
    dirty=true
    display(0)
    setRunning(!reduced.matches)
    modal.showModal()
    draw(0)
    try{localStorage.setItem(seen,'1')}catch{}
  }
  function welcome(){
    if(reduced.matches)return
    try{if(localStorage.getItem(seen))return}catch{}
    open(true)
  }
  function select(i){
    automatic=false
    go(i)
  }
  function step(dir){
    const i=(travel?.to??chapter)+dir
    if(i>=0&&i<=last)select(i)
  }
  toggle.onclick=()=>{
    automatic=false
    if(elapsed>=span&&chapter===last){position=0;go(0)}
    setRunning(!running)
    if(travel)travel.paused=!running
  }
  segments.forEach((b,i)=>b.onclick=()=>select(i))
  prev.onclick=()=>step(-1)
  next.onclick=()=>{
    if(chapter===last){modal.close();$('play').click()}
    else step(1)
  }
  modal.onkeydown=e=>{
    if(e.altKey||e.ctrlKey||e.metaKey)return
    if(e.key==='Tab')automatic=false
    if(e.code==='Space'||e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault()
      if(e.repeat)return
      if(e.code==='Space')toggle.click()
      else step(e.key==='ArrowLeft'?-1:1)
    }
  }
  let touch
  modal.onpointerdown=e=>{
    touch=e.pointerType==='touch'&&!e.target.closest('button')?e:null
  }
  modal.onpointerup=e=>{
    if(touch&&touch.pointerId===e.pointerId){
      const dx=touch.clientX-e.clientX
      if(Math.abs(dx)>Math.max(40,Math.abs(touch.clientY-e.clientY)*1.5))step(Math.sign(dx))
    }
    touch=null
  }
  window.addEventListener('resize',()=>{dirty=true})
  reduced.addEventListener('change',()=>{
    if(modal.open&&reduced.matches)setRunning(false)
    dirty=true
  })
  $('introEnter').onclick=()=>modal.close()
  $('introAbout').onclick=()=>{modal.close();requestAnimationFrame(about)}
  return {open,welcome,draw,get active(){return modal.open}}
}
