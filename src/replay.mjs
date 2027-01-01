import {timeline} from './timeline.mjs'
import {distance} from './listening.mjs'
import {replayScene} from './replay-scene.mjs'
import {leaderboard} from './ranking.mjs'
import {tracksAt} from './replay-tracks.mjs'

const $=id=>document.getElementById(id)
const num=n=>n.toLocaleString('en-US')
const month=new Intl.DateTimeFormat('en-US',{month:'long',year:'numeric',timeZone:'UTC'})
const day=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})

export function makeReplay(sky,artists,data,prepare,openTracks){
  const dialog=$('replay'),range=$('replayTime'),toggle=$('toggleReplay'),speed=$('replaySpeed')
  const start=$('play')
  let track,scene,time=0,rate=1,boost=false,playing=false,previous=0,dirty=false
  const years=[]
  const rank=leaderboard($('replayLeaders'),artists)
  function init(){
    track=timeline(data)
    scene=replayScene(sky,artists,data,track,(id,state)=>{
      if(playing||dirty||!dialog.open)return
      const recent=tracksAt(data,id,state.index)
      if(!recent)return
      suspend()
      openTracks(artists[id],recent,state.day)
    })
    range.max=track.years.length
    for(const {year,time} of track.years){
      const btn=document.createElement('button')
      btn.ariaLabel='Jump to '+year
      btn.title=String(year)
      btn.onclick=()=>seek(time)
      years.push(btn)
      $('replayYears').append(btn)
    }
  }
  function controls(){
    const finished=time>=track.duration
    const action=finished?'Replay':playing?'Pause':'Play'
    toggle.innerHTML=ICONS[finished?'rotate-ccw':action.toLowerCase()]+'<span>'+action+'</span>'
    toggle.ariaLabel=action
    toggle.title=action+' · Space'
    dialog.dataset.state=finished?'ended':playing?'playing':'paused'
    speed.textContent=(boost?Math.max(4,rate):rate)+'×'
  }
  function seek(next){
    time=Math.max(0,Math.min(track.duration,next))
    if(time>=track.duration)playing=false
    previous=0
    dirty=true
    controls()
  }
  function open(){
    prepare()
    if(!track)init()
    playing=true;rate=1;boost=false
    seek(0)
    dialog.showModal()
  }
  function flip(){
    playing=!playing
    seek(time>=track.duration?0:time)
  }
  function release(){
    previous=0
    if(boost){boost=false;controls()}
  }
  dialog.onclose=()=>{
    playing=false
    release()
  }
  start.onclick=open
  $('endReplay').onclick=()=>dialog.close()
  toggle.onclick=flip
  speed.onclick=()=>{rate=rate===1?2:rate===2?4:rate===4?.5:1;controls()}
  range.oninput=()=>seek(track.fromProgress(range.valueAsNumber))
  dialog.onkeydown=e=>{
    if(e.ctrlKey||e.altKey||e.metaKey)return
    if(e.key==='Shift'){
      if(!boost){boost=true;controls()}
      return
    }
    if(e.code==='Space'){
      if(e.target.classList.contains('replayPlanet'))return
      e.preventDefault()
      if(!e.repeat)flip()
    }else if(e.key==='ArrowRight'||e.key==='ArrowLeft'||e.key==='Home'||e.key==='End'){
      e.preventDefault()
      seek(e.key==='Home'?0:e.key==='End'?track.duration:time+(e.key==='ArrowRight'?2:-2))
    }
  }
  dialog.onkeyup=e=>{if(e.key==='Shift')release()}
  window.addEventListener('blur',release)
  document.addEventListener('visibilitychange',release)
  window.addEventListener('resize',()=>{dirty=true})
  function draw(now,still){
    if(!dirty&&!playing)return
    const elapsed=previous?Math.min(.25,(now-previous)/1000):0
    previous=now
    if(playing){
      time+=elapsed*(boost?Math.max(4,rate):rate)
      if(time>=track.duration)seek(track.duration)
    }
    const p=track.position(time),state=track.at(p),date=state.day*86400000
    const done=time===track.duration
    const year=String(new Date(date).getUTCFullYear())
    range.value=track.progress(time)
    range.style.setProperty('--played',(100*range.valueAsNumber/track.years.length)+'%')
    range.ariaValueText=day.format(date)+' · '+num(state.index+1)+' plays'
    $('replayDate').textContent=month.format(date)
    $('replayStatus').textContent=(done?'Journey complete':playing?'My music':'Pick a planet for tracks')+'  /  '+num(state.index+1)+(state.index?' plays':' play')
    $('replayDistance').textContent=distance(state.ms)
    $('replayCount').textContent=num(state.artists)+(state.artists===1?' artist':' artists')+' · '+num(state.links)+(state.links===1?' connection':' connections')
    for(const btn of years){
      if(dirty)btn.textContent=innerWidth<620?btn.title.slice(2):btn.title
      const active=String(year===btn.title)
      if(btn.getAttribute('aria-current')!==active)btn.setAttribute('aria-current',active)
    }
    rank(state.leaders,playing&&!dirty&&!still)
    scene.draw(state,time,still,boost?4:rate,!playing)
    dirty=false
  }
  let wasPlaying=false
  function suspend(){wasPlaying=playing;playing=false;dirty=true;release();controls()}
  // The report has already suspended playback. A visit can return to this
  // exact position, unlike a fresh Play request, which resets the timeline.
  function leaveForOrbit(){
    const position=time,speed=rate,running=wasPlaying
    dialog.close()
    return ()=>{
      prepare()
      rate=speed;wasPlaying=running;playing=false
      seek(position)
      dialog.showModal()
    }
  }
  return {
    draw,get active(){return dialog.open},
    suspend,leaveForOrbit,
    resume(){playing=wasPlaying;previous=0;controls()}
  }
}
