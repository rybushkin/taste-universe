import {makeInput,makeHints,flightKey,wheelTravel} from './input.mjs'
import {indexCrossings} from './crossings.mjs'
import {makeCrossingLayer} from './crossing-layer.mjs'
import {label,profile} from './context.mjs'
import {insights} from './insights.mjs'
import {makeCharts} from './charts.mjs'
import {makeDiscoveries} from './discovery.mjs'
import {loadLibrary} from '../library.mjs'
import {makeNavigation} from './navigation.mjs'
import {makeTrail} from './trail.mjs'
import {makeArcs} from './arcs.mjs'
import {explain,describe,category} from './evidence.mjs'
import {makeScanner,planetPairs,curve} from './scan.mjs'
import {makeRoutes} from './routes.mjs'
import {PerspectiveCamera, Vector3} from 'three'
import {arrange, Pilot,V,yearRadius,viewpoint,arrivalShot} from './world.mjs'
import {makeAtlas} from './atlas.mjs'
import {makeVoid} from './void.mjs'
import {makeFlyby} from './flyby.mjs'
import {makeSky} from './sky.mjs'
import {makeReplay} from './replay.mjs'
import {makeIntro} from './intro.mjs'
import {distance,duration,example,listeningLinks} from './listening.mjs'
const $=id=>document.getElementById(id)
const icon=name=>ICONS[name]
document.querySelectorAll('[data-icon]').forEach(n=>n.outerHTML=icon(n.dataset.icon))
const esc=value=>String(value??'').replace(/[&<>"']/g,x=>'&#'+x.charCodeAt(0)+';')
const num=n=>n.toLocaleString('en-US')
const storeKey='taste.flight.01'
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const count=(n,label)=>num(n)+' '+label+(n===1?'':'s')
const row=(action,id,title,sub,trail=icon('arrow-up-right'))=>'<button class="row" data-'+action+'="'+id+'"><span><strong>'+esc(title)+'</strong><small>'+esc(sub)+'</small></span>'+trail+'</button>'
const summary=str=>'<p class="summary">'+esc(str)+'</p>'
const chip=str=>'<span class="chip">'+esc(str)+'</span>'
const external=(href,title,sub,selected=false)=>document.body.dataset.source==='demo'&&href.startsWith('https://open.spotify.com/track/')?
  '<div class="row" tabindex="-1"'+(selected?' aria-current="true"':'')+'><span><strong>'+esc(title)+'</strong><small>'+esc(sub)+'</small></span></div>':'<a class="row" href="'+esc(href)+'" target="_blank" rel="noopener noreferrer"'+
  (selected?' aria-current="true"':'')+'>'+(selected?icon('disc-3'):'')+
  '<span><strong>'+esc(title)+'</strong><small>'+esc(sub)+'</small></span>'+icon('arrow-up-right')+'</a>'
const canvas=$('sky'),dialog=$('panel'),content=$('content')
let timer
function notice(str,ms=3300){
  clearTimeout(timer);$('notice').hidden=false;$('notice').textContent=str
  timer=setTimeout(()=>$('notice').hidden=true,ms)
}
async function start(){
  const {artists,years,plays,genres,guests=[],styles,stats,albums,history:listens,isDemo}=await loadLibrary()
  $('lens').hidden=!isDemo
  arrange(artists)
  const byName=new Map(artists.map(a=>[a.name,a])),home=artists.reduce((a,b)=>duration(b,-1)>duration(a,-1)?b:a)
  const cam=new PerspectiveCamera(55,innerWidth/innerHeight,.04,1850)
  const pilot=new Pilot(cam,home),sky=makeSky(canvas,artists,cam)
  let storage
  try{storage=localStorage}catch{}
  const params=new URLSearchParams(location.search)
  let personal=!isDemo||params.get('mode')!=='discovery'
  let sessions
  const linksFor=a=>personal?(sessions??=listeningLinks(artists,listens.pairs))(a,year):a.links
  const flyby=makeFlyby(sky.visitor,artists,params.get('flyby')==='1')
  const discovery=makeDiscoveries(artists,guests,storage,innerWidth,innerHeight)
  for(const a of discovery.opened)byName.set(a.name,a)
  let memory={}
  try{memory=JSON.parse(localStorage.getItem(storeKey)||'{}')||{}}catch{}
  const found=new Set(memory.found||[]),done=new Set(memory.done||[])
  const save=()=>{try{localStorage.setItem(storeKey,JSON.stringify({found:[...found],done:[...done]}))}catch{}}
  const known=a=>a.guest?a.id>=0:!a.hidden||found.has(a.id)
  const title=a=>known(a)?a.name:'Unknown signal'
  const tally=a=>year<0?a.plays:a.years[year]
  const arcs=makeArcs(()=>{
    stopMotion();preview();scan.stop()
    if(pilot.trip)pilot.cancel()
    pilot.v.set(0,0,0)
    mouse=hover=null
    $('notice').hidden=true
    $('game').focus({preventScroll:true})
  },reduced)
  const lookupCrossings=indexCrossings(artists,guests,styles)
  const emptyGraph={from:new Map(),into:new Map(),all:[]}
  const crossings=makeCrossingLayer(arcs,()=>personal?emptyGraph:lookupCrossings(context(),year),cross)
  const scan=makeScanner(arcs,crossings)
  const history=makeTrail(artists,genres,arcs)
  let focus=home,departure=home,localLinks=home.links,year=-1,mode='',mission=null,step=0,wasFree=false
  let hover=null,mouse=null,drag=null,pointer=null,wheel=0
  let width,height,focal,time=0,prev=0,frame=[],near=home
  const input=makeInput(),hints=makeHints(input),results=new Set()
  const preview=makeRoutes($('artistRoutes'),artists,genres,follow,arcs,localEdge,linksFor)
  let comparison,comparisonYear
  function context(){
    if(comparisonYear!==year){
      comparison=profile(styles,year)
      comparison.personal=personal
      comparison.paths=personal?listens.paths[year+1]:[]
      comparison.ms=(year<0?stats.all:stats.annual[year]).ms
      comparison.period=year>=0?years[year]:years.length===1?years[0]:years[0]+' – '+years.at(-1)
      comparison.year=year
      comparisonYear=year
    }
    return comparison
  }
  const views=insights({panel,esc,summary,row,external,chip,artists,years,genres,stats,albums,context,getYear:()=>year})
  const charts=makeCharts({panel,esc,artists,replay:listens.replay,summary:()=>analytics(),
    visit:(artist,period)=>flyFromReport({artist},period),
    visitGenre:(name,period)=>flyFromReport({genre:genres.indexOf(name)},period)})
  const atlas=makeAtlas(sky.map,artists,genres,{go:landFromMap,shotFor,openArtists,openPairs,openGenres,openStyles,preview,scan,arcs,history,context,linksFor,openPoint:views.point,directory:views.directory,openList:views.recordings,visit:fly})
  const hole=makeVoid(sky.horizon,cam,artists,{year:()=>year,years,reduced,input,
    visit:a=>atlas.active?landFromMap(a):fly(a,true),
    guide:()=>atlas.scanSource?.name||title(departure),pause(){
    arcs.cancel();scan.stop();preview();flyby.stop();stopMotion(true)
    pilot.v.set(0,0,0)
    mouse=hover=pointer=null
    $('notice').hidden=true
  }})
  $('blackHole').onclick=()=>hole.open()
  const intro=makeIntro(sky.map,{artists,styles,listens,stats:stats.all,years},reduced,()=>views.guide(1))
  const replay=makeReplay(sky.map,artists,listens.replay,()=>{
    releaseControls()
    scan.stop();preview();hole.dismiss()
    $('notice').hidden=true
  },(artist,recent,paused)=>{
    const format=(day,options)=>new Date(day*86400000).toLocaleDateString('en-GB',{...options,month:'long',year:'numeric',timeZone:'UTC'})
    const period=format(recent.day),current=period===format(paused)
    let html=chip((current?'Listening in ':'Last heard in ')+period)+
      summary(count(recent.tracks.length,'track')+' · '+count(recent.plays,'play')+' · '+(current?'Up to ':'Paused on ')+format(paused,{day:'numeric'}))
    for(const {track,count:n,day} of recent.tracks){
      const t=artist.tracks[track]
      html+=external('https://open.spotify.com/track/'+encodeURIComponent(t.track),t.title,
        [format(day,{day:'numeric'}),count(n,'play'),t.album].filter(Boolean).join(' · '))
    }
    panel('historyTracks',artist.name,html)
  })
  let replayPeriod=-1
  function analytics(metric,section=null){
    if(replay.active)views.analytics(metric,replayPeriod,profile(styles,replayPeriod),section)
    else views.analytics(metric,year,context(),section)
  }
  $('replayStats').onclick=()=>{
    replayPeriod=-1
    replay.suspend()
    analytics(undefined,0)
  }
  let landedAt=0
  const navigation=makeNavigation(),viewState=$('game').dataset
  let reportReturn=null
  function flyFromReport({artist,genre,track,release,trigger=document.activeElement},period){
    if(!artist&&!genres[genre])return
    // Keep one return point, separate from the history of physical orbits.
    // Retain the report nodes so selects, expanded lists and focus survive.
    const type=mode,nodes=[...content.children],top=content.scrollTop
    const detail=content.querySelector('#chartDetail[open]'),detailTop=detail?.scrollTop
    detail?.close()
    const resumeReplay=replay.active?replay.leaveForOrbit():null
    // The map supports years and All. A monthly selection maps to its year.
    const selected=period?years.indexOf(Number(period.split('-')[0])):(resumeReplay?replayPeriod:year)
    const destination=selected>=0&&(!artist||(track?track.counts:artist.years)[selected])?selected:-1
    reportReturn={
      label:'Analytics',
      pendingList:track||release?{track,release}:null,
      matches:map=>artist ? !map&&focus===artist : map?.level===1&&map.sector===genre,
      restore(){
        resumeReplay?.()
        panel(type,'Analytics','')
        content.replaceChildren(...nodes)
        content.scrollTop=top
        if(detail){
          detail.showModal()
          detail.scrollTop=detailTop
        }
        if(content.contains(trigger))trigger.focus({preventScroll:true})
      }
    }
    if(year!==destination)setYear(destination)
    delete viewState.backTarget
    if(artist)return fly(artist)
    dialog.close()
    scan.stop()
    if(!atlas.active)showMap(atlas.origin(focus),!pilot.dock,true)
    else{
      $('notice').hidden=true
      $('game').focus({preventScroll:true})
    }
    if(year>=0&&!atlas.data.groups[genre].members.size)setYear(-1)
    atlas.travelToGenre(genre)
  }
  function rememberView(){
    const map=atlas.active&&atlas.snapshot()
    if(reportReturn?.pendingList&&!atlas.active&&!pilot.trip&&!pilot.dock)reportReturn=null
    const stable=atlas.active?!!map:!!pilot.dock&&!arcs.busy
    if(!stable){delete viewState.backTarget;return}
    navigation.visit(map?{key:map.key,label:map.label,year,map}:
      {key:'artist/'+focus.id,label:title(focus),year,artist:focus,shot:pilot.shot})
    if(reportReturn&&!reportReturn.matches(map))reportReturn=null
    const target=(reportReturn||navigation.previous)?.label||''
    if(viewState.backTarget!==target)viewState.backTarget=target
  }
  function goBack(){
    if(!viewState.backTarget)return
    if(reportReturn){
      const {restore}=reportReturn
      reportReturn=null
      if(dialog.open)dialog.close()
      rememberView()
      restore()
      return
    }
    const to=navigation.begin()
    if(!to)return
    delete viewState.backTarget
    arcs.cancel();scan.stop();preview();stopMotion()
    hover=mouse=null
    $('notice').hidden=true
    $('game').focus({preventScroll:true})
    if(to.year!==year)setYear(to.year)
    if(to.map){
      if(!atlas.active)showMap(atlas.origin(focus),false,true)
      atlas.restore(to.map)
    }else if(atlas.active){
      if(atlas.group!==null&&!to.artist.hidden&&tally(to.artist))atlas.travel(to.artist)
      else landFromMap(to.artist)
    }else fly(to.artist)
  }
  function crossing(a,b,reason,genre){
    return {from:atlas.address(a),to:atlas.address(b,genre),reason}
  }
  function cross(r,back){
    const from=atlas.address(r.host)
    const to={genre:Math.max(0,genres.indexOf(r.style.family)),style:label(r.style.name),catalogue:r.name,point:r.id}
    const step={from:back?to:from,to:back?from:to,reason:r.reason}
    if(!atlas.active)showMap(atlas.origin(focus),false,true)
    atlas.cross(r,back,step)
  }
  function follow(source,d,origin){
    const target=d.artist
    const step=crossing(source,target,d.reason,genres.indexOf(d.genre))
    if(!atlas.active){fly(target,false,step);return}
    if(d.local){atlas.travel(target,step);return}
    mouse=hover=null
    const from=genres[atlas.group]||origin
    const path=from===d.genre?d.genre:from+'  →  '+d.genre
    atlas.follow(target,genres.indexOf(d.genre),{source,reason:d.label,step})
    notice(path+'  ·  '+target.name,3800)
  }
  function shotFor(a){
    if(navigation.returning?.artist===a)return navigation.returning.shot
    if(reduced.matches)return null
    return arrivalShot(pilot.shot,a.p.x-focus.p.x,a.p.y-focus.p.y)
  }
  function landFromMap(a,route,shot=shotFor(a)){
    arcs.cancel()
    atlas.hide();stopMotion();pilot.park(a,shot);near=a;hover=null;landedAt=performance.now()
    for(const b of artists)b.r=b.toR
    arrive(a,personal||a===focus||!!route);$('game').focus({preventScroll:true})
    if(route&&mission===null)notice(route.source.name+'  →  '+a.name+'  ·  '+route.reason)
  }
  function showMap(genre=null,direct=false,manual=false){
    preview()
    stopMotion();hover=mouse=null
    $('notice').hidden=true
    $('game').focus({preventScroll:true})
    atlas.show(genre,focus.guest?artists[focus.host]:focus,year,direct,manual,pilot.shot)
    canvas.style.cursor='grab'
  }
  function toggleMap(){
    if(!atlas.active)showMap()
    else if(atlas.wide||atlas.group!==null)atlas.out()
    else if(atlas.hasOrbit)landFromMap(focus)
    else atlas.world()
  }
  function openGenres(data){
    const html=summary('Select a galaxy to fly in. Each play is split equally across its genre tags’ families. Sizes show your share of listening.')+
      [...data.groups].sort((a,b)=>b.weight-a.weight).map(g=>row('choose',g.id,g.name,count(g.members.size,'artist')+' · '+(g.share*100).toFixed(2)+'%')).join('')
    panel('genres','Genres',html)
  }
  function openStyles(g){
    panel('styles',g.name+' / Subgenres',
      summary(count(g.styles.length,'subgenre')+' · '+(years[year]||'All years')+' · Unspecified groups tracks without a finer tag.')+
      '<input type="search" id="query" aria-label="Filter subgenres" placeholder="Find a subgenre"><div id="results"></div>')
    const input=$('query')
    input.oninput=()=>{
      const q=input.value.toLowerCase().trim()
      $('results').innerHTML=g.styles.map((s,i)=>s.name.toLowerCase().includes(q)?
        row('subgenre',i,s.name,count(s.list.length,'artist')+' · '+count(s.plays,'play')):'').join('')||summary('No matching subgenres.')
    }
    input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('results').querySelector('button')?.click()}}
    input.oninput()
  }
  function openArtists(g,b){
    const list=b?g.list.filter(id=>b.members.has(id)):g.list
    panel('members',b?g.name+' × '+b.name:g.name+' / Artists',
      summary(b?count(list.length,'artist')+' in both genres. Counts are for each genre separately.':count(list.length,'artist')+' · '+(years[year]||'All years')+' · Plays within this genre')+
      '<input type="search" id="query" aria-label="Filter artists" placeholder="Find an artist"><div id="results"></div>')
    const input=$('query')
    let limit=60
    function filter(){
      const term=input.value.trim().toLowerCase()
      const filtered=list.filter(id=>artists[id].name.toLowerCase().includes(term))
      $('results').innerHTML=filtered.slice(0,limit).map(id=>row('visit',id,artists[id].name,b?g.name+' '+num(g.members.get(id))+' · '+b.name+' '+num(b.members.get(id)):count(g.members.get(id),'play'))).join('')+
        (filtered.length>limit?'<button class="primary" id="more">Show more</button>':filtered.length?'':summary('No matching artists.'))
      if($('more'))$('more').onclick=()=>{limit+=100;filter()}
    }
    input.oninput=()=>{limit=60;filter()}
    input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('results').querySelector('button')?.click()}}
    filter()
  }
  function openPairs(data,id,network){
    if(network){
      const subtitle=personal?'Artists you listened to back to back in either order. The date and tracks show the most recent pair.':'Shared recordings, remixes and production credits between artists on this map.'
      const list=network.map(({a,b,reason})=>row('routeto',a.a.id+'/'+b.a.id,a.a.name+' → '+b.a.name,reason))
      panel('pairs',$('mapTitle').textContent+' / '+(personal?'My music':'Discovery'),summary(subtitle)+
        (list.join('')||summary('No links between these planets for the selected period.')))
      return
    }
    const title=id===null?'Genre connections':genres[id]+' / Connections'
    const pairs=data.edges.filter(e=>id===null||e.a===id||e.b===id)
    const html=summary('An arc connects genres with shared artists in your history. The overview shows the strongest links. Select a pair to see the artists.')+
      pairs.map(e=>row('pair',e.a+'-'+e.b,genres[e.a]+' × '+genres[e.b],count(e.ids.length,'shared artist'))).join('')
    panel('pairs',title,html)
  }
  $('pathKey').onclick=()=>{
    const {paths,items}=context()
    const intro=summary('These styles followed each other in your listening history. Both tracks played for at least 30 seconds with a gap of up to 10 minutes. Counts include both directions. Follow the latest pair to its destination.')
    const rows=[...paths].sort((a,b)=>b[2]-a[2]).map(([from,to,n,x,z,i,j,day])=>{
      const {reason}=describe(artists[x],artists[z],example(artists,x,z,i,j,day,n))
      return row('dive',to,label(items[from].name)+' → '+label(items[to].name),reason)
    })
    panel('paths','Played back to back',intro+(rows.join('')||summary('No transitions between the leading styles this year.')))
  }
  const pairsFor=listeningLinks(artists,listens.pairs)
  const quests=artists.slice(0,4).map(a=>{
    const b=artists[pairsFor(a,-1)[0]?.to]
    return {name:a.name,blurb:b?'Follow the listening link to '+b.name:'Visit this artist’s orbit',
      path:b?[a.name,b.name]:[a.name],clues:b?['Find '+b.name+' in Connections']:[],
      end:b?a.name+' → '+b.name:'Visited '+a.name}
  })
  function updateQuest(){
    $('progress').textContent=done.size+'/'+quests.length
    const btn=$('objective')
    btn.hidden=mission===null
    if(mission===null)return
    const q=quests[mission]
    btn.innerHTML=icon('route')+esc(step===0?'Flying to '+q.path[0]:q.clues[step-1])
  }
  function finish(){
    notice('✓  '+quests[mission].end,6000)
    done.add(mission);save();mission=null;updateQuest()
  }
  function refreshLinks(){
    localLinks=linksFor(focus).filter(l=>year<0||artists[l.to].guest||artists[l.to].years[year])
  }
  function setLens(mine,initial=false){
    if(!isDemo)mine=true
    if(!initial&&personal===mine)return
    personal=mine
    $('game').dataset.lens=mine?'mine':'discovery'
    for(const button of $('lens').children)button.setAttribute('aria-pressed',String((button.dataset.lens==='mine')===mine))
    if(initial)return
    arcs.cancel();scan.stop();preview();mouse=hover=drag=null
    comparisonYear=orbitKey=null
    beaconKey=''
    refreshLinks()
    discovery.select(mine?null:focus,width,height,false,pilot.shot)
    if(atlas.active)atlas.changeLens()
    hud()
    $('game').focus({preventScroll:true})
  }
  for(const button of $('lens').children)button.onclick=()=>setLens(button.dataset.lens==='mine')
  function setYear(y){
    drag=null
    preview()
    scan.stop();year=y;refreshLinks()
    if(atlas.active)atlas.updateData(y)
    for(const a of artists){
      a.toR=yearRadius(a,year);a.dormant=!a.hidden&&tally(a)===0
      if(reduced.matches)a.r=a.toR
    }
    for(const b of $('years').children)b.setAttribute('aria-pressed',String(+b.dataset.year===year))
    hud()
  }
  function hud(){
    const a=pilot.trip?.a||focus, inTransit=!!pilot.trip
    const status=inTransit?'Travelling':pilot.dock?'In orbit':'Free flight'
    $('game').classList.toggle('free',!pilot.dock)
    $('game').classList.toggle('autopilot',inTransit)
    $('return').hidden=!!pilot.dock
    $('status').innerHTML=esc(status)+' <em>/</em> '+esc(a.guest?'Discovered':!known(a)?'Uncharted':genres[atlas.origin(a)])
    $('name').textContent=title(a);$('name').classList.toggle('long',title(a).length>(innerWidth<=760?11:15))
    const n=tally(a),nt=year<0?a.tracks.length:a.tracks.filter(t=>t.counts[year]).length
    $('stats').textContent=a.guest?'No plays under this name  ·  Found via '+artists[a.host].name:a.hidden?known(a)?'Discovered  ·  No plays under this name':'Outside your listening history':
      count(n,'play')+'  ·  '+count(nt,'track')+'  ·  '+(years[year]||years[0]+' – '+years.at(-1))+
      (personal?'  ·  '+distance(duration(a,year)):'')
    $('info').querySelector('span').textContent=a.hidden?'Profile':'Tracks'
    $('actions').style.visibility=inTransit?'hidden':'visible'
    wasFree=!pilot.dock
    signalCount()
  }
  function signalCount(){
    const remaining=pilot.dock?discovery.remaining:0
    $('signalsLeft').hidden=!remaining
    $('signalsLeft').textContent=count(remaining,'signal')
    $('signalsLeft').dataset.count=remaining
    $('scan').title=remaining?'Scan · '+count(remaining,'undiscovered artist')+' · Space':'Scan · Space'
  }
  function arrive(a,initial=false,segment=null){
    const from=focus
    const via=localLinks.find(l=>l.to===a.id)
    if(pilot.dock===a)departure=a
    focus=a;refreshLinks()
    flyby.queue(time,a,localLinks,a!==from&&!navigation.returning&&mission===null,reduced.matches)
    discovery.select(personal?null:a,width,height,false,pilot.shot)
    if(a.hidden&&!a.guest&&!found.has(a.id)){
      found.add(a.id);save()
      notice('New project  ·  '+a.name+'  ·  Saved to this universe',4500)
    }else if(!initial&&a!==from&&navigation.returning?.artist!==a){
      if(via){
        const selected=segment&&via.works.find(w=>describe(from,a,w).reason===segment.reason)
        const info=selected?describe(from,a,selected):explain(from,a,year,via)
        notice(a.guest||from.guest?info.caption:info.label+'  ·  '+info.caption)
      }
      else if(a.echo)notice(a.echo.title+'  ·  '+num(a.echo.days)+' days between plays')
    }
    if(navigation.returning?.artist!==a&&mission!==null&&a.name===quests[mission].path[step]){
      step++
      if(step>=quests[mission].path.length)finish()
      else updateQuest()
    }
    sky.focus(a,genres[atlas.origin(a)],pilot.shot);hud()
  }
  function stopMotion(keepShift=false){
    input.clear(keepShift);wheel=0;drag=null
    hints({moving:false})
  }
  function brake(){
    if(reportReturn?.pendingList)reportReturn=null
    stopMotion()
    preview()
    if(atlas.active)atlas.pause()
    else{pilot.v.set(0,0,0);if(pilot.trip)pilot.cancel();hud()}
  }
  function visitNeighbor(a,work=null){
    const l=localLinks.find(l=>l.to===a.id)
    const why=work?describe(focus,a,work):l&&explain(focus,a,year,l)
    fly(a,false,why?crossing(focus,a,why.reason):null)
  }
  function fly(a,immediate=false,segment=null,shot){
    if(!a||a.guest&&!known(a))return
    preview()
    if(atlas.active){dialog.close();if(tally(a)&&!a.hidden)atlas.travel(a,segment);else landFromMap(a);return}
    dialog.close();$('game').focus({preventScroll:true});stopMotion();mouse=null;hover=null;scan.stop();$('notice').hidden=true
    pilot.fly(a,immediate||reduced.matches||pilot.dock===a,shot??shotFor(a))
    if(pilot.dock){arrive(a,false,segment);history.record(segment)}
    else{pilot.trip.segment=segment;hud()}
  }
  let reported=false,orbitKey=null,nearbyLinks=[]
  const scanSource=()=>atlas.active?atlas.scanSource:focus.screen
  function scanNow(){
    preview()
    if(!personal&&!atlas.active&&pilot.dock)discovery.select(focus,width,height,true,pilot.shot)
    scan.start(reduced.matches,scanSource(),focal)
    reported=false
    $('game').focus({preventScroll:true})
    if(!atlas.active)$('notice').hidden=true
  }
  function localEdge(a,b,reason){
    if(!atlas.active)return orbitEdge(a,b,reason)
    return {from:a.name,to:b.name,reason,fixed:true,map:true,go:()=>atlas.travel(b,crossing(a,b,reason))}
  }
  function orbitEdge(a,b,reason,fixed=true){
    let shot
    const target=reverse=>reverse?a:b
    return {a:a.screen,b:b.screen,trim:true,fixed,from:title(a),to:title(b),reason,
      landing:reverse=>{shot=shotFor(target(reverse));return viewpoint(target(reverse),cam.aspect,shot)},
      go:reverse=>fly(target(reverse),true,crossing(target(!reverse),target(reverse),reason),shot)}
  }
  function outbound(link){
    const target=artists[link.to]
    return {...orbitEdge(focus,target,explain(focus,target,year,link).reason),weight:.6}
  }
  // Draw only the local connections whose two ends are actually in the view.
  // The same projected arcs handle the glow and pointer targets during scans.
  const orbitLinks=$('orbitLinks'),directions=new Map()
  function nearby(){
    if(scan.active||pilot.trip||arcs.busy)return
    let i=0
    const a=focus.screen
    if(a.z>0&&a.x>0&&a.x<width&&a.y>0&&a.y<height)for(const l of localLinks){
      const target=artists[l.to],b=target.screen
      if(!known(target)||b.z<=0||b.r<(target.guest?5:14)||b.x<0||b.y<0||b.x>width||b.y>height)continue
      const bend=i%2?-.12:.12
      const d=curve(a,b,bend,true)
      if(!d)continue
      let g=orbitLinks.children[i++]
      if(!g){
        g=document.createElementNS(orbitLinks.namespaceURI,'g')
        g.innerHTML='<path class="wire"/><path class="sensor"/>'
        arcs.pulse(g.firstElementChild)
        arcs.bind(g.lastElementChild,()=>g.edge)
        orbitLinks.append(g)
      }
      directions.set(target.id,{a,b,bend})
      g.edge=outbound(l)
      if(g.firstElementChild.getAttribute('d')!==d)for(const path of g.children)path.setAttribute('d',d)
    }
    while(orbitLinks.children.length>i)orbitLinks.lastElementChild.remove()
  }
  function scanOrbit(){
    const links=[]
    const origin=focus.screen
    const here=origin.z>0&&origin.x>=0&&origin.x<=width&&origin.y>=0&&origin.y<=height
    if(here&&pilot.dock)for(const a of discovery.group){
      // Until contact, reveal the path only. No name or destination in the hit layer.
      links.push(known(a)?outbound(localLinks.find(l=>l.to===a.id)):
        {a:origin,b:a.screen,trim:true,secret:true,weight:.55})
    }
    if(here)for(const l of localLinks){
      const target=artists[l.to]
      if(target.guest||!results.has(target))continue
      links.push(outbound(l))
    }
    const nodes=[...results].filter(known)
    const key=[personal,year,...nodes.map(a=>a.id)].join('/')
    if(key!==orbitKey){
      orbitKey=key
      nearbyLinks=planetPairs(nodes.map(a=>({a})),year,linksFor).map(edge=>{
        const a=edge.a.a,b=edge.b.a
        return {...orbitEdge(a,b,edge.reason,false),weight:edge.weight}
      })
    }
    links.push(...nearbyLinks.slice(0,here?3:7))
    if(here)for(const b of beacons.querySelectorAll('button')){
      const duplicate=crossings.replaces(artists[+b.dataset.beacon].name)
      b.classList.toggle('covered',duplicate)
      if(duplicate)continue
      const r=b.getBoundingClientRect()
      const target={x:r.left+22,y:r.top+r.height/2,r:17}
      b.classList.toggle('scanHit',scan.reached(target))
      links.push({...b.route,b:target})
    }
    const bodies=[...results].map(a=>a.screen)
    if(here)bodies.push(origin)
    scan.draw('orbit',links,bodies,here&&pilot.dock&&tally(focus)?
      {key:'orbit/'+focus.id,disks:true,sources:[{point:origin,ids:[focus.id]}]}:null)
    if(reported)return
    if(pilot.dock&&discovery.total){reported=true;return}
    const secret=[...results].find(a=>!known(a)&&scan.reached(a.screen))
    if(secret)reported=true
    else if(!scan.wave.ring){
      if(!localLinks.length&&here)notice((personal?'No back-to-back plays for ':'No shared credits found for ')+title(focus))
      else if(!results.size&&!links.length)notice('No planets ahead · Turn around or press H')
      reported=true
    }
  }
  function panel(type,heading,html){
    if(type==='analytics'||type==='charts')reportReturn=null
    $('trackBack').hidden=true
    arcs.cancel();preview();stopMotion();hover=mouse=null
    mode=type;dialog.dataset.type=type;$('heading').textContent=heading;content.innerHTML=html;content.scrollTop=0
    if(!dialog.open)dialog.showModal()
  }
  function search(){
    const opened=discovery.opened.reverse()
    let discoveriesOnly=false
    const filters=opened.length?'<div class="creditFilters" id="searchFilters"><button aria-pressed="true">All</button><button id="onlyDiscovered" aria-pressed="false">Discovered · '+num(opened.length)+'</button></div>':''
    panel('search','Find an artist','<input type="search" id="query" aria-label="Artist name" autocomplete="off" placeholder="Search '+num(artists.filter(known).length)+' artists">'+filters+'<div id="results"></div>')
    const input=$('query')
    function results(){
      const term=input.value.trim().toLowerCase()
      const all=(discoveriesOnly?opened:artists).filter(a=>known(a)&&a.name.toLowerCase().includes(term))
      if(term)all.sort((a,b)=>a.name.toLowerCase().indexOf(term)-b.name.toLowerCase().indexOf(term)||a.name.length-b.name.length)
      const list=all.slice(0,60)
      $('results').innerHTML=(term?chip(count(all.length,'match').replace('matchs','matches')):chip(discoveriesOnly?'Recently discovered':'Most played · All years'))+
        list.map(a=>row('fly',a.id,a.name,a.guest?'Discovered via '+artists[a.host].name:a.family+' · '+count(a.plays,'play'))).join('')+
        (all.length?'':summary('Try another artist or a shorter name.'))
    }
    if(filters)$('searchFilters').onclick=e=>{
      const button=e.target.closest('button')
      if(!button)return
      discoveriesOnly=button.id==='onlyDiscovered'
      for(const b of $('searchFilters').children)b.setAttribute('aria-pressed',String(b===button))
      results()
    }
    input.oninput=results
    input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('results').querySelector('button')?.click()}}
    input.focus();results()
  }
  function openTrail(){
    const label=p=>p.catalogue?p.catalogue+' · '+p.style:p.artist!=null?title(artists[p.artist]):p.style||genres[p.genre]
    const rows=history.steps.map(({from,to,reason},i)=>
      '<div class="row line trailRow"><b class="mono">'+String(i+1).padStart(2,'0')+'</b><span><strong>'+
      esc(label(from))+' → '+esc(label(to))+'</strong><small>'+esc(reason)+'</small></span></div>')
    panel('trail','Your trail',summary(count(rows.length,'flight')+' · This tab. Numbers on the map show the most recent flight on each route.')+
      rows.join('')+'<button class="primary" data-clear-trail>Clear trail</button>')
  }
  function connections(){
    if(personal){
      const intro=summary('Artists you played back to back, in either order. The latest pair of tracks is shown. Select an artist to fly there.')
      const filter=localLinks.length>12?'<input id="query" type="search" aria-label="Filter listening history" placeholder="Find an artist or track">':''
      panel('links',focus.name+' / My music',intro+filter+'<div id="sessions"></div>')
      const render=()=>{
        const q=$('query')?.value.trim().toLowerCase()||''
        const matches=localLinks.filter(l=>[artists[l.to].name,l.works[0].title,l.works[0].next].some(s=>s.toLowerCase().includes(q)))
        $('sessions').innerHTML=matches.map(l=>{
          const a=artists[l.to],why=explain(focus,a,year,l)
          return row('fly',a.id,a.name,why.reason)
        }).join('')||summary(q?'No matches.':'No consecutive plays in this period. Try another year.')
      }
      if(filter)$('query').oninput=render
      render()
      return
    }
    const filters=['All','Recordings','Remixes & edits','Production']
    const hasGuests=localLinks.some(l=>artists[l.to].guest)
    const visible=filters.filter((name,i)=>!i||localLinks.some(l=>l.works.some(w=>category(w.role)===name)))
    if(hasGuests)visible.splice(1,0,'Discovered')
    const searchBox=localLinks.length>12?'<input id="query" type="search" aria-label="Filter credits" placeholder="Find an artist or track">':''
    const html=localLinks.length?
      searchBox+'<div class="creditFilters" role="group" aria-label="Credit type">'+visible.map((name,i)=>
        '<button aria-pressed="'+(!i)+'" data-filter="'+esc(name)+'">'+esc(name)+'</button>').join('')+'</div><div id="credits"></div>':
      summary(year>=0&&focus.links.length?'No credited artists in this year. Select All on the timeline to see every connection.':
        'No shared recording, remix or production credit found with another artist in your library.')
    const hint=pilot.dock&&discovery.remaining?row('discover',1,'Scan for '+count(discovery.remaining,'artist'),'Joint recordings & remixes beyond your library',icon('radar')):''
    panel('links',focus.name+' / Connections',hint+html)
    if(!localLinks.length)return
    function render(filter){
      const q=($('query')?.value||'').trim().toLowerCase()
      const list=localLinks.map(l=>{
        const artist=artists[l.to].name.toLowerCase().includes(q)
        const works=l.works.filter(w=>(filter==='All'||filter==='Discovered'&&artists[l.to].guest||category(w.role)===filter)&&
          (artist||w.title.toLowerCase().includes(q)))
        return {l,works}
      }).filter(item=>item.works.length)
      const entry=(l,w)=>{
        const a=artists[l.to],why=describe(focus,a,w)
        if(w.source==='demo')return '<div class="work"><button class="row" data-credit="'+a.id+'" data-work="'+l.works.indexOf(w)+'">'+
          '<span><strong>'+esc(a.name)+'</strong><small>'+esc(why.reason)+' · Demo</small></span>'+icon('arrow-up-right')+'</button></div>'
        const source=new URL(w.source)
        const text=why.reason.replace(/\n(?:MusicBrainz · Recording credits|Spotify · Track credits)$/,'')
        const origin=source.hostname==='open.spotify.com'?'Spotify':source.hostname==='musicbrainz.org'?'MusicBrainz':source.hostname.replace(/^www\./,'')
        return '<div class="work"><button class="row" data-credit="'+a.id+'" data-work="'+l.works.indexOf(w)+'">'+
          '<span><strong>'+esc(a.name)+'</strong><small>'+esc(text)+'</small></span>'+icon('arrow-up-right')+'</button>'+
          '<a href="'+esc(source.href)+'" target="_blank" rel="noopener noreferrer">'+esc(origin)+' ↗</a></div>'
      }
      $('credits').innerHTML=summary(list.length?count(list.length,'artist')+' · Select a credit to fly there.':'No matches. Try a different name or credit type.')+list.map(({l,works},i)=>
        '<div class="creditGroup">'+entry(l,works[0])+(works.length>1?'<details data-list="'+i+'"><summary>+'+(works.length-1)+' more '+(works.length===2?'credit':'credits')+'</summary></details>':'')+'</div>').join('')
      for(const details of $('credits').querySelectorAll('details')){
        details.ontoggle=()=>{
          if(!details.open||details.children.length>1)return
          const {l,works}=list[+details.dataset.list]
          details.insertAdjacentHTML('beforeend',works.slice(1).map(w=>entry(l,w)).join(''))
        }
      }
    }
    const bar=content.querySelector('.creditFilters')
    if(searchBox)$('query').oninput=()=>render(bar.querySelector('[aria-pressed=true]').dataset.filter)
    bar.onclick=e=>{
      const b=e.target.closest('button')
      if(!b)return
      for(const item of bar.children)item.setAttribute('aria-pressed',String(item===b))
      render(b.dataset.filter);content.scrollTop=0
    }
    render('All')
  }
  function openRelease(release){
    const artist=artists[release.artist]
    const records=new Map(artist.tracks.map(t=>[t.track,t]))
    let html=`<div class="touchArt releaseHead"${release.art?` style="--cover:url('${release.art}')"`:''}>
      ${release.art?`<img src="${release.art}" alt="">`:`<span class="missingArt">${icon('disc-3')}</span>`}
      <div><span class="mono">Album / ${years[year]||'All years'}</span>
      <strong>${esc(release.title)}</strong><small>${count(release.plays,'play')} · ${(release.ms/36e5).toFixed(1)} h</small></div></div>`
    html+=chip(count(release.tracks.length,'track')+(isDemo?' · Demo':' · Open in Spotify'))
    for(const [i,id] of release.tracks.entries()){
      html+=external('https://open.spotify.com/track/'+encodeURIComponent(id),records.get(id).title,count(release.counts[i],'play'))
    }
    panel('info',artist.name,html)
    $('notice').hidden=true
    $('trackBack').hidden=false
    $('trackBack').focus({preventScroll:true})
    content.scrollTop=0
  }
  function info(album,selectedTrack){
    const a=focus
    if(a.guest){
      const works=a.links.map(l=>{
        const host=artists[l.to],w=l.works[0],detail=describe(a,host,w)
        return row('fly',host.id,host.name,detail.reason)+
          external(w.source,detail.caption,(w.source.includes('musicbrainz.org')?'MusicBrainz':'Spotify')+' · Recording credits')
      })
      panel('info',a.name,summary('No plays of 30 seconds or more under this name in your archive. You may have heard this artist on another track.')+
        external('https://open.spotify.com/'+(a.key.length===22?'artist/'+a.key:'search/'+encodeURIComponent(a.name)),'Find on Spotify','Open in a new tab')+
        chip('Works with artists in your library')+works.join(''))
      return
    }
    if(a.hidden){
      const url=a.source?.startsWith('https://musicbrainz.org/')?a.source:'https://open.spotify.com/search/'+encodeURIComponent(a.name)
      panel('info',a.name,summary('No plays credited to this project in your archive.')+
        external('https://open.spotify.com/search/'+encodeURIComponent(a.name),'Find on Spotify','Open in a new tab')+
        external(url,'MusicBrainz','Artist credits')+chip('Members in your library')+
        (a.members||[]).map(id=>row('visit',id,artists[id].name,'Member')).join(''))
      return
    }
    const e=a.echo
    const tracks=a.tracks.filter(t=>(!album||t.album===album)&&(year<0||t.counts[year])).sort((x,y)=>year<0?y.n-x.n:y.counts[year]-x.counts[year])
    let html=summary(count(tally(a),'play')+' · '+(years[year]||'All years')+' · '+a.family)
    const top=a.topAlbum
    if(top&&(!album||album===top.title)){
      const plays=count(top.plays,'play')
      if(a.art){
        html+='<div class="touchArt" style="--cover:url(&quot;'+esc(a.art)+'&quot;)"><img src="'+esc(a.art)+'" alt="'+esc(a.name)+'">'+
          '<div><span class="mono">Most played · All years</span><strong>'+esc(top.title)+'</strong><small>'+plays+'</small></div></div>'
      }else html+=chip('Most played · All years')+summary(top.title+' · '+plays)
    }
    if(e)html+=chip('Echo · '+num(e.days)+' days between plays')+summary(e.title+' · '+e.from+' → '+e.to)
    html+='<div class="chart">'+years.map((y,i)=>'<button data-year="'+i+'" aria-pressed="'+(i===year)+'" aria-label="'+y+', '+a.years[i]+' plays"><span>'+a.years[i]+'</span><i style="height:'+(2+52*a.years[i]/Math.max(...a.years))+'px"></i>'+String(y).slice(2)+'</button>').join('')+'</div>'
    if(year!==-1||album)html+='<button class="primary" data-year="-1">All years & albums</button>'
    html+=chip(album||(isDemo?'Tracks · Demo':'Tracks · Open in Spotify'))
    if(!tracks.length)html+=summary('No plays in this period. Pick another year above.')
    for(const t of tracks)html+=external('https://open.spotify.com/track/'+encodeURIComponent(t.track),t.title,count(year<0?t.n:t.counts[year],'play')+' · '+t.album,t===selectedTrack)
    panel('info',a.name,html)
    if(selectedTrack){
      $('notice').hidden=true
      $('trackBack').hidden=false
      const selected=content.querySelector('.row[aria-current=true]')
      selected?.focus({preventScroll:true})
      selected?.scrollIntoView({block:'center',behavior:'instant'})
    }
  }
  function missions(){
    let html=summary('Choose a short flight through your archive. You can leave a mission and explore at any time.')
    if(mission!==null){
      const q=quests[mission]
      html+=chip('Current mission')+row('hint',mission,q.name,step===0?'Return to the starting planet':q.clues[step-1]+' Show next stop →')+
        '<button class="primary" data-stop="1">End mission</button>'
    }
    html+=chip('Flights · '+done.size+' / '+quests.length+' complete')
    html+=quests.map((q,i)=>row('quest',i,q.name,q.blurb,icon(done.has(i)?'check':'arrow-right'))).join('')
    panel('missions','Missions',html)
  }
  function controls(){views.guide()}
  function explore(){
    dialog.close()
    if(!atlas.active)showMap(null,true)
    atlas.world()
  }
  function visitBranch(id,style){
    dialog.close()
    if(!atlas.active)showMap(null,true)
    scan.stop()
    atlas.enter(id)
    const s=style&&atlas.data.groups[id].styles.find(s=>s.name===style)
    if(s)atlas.enterStyle(s)
  }
  content.onclick=e=>{
    const trackButton=e.target.closest('button[data-track]')
    if(trackButton&&(mode==='charts'||mode==='analytics')){
      const {trackArtist,track:trackId,trackPeriod}=trackButton.dataset
      const artist=artists[+trackArtist],track=artist?.tracks.find(t=>t.track===trackId)
      if(track)flyFromReport({artist,track,trigger:trackButton},trackPeriod)
      return
    }
    if(mode==='charts'){charts.click(e);return}
    const b=e.target.closest('button')
    if(!b)return
    const d=b.dataset
    if('charts'in d){charts.open(d.charts,years[replay.active?replayPeriod:year]);return}
    if(mode==='analytics'&&'album'in d){
      const release=albums[(replay.active?replayPeriod:year)+1][+d.album]
      if(release)flyFromReport({artist:artists[release.artist],release,trigger:b})
      return
    }
    if(mode==='analytics'&&'fly'in d){flyFromReport({artist:artists[+d.fly]});return}
    if(mode==='analytics'&&'family'in d){flyFromReport({genre:+d.family});return}
    if('hole'in d){dialog.close();hole.open();return}
    if('intro'in d){dialog.close();releaseControls();intro.open();return}
    if(replay.active&&('family'in d||'world'in d)){
      $('replay').close()
      setYear(replayPeriod)
    }
    if('period'in d){
      if(replay.active)replayPeriod=+d.period
      else setYear(+d.period)
      analytics()
      content.querySelector('[data-period="'+d.period+'"]').focus({preventScroll:true})
    }
    if('metric'in d){analytics(d.metric);content.querySelector('[data-metric="'+d.metric+'"]').focus({preventScroll:true})}
    if('report'in d){analytics(undefined,+d.report);content.querySelector('[data-report="'+d.report+'"]').focus({preventScroll:true})}
    if('family'in d)visitBranch(+d.family)
    if('import'in d)$('importer').showModal()
    if('guide'in d)views.guide(+d.guide)
    if('analytics'in d)views.analytics()
    if('world'in d)explore()
    if('list'in d)views.directory(d.list==='1')
    if('filterStyles'in d)views.filter(+d.filterStyles)
    if('point'in d)views.point(context().items[+d.point],mode==='directory'||!!content.querySelector('[data-list="1"]'))
    if('act'in d){dialog.close();atlas.selectAct(+d.act)}
    if('dive'in d){
      dialog.close();scan.stop();mouse=null
      if(!context().items[+d.dive].count)setLens(false)
      if(!atlas.active)showMap(null,true)
      atlas.dive(context().items[+d.dive])
      $('game').focus({preventScroll:true})
    }
    if('locate'in d){
      dialog.close();scan.stop();mouse=null
      if(!context().items[+d.locate].count)setLens(false)
      if(!atlas.active)showMap(null,true)
      atlas.locate(context().items[+d.locate])
      $('game').focus({preventScroll:true})
    }
    if('branch'in d){
      const s=context().items[+d.branch]
      const family=genres.indexOf(s.family)
      if(family>=0)visitBranch(family,s.branch)
    }
    if('discover'in d){dialog.close();scanNow()}
    if('subgenre'in d){dialog.close();atlas.enterStyle(atlas.data.groups[atlas.group].styles[+d.subgenre])}
    if('choose'in d){dialog.close();atlas.enter(+d.choose)}
    if('pair'in d){const [a,b]=d.pair.split('-').map(Number);openArtists(atlas.data.groups[a],atlas.data.groups[b])}
    if('routeto'in d){
      const [a,b]=d.routeto.split('/').map(id=>artists[+id])
      const evidence=explain(a,b,year,linksFor(a).find(l=>l.to===b.id))
      if(evidence)fly(b,false,crossing(a,b,evidence.reason))
    }
    if('visit'in d){dialog.close();fly(artists[+d.visit])}
    if('credit'in d){
      const a=artists[+d.credit],link=localLinks.find(l=>l.to===a?.id)
      if(link?.works[d.work])visitNeighbor(a,link.works[d.work])
    }
    if('fly'in d){
      const a=artists[+d.fly]
      if(mode==='links'||mode==='info')visitNeighbor(a)
      else fly(a)
    }
    if('clearTrail'in d){history.clear();dialog.close()}
    if('year'in d){setYear(+d.year);info()}
    if('quest'in d){setLens(true);mission=+d.quest;step=0;setYear(-1);updateQuest();fly(byName.get(quests[mission].path[0]))}
    if('hint'in d){dialog.close();fly(byName.get(quests[mission].path[step]))}
    if('stop'in d){mission=null;updateQuest();dialog.close()}
  }
  function resize(){
    // Resizing the drawing buffer clears the sky while the flight loop is paused.
    if(dialog.open&&mode==='charts')return
    arcs.cancel();scan.stop();preview()
    width=innerWidth;height=innerHeight;cam.aspect=width/height
    cam.updateProjectionMatrix();focal=height/2*cam.projectionMatrix.elements[5]
    sky.resize(width,height);atlas.resize(width,height)
    if(pilot.dock){
      pilot.park(pilot.dock)
      discovery.select(personal?null:pilot.dock,width,height,false,pilot.shot)
    }
    hud()
  }
  async function fullscreen(){
    try{if(document.fullscreenElement)await document.exitFullscreen();else await $('game').requestFullscreen()}
    catch{notice('Fullscreen is unavailable in this browser.')}
  }
  function recenter(){
    if(atlas.active){atlas.out();return}
    fly(focus,false,null,pilot.shot)
  }
  function reset(){
    reportReturn=null
    arcs.cancel();mission=null;updateQuest();setYear(-1);setLens(true)
    if(!atlas.active)showMap()
    atlas.world()
  }
  for(const logo of document.querySelectorAll('[data-home]'))logo.onclick=()=>{
    if(hole.active)hole.eject()
    else logo.closest('dialog')?.close()
    reset()
  }
  const actions={analytics:views.analytics,trailBtn:openTrail,mapBtn:toggleMap,status:()=>showMap(atlas.origin(focus)),help:controls,missions,objective:missions,search,scan:scanNow,full:fullscreen,links:connections,info:()=>info(),return:recenter,close:()=>dialog.close()}
  for(const [id,fn] of Object.entries(actions))$(id).onclick=fn
  $('trackBack').onclick=goBack
  $('years').innerHTML=['All',...years].map((y,i)=>'<button data-year="'+(i-1)+'" data-short="'+String(y).slice(-2)+'" aria-label="'+(i?y:'All years')+'">'+y+'</button>').join('')
  $('years').onclick=e=>{if(e.target.matches('button')){setYear(+e.target.dataset.year);if(e.detail)$('game').focus({preventScroll:true})}}
  dialog.onclick=e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}}
  dialog.onclose=()=>{
    // A track visit may already have reopened the report in this turn.
    if(dialog.open)return
    mode='';prev=performance.now()
    if(width!==innerWidth||height!==innerHeight)resize()
    if(replay.active)replay.resume()
  }
  document.onfullscreenchange=()=>$('full').innerHTML=icon(document.fullscreenElement?'shrink':'expand')
  const buttons={KeyB:()=>hole.open(),KeyU:toggleMap,KeyM:missions,KeyH:reset,KeyR:recenter,KeyF:fullscreen,Slash:search,Space:scanNow}
  window.addEventListener('keydown',e=>{
    if($('importer').open)return
    if(intro.active||replay.active||hole.active||mode==='charts')return
    if(dialog.open){
      if(e.code==='Backspace'&&!$('trackBack').hidden&&!e.metaKey&&!e.ctrlKey&&!e.altKey){
        e.preventDefault()
        if(!e.repeat)goBack()
        return
      }
      if(e.code==='Escape'&&!e.isComposing){e.preventDefault();dialog.close()}
      return
    }
    if((e.metaKey||e.ctrlKey)&&e.code==='KeyK'){e.preventDefault();search();return}
    if(e.metaKey||e.ctrlKey||e.altKey)return
    if(e.key==='?'){e.preventDefault();controls();return}
    if(e.code==='Escape'&&drag?.launch){e.preventDefault();drag=null;return}
    if(e.code==='Escape')hole.dismiss()
    if(e.code==='Escape'&&(input.held.size||pilot.trip||!atlas.active&&pilot.v.lengthSq()>.01)){
      e.preventDefault();brake();return
    }
    if(e.code==='Backspace'&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&(reportReturn||navigation.previous)){
      e.preventDefault()
      if(!e.repeat)goBack()
      return
    }
    if(arcs.busy&&e.code==='Escape'){
      e.preventDefault();arcs.cancel()
      if(atlas.active)atlas.pause()
      return
    }
    if(!e.repeat&&!e.code.startsWith('Shift'))arcs.cancel()
    if(scan.active&&e.code==='Escape'){e.preventDefault();scan.stop();return}
    if(atlas.active){
      if(e.code==='Escape'||e.code==='Backspace'){
        e.preventDefault()
        if(atlas.exploring||atlas.group!==null)atlas.back()
        else if(!atlas.wide||atlas.hasOrbit)toggleMap()
        return
      }
      if(e.code==='ArrowDown'){e.preventDefault();if(!e.repeat)atlas.back();return}
      if(e.code==='ArrowUp'){e.preventDefault();if(!e.repeat)atlas.forward();return}
    }
    if(e.code==='Escape'){e.preventDefault();brake();return}
    if(e.code==='Space' && e.target.matches('button:focus-visible, a:focus-visible'))return
    if(e.code in buttons){e.preventDefault();if(!e.repeat)buttons[e.code]();return}
    if(flightKey(e.code)){
      if(!e.code.startsWith('Shift')){
        e.preventDefault()
        if(!e.repeat)$('game').focus({preventScroll:true})
      }
      if(!e.repeat)input.press(e.code)
    }
  })
  window.addEventListener('keyup',e=>input.release(e.code))
  function releaseControls(){
    flyby.stop();stopMotion();mouse=hover=pointer=null
    pilot.v.set(0,0,0)
  }
  window.addEventListener('blur',releaseControls)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseControls()})
  $('game').addEventListener('pointermove',e=>{
    if(replay.active)return
    if(e.pointerType!=='touch')pointer={x:e.clientX,y:e.clientY}
  })
  canvas.oncontextmenu=e=>e.preventDefault()
  window.addEventListener('resize',resize)
  function hit(x,y){
    if(scan.active){
      const secret=frame.find(a=>!a.guest&&!known(a)&&scan.reached(a.screen)&&Math.hypot(a.screen.x-x,a.screen.y-y)<Math.max(20,a.screen.r+13))
      if(secret)return secret
    }
    return frame.find(a=>!a.guest&&a.screen.r>3&&Math.hypot(a.screen.x-x,a.screen.y-y)<Math.max(14,a.screen.r+4)&&
      (known(a)||scan.reached(a.screen)))
  }
  function moon(x,y){
    for(const m of sky.moons){
      if(!m.visible||!m.parent.visible)continue
      const p=m.getWorldPosition(new Vector3()).project(cam)
      if(p.z<1&&Math.hypot((p.x+1)*width/2-x,(1-p.y)*height/2-y)<Math.max(13,focus.screen.r*m.scale.x+4))return m.userData.album
    }
  }
  $('game').addEventListener('pointerdown',e=>{
    if(arcs.busy){
      arcs.cancel()
      if(atlas.active)atlas.pause()
    }else if(e.target.closest('button'))arcs.leave()
  },true)
  $('game').addEventListener('pointerdown',e=>{
    if(!e.isPrimary)return
    const launch=atlas.active&&atlas.launch.enabled&&!e.shiftKey&&e.button===0
    const button=launch&&e.target.closest('#launch,#constellation button')
    if(e.target!==canvas&&!button)return
    // Capture on the sky so a drag from the cover or a caption can cross the HUD.
    canvas.setPointerCapture(e.pointerId)
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,d:0,launch,button}
  })
  canvas.onpointermove=e=>{
    if(e.pointerType!=='touch')mouse={x:e.clientX,y:e.clientY}
    if(drag?.id!==e.pointerId)return
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y
    drag.d+=Math.abs(dx)+Math.abs(dy)
    if(drag.d>4&&!drag.launch){
      if(atlas.active)atlas.rotate(dx,dy)
      else pilot.look(-dx*2.15/height,-dy*2.15/height)
    }
    drag.x=e.clientX;drag.y=e.clientY
  }
  canvas.onpointerup=e=>{
    if(drag?.id!==e.pointerId)return
    if(atlas.active){
      const d=drag
      drag=null
      if(d.d<=4&&Math.hypot(e.clientX-d.startX,e.clientY-d.startY)<=4){
        if(d.button)d.button.click()
        else atlas.tap(e.clientX,e.clientY)
      }else if(d.launch)atlas.launch.release({...d,x:e.clientX,y:e.clientY})
      return
    }
    if(drag&&drag.d<=4){
      const a=hit(e.clientX,e.clientY),album=moon(e.clientX,e.clientY)
      if(album)info(album[0])
      else if(a){if(a===focus&&pilot.dock)info();else visitNeighbor(a)}
    }
    drag=null
    if(e.pointerType==='touch')mouse=null
  }
  canvas.onpointercancel=canvas.onlostpointercapture=e=>{if(drag?.id===e.pointerId)drag=mouse=null}
  canvas.onpointerleave=()=>{mouse=hover=null}
  $('name').onpointerenter=e=>{if(e.pointerType!=='touch'){hover=focus;mouse=null}}
  $('name').onpointerleave=()=>hover=null
  let lastPan=-Infinity
  $('game').addEventListener('wheel',e=>{
    if(replay.active)return
    if(e.target.closest('header,footer'))return
    const unit=e.deltaMode===1?18:e.deltaMode===2?480:1
    // A horizontal trackpad swipe often ends in a few vertical pixels.
    // Keep that tail from unexpectedly opening the map.
    if(!atlas.active&&!e.ctrlKey&&(Math.abs(e.deltaX)>Math.abs(e.deltaY)||
      e.timeStamp-lastPan<110&&Math.abs(e.deltaY)<5)){
      e.preventDefault()
      lastPan=e.timeStamp
      if(e.deltaX){
        arcs.cancel();preview();wheel=0
        pilot.look(e.deltaX*unit*2.15/height,0)
      }
      return
    }
    if(!e.deltaY)return
    lastPan=-Infinity
    arcs.cancel();preview()
    e.preventDefault()
    const delta=wheelTravel(e.deltaY,e.deltaMode)
    if(!atlas.active&&delta<0){
      if(performance.now()-landedAt>420){pilot.cancel();wheel=Math.min(2.2,wheel-delta*.008)}
      return
    }
    if(!atlas.active)showMap(atlas.origin(focus),false,true)
    mouse={x:e.clientX,y:e.clientY}
    atlas.wheel(delta,e.clientX,e.clientY,e.shiftKey)
  },{passive:false})
  $('thrust').onclick=e=>{if(e.detail===0){pilot.cancel();wheel=1.6}}
  $('thrust').onpointerdown=e=>{e.currentTarget.setPointerCapture(e.pointerId);input.thrust(true)}
  $('thrust').onlostpointercapture=$('thrust').onpointerup=$('thrust').onpointercancel=()=>input.thrust(false)
  const tags=Array.from({length:10},()=>{
    const el=document.createElement('button'),ring=document.createElement('div')
    ring.className='target';el.className='tag'
    $('labels').append(el,ring)
    el.onclick=()=>visitNeighbor(el.a)
    el.onpointerenter=e=>{if(e.pointerType!=='touch'){hover=el.a;mouse=null}}
    el.onpointerleave=()=>hover=null
    return {el,ring}
  })
  const beacons=$('beacons')
  beacons.onclick=e=>{
    const button=e.target.closest('button')
    if(button)visitNeighbor(artists[+button.dataset.beacon])
  }
  let beaconKey=''
  function routes(used){
    // Off-screen connections are shortcuts on the HUD, never extra planets.
    const compact=width<760
    const slots=compact?[[.5,.638]]:[[.195,.34],[.825,.41],[.71,.737]]
    const key=[focus.id,width,height,year,found.size,!!pilot.dock,pilot.shot?.bank].join('-')
    if(key!==beaconKey){
      beaconKey=key
      beacons.replaceChildren()
      if(!pilot.dock||!personal&&focus===home||height<570)return
      const nearby=localLinks.filter(l=>{
        const s=artists[l.to].screen
        return artists[l.to].guest||s.z>0&&s.r>=12&&s.x>35&&s.x<width-35&&s.y>75&&s.y<height-100
      })
      const links=localLinks.filter(l=>!nearby.includes(l))
      if(nearby.filter(l=>!artists[l.to].guest).length>=3)return
      const sx=focus.screen.x
      const trail=[]
      for(const [x,y] of slots){
        if(!links.length)break
        const bx=x*width,by=y*height
        if(frame.some(a=>a!==focus&&a.screen.r>20&&Math.abs(a.screen.x-bx)<a.screen.r+74&&Math.abs(a.screen.y-by)<a.screen.r+35))continue
        const l=links.shift(),b=artists[l.to]
        const btn=document.createElement('button')
        btn.dataset.beacon=b.id
        const why=explain(focus,b,year,l)
        const detail=why.label
        btn.innerHTML=icon('arrow-up-right')+'<span>'+esc(b.name)+'<small>'+esc(detail)+'</small><small>'+esc(why.caption)+'</small></span>'
        btn.setAttribute('aria-label','Fly to '+b.name+' · '+why.reason)
        if(compact)btn.title=why.reason
        btn.style.left=bx+'px';btn.style.top=by+'px'
        beacons.append(btn)
        const end=bx+(bx<sx?1:-1)*btn.offsetWidth*.5
        btn.route={...orbitEdge(focus,b,why.reason),b:{x:end,y:by,r:1},bend:.12,weight:.5}
        trail.push([btn.route,btn])
      }
      if(trail.length&&!compact){
        const svg=document.createElementNS(orbitLinks.namespaceURI,'svg')
        beacons.prepend(svg)
        for(const [route,btn] of trail){
          const d=curve(route.a,route.b,.12,true)
          if(!d)continue
          const group=document.createElementNS(svg.namespaceURI,'g')
          group.innerHTML='<path stroke="white" stroke-dasharray="2 5" d="'+d+'"/><path class="sensor" d="'+d+'"/>'
          arcs.pulse(group.firstElementChild)
          arcs.bind(group.lastElementChild,()=>route,btn)
          svg.append(group)
        }
      }
    }
    for(const b of beacons.querySelectorAll('button')){
      used.push(b.getBoundingClientRect())
      if(!compact)directions.set(+b.dataset.beacon,b.route)
    }
  }
  // Reuse the same buttons as the wave reveals each 3D body. A locked
  // planet can trigger the scanner but cannot be visited or named early.
  const signalsRoot=$('signals')
  function signals(used){
    const group=pilot.dock?discovery.group:[]
    if(scan.active&&group.length&&discovery.pulse(scan)){
      refreshLinks()
      signalCount()
    }
    while(signalsRoot.children.length>group.length)signalsRoot.lastElementChild.remove()
    for(const [i,a] of group.entries()){
      const {x,y,r}=a.screen
      if(scan.active)results.add(a)
      let b=signalsRoot.children[i]
      if(!b){
        b=document.createElement('button')
        b.className='signal'
        b.onclick=()=>known(b.artist)?visitNeighbor(b.artist):scanNow()
        signalsRoot.append(b)
      }
      const open=known(a)
      if(b.artist!==a||b.classList.contains('open')!==open){
        b.artist=a
        b.classList.toggle('open',open)
        const info=open?explain(focus,a,year):null
        const caption=info?info.caption:'Scan to reveal'
        b.innerHTML='<i></i><span>'+(open?'<strong>'+esc(a.name)+'</strong>':'')+'<small>'+esc(caption)+'</small></span>'
        b.title=open?caption+'\n'+info.reason:'Unknown artist · Scan to reveal'
        b.setAttribute('aria-label',open?'Fly to '+a.name+' · '+caption:b.title)
      }
      b.classList.toggle('swept',scan.active&&scan.reached(a.screen))
      b.style.transform='translate3d('+Math.round(x-22)+'px,'+Math.round(y-22)+'px,0)'
      b.style.setProperty('--diameter',Math.round(2*r+7)+'px')
      used.push(b.getBoundingClientRect())
      if(open)used.push(b.lastElementChild.getBoundingClientRect())
      if(open||scan.active){
        // Keep ordinary labels clear of the short arc to the new planet.
        const o=focus.screen,dx=o.x-x,dy=o.y-y,len=Math.hypot(dx,dy)
        for(let t=0;t<len-o.r;t+=22){
          const u=x+t*dx/len,v=y+t*dy/len,pad=12+t*.16
          used.push({left:u-pad,top:v-pad,right:u+pad,bottom:v+pad})
        }
      }
    }
  }
  function labels(){
    results.clear()
    const compact=width<760
    const used=crossings.reserved,limit=compact?4:7
    let i=0
    const hudRect=$('hud').getBoundingClientRect(),foot=$('years').getBoundingClientRect()
    signals(used)
    routes(used)
    for(const id of ['notice','objective'])if(!$(id).hidden)used.push($(id).getBoundingClientRect())
    const overlap=(x,y,w,h,r)=>x<r.right&&x+w>r.left&&y<r.bottom&&y+h>r.top
    const priority=a=>!known(a)?0:localLinks.some(l=>l.to===a.id)?1:2
    for(const a of (scan.active?[...frame].sort((a,b)=>priority(a)-priority(b)):frame)){
      const {x,y,r}=a.screen
      if(a.guest||i>=limit||a===focus&&pilot.dock||r<5||r>height*.42||y<62||y>foot.top-35||x<15||x>width-15)continue
      if(!known(a)&&!scan.reached(a.screen))continue
      if(r<12&&hover!==a&&!scan.active&&!a.fixed)continue
      if(!scan.active&&hover!==a&&focus===home&&pilot.dock&&!localLinks.some(l=>l.to===a.id)&&!compact)continue
      if(frame.some(b=>b!==a&&b.screen.z<a.screen.z&&Math.hypot(x-b.screen.x,y-b.screen.y)<b.screen.r+r*.8))continue
      const {el,ring}=tags[i]
      const text=title(a),detail=known(a)?(a.hidden?'Discovered':count(tally(a),'play')):(compact?'Tap to discover':'Click to discover')
      if(el.a!==a||el.dataset.detail!==detail){
        el.dataset.detail=detail;el.a=a;el.innerHTML=esc(text)+'<small>'+esc(detail)+'</small>'
        el.className='tag'+(known(a)?'':' mystery')
      }
      el.hidden=false
      const w=el.offsetWidth,h=el.offsetHeight
      const coords=[[x-w/2,y+r+5],[x-w/2,y-r-h-5],[x+r+4,y-h/2],[x-r-w-4,y-h/2]]
      const best=coords.find(([u,v])=>{
        if(u<5||u+w>width-5||v<(compact?59:80)||v+h>foot.top-14||
          overlap(u,v,w,h,hudRect)||used.some(rect=>overlap(u,v,w,h,rect)))return false
        if(v+h>hudRect.bottom-46&&u+w>width-185)return false
        return !frame.some(b=>b!==a&&b.screen.r>11&&Math.hypot(Math.max(u-b.screen.x,0,b.screen.x-u-w),Math.max(v-b.screen.y,0,b.screen.y-v-h))<b.screen.r+2)
      })
      if(!best){el.hidden=true;continue}
      const [u,v]=best
      used.push({left:u,top:v,right:u+w,bottom:v+h})
      el.style.transform='translate3d('+Math.round(u)+'px,'+Math.round(v)+'px,0)'
      if(scan.active&&a!==focus)results.add(a)
      el.classList.toggle('result',results.has(a)&&scan.reached(a.screen))
      el.classList.toggle('hot',hover===a)
      ring.hidden=known(a)&&hover!==a
      if(!ring.hidden){
        const radius=r+7
        ring.style.cssText='width:'+radius*2+'px;height:'+radius*2+'px;transform:translate('+(x-radius)+'px,'+(y-radius)+'px)'
        ring.classList.toggle('hot',hover===a)
      }
      i++
    }
    for(;i<tags.length;i++)tags[i].el.hidden=tags[i].ring.hidden=true
  }
  function project(dt){
    cam.updateMatrixWorld()
    const m=cam.matrixWorldInverse.elements,k=1-Math.exp(-dt*5.4)
    let closest=Infinity,candidates=[]
    for(const a of artists){
      if(a.guest&&a!==focus&&a!==pilot.trip?.a&&!discovery.group.includes(a)){a.screen.z=-1;continue}
      projectBody(a)
    }
    for(const a of discovery.group)if(a.id<0)projectBody(a)
    function projectBody(a){
      a.r+=(a.toR-a.r)*k
      const {x,y,z}=a.p,d=cam.position.distanceToSquared(a.p)
      if(!a.guest&&d<closest){closest=d;near=a}
      const depth=-(m[2]*x+m[6]*y+m[10]*z+m[14])
      const s=a.screen??=( {x:0,y:0,z:0,r:0} )
      s.z=depth
      if(depth<.05){s.r=0;return}
      const scale=focal/depth
      const distance=Math.sqrt(d)
      a.drawR=a.r*(a.fixed?1:Math.max(.18,Math.min(1,1.56-distance/78)))
      s.r=a.drawR*scale
      s.x=width/2+(m[0]*x+m[4]*y+m[8]*z+m[12])*scale
      s.y=height/2-(m[1]*x+m[5]*y+m[9]*z+m[13])*scale
      if(s.r<2||s.x< -s.r||s.x>width+s.r||s.y< -s.r||s.y>height+s.r)return
      candidates.push(a)
    }
    if(pilot.dock&&!arcs.busy)discovery.align(candidates,width,height,focal)
    frame=candidates.sort((a,b)=>Number(b.guest===true)-Number(a.guest===true)||b.screen.r-a.screen.r).slice(0,48)
  }
  function loop(now){
    requestAnimationFrame(loop)
    if(dialog.open||$('importer').open||document.hidden){flyby.stop();prev=now;return}
    const dt=Math.max(.001,Math.min(.055,(now-prev)/1000))
    prev=now
    const still=reduced.matches
    if(intro.active){intro.draw(dt);return}
    if(replay.active){replay.draw(now,still);return}
    if(hole.active||hole.exiting){
      hole.draw(dt,now)
      if(hole.active)return
    }
    if(!still)time+=dt
    arcs.tick(dt)
    const drive=input.read(dt)
    hints(drive)
    if(atlas.active||arcs.busy)hole.dismiss()
    flyby.draw(time,dt,width,height,still||atlas.active||!pilot.dock||scan.active||arcs.busy||!!drag||drive.moving||!!arcs.hovering)
    if(atlas.active){
      scan.tick(dt,still,scanSource(),focal)
      if(drive.moving)atlas.steerKeys(drive,dt,pointer)
      atlas.draw(time,dt,still,mouse,drag,drive.factor)
      rememberView()
      return
    }
    if(arcs.busy){
      delete viewState.backTarget
      const position=cam.position.clone(),rotation=cam.quaternion.clone()
      arcs.track(cam)
      project(dt)
      sky.render(frame,time,dt,scan,still,found,results)
      cam.position.copy(position);cam.quaternion.copy(rotation)
      return
    }
    if(drive.lookX||drive.lookY){
      const turn=dt*1.1*Math.sqrt(drive.factor)
      pilot.look(drive.lookX*turn,drive.lookY*turn)
    }
    const move=V(drive.x,drive.y,drive.z-wheel)
    wheel*=Math.exp(-dt*6.4);if(Math.abs(wheel)<.01)wheel=0
    const segment=pilot.trip?.segment
    const landed=pilot.step(dt,move,drive.factor,near,false,still)
    if(landed){arrive(landed,false,segment);history.record(segment)}
    if(wasFree!==!pilot.dock||(!pilot.trip&&!pilot.dock&&$('actions').style.visibility==='hidden'))hud()
    project(dt)
    if(!pilot.dock&&!pilot.trip&&near!==focus&&cam.position.distanceTo(near.p)<Math.max(near.r*4,5)){
      arrive(near)
    }
    scan.tick(dt,still,scanSource(),focal)
    if(mouse&&!drag){
      hover=hit(mouse.x,mouse.y)
      canvas.style.cursor=hover||moon(mouse.x,mouse.y)?'pointer':'grab'
    }
    rememberView()
    directions.clear()
    labels()
    if(scan.active)scanOrbit()
    else nearby()
    history.drawOrbit(focus,cam,directions)
    hole.flight(dt,drive,pilot.v.length(),pilot.dock||pilot.trip||scan.active||mission!==null)
    if(hole.active)return
    sky.render(frame,time,dt,scan,still,found,results,!!(mouse&&hover===focus&&!drag&&!pilot.trip),drive.factor)
    // The modal pauses rendering. Paint the first frame in orbit before opening it.
    if(reportReturn?.pendingList&&pilot.dock===focus&&reportReturn.matches(null)){
      const {track,release}=reportReturn.pendingList
      reportReturn.pendingList=null
      if(release)openRelease(release)
      else info(null,track)
      return
    }
    if(scan.active||drag||pilot.trip||drive.moving)preview()
    else preview(hover&&known(hover)?hover:null,hover?.screen,
      ()=>frame.map(artist=>({artist,...artist.screen})),
      hover===focus?genres[atlas.origin(focus)]:hover?.family,year)
  }

  const requested=byName.get(params.get('artist'))
  const linkedArtist=requested&&known(requested)?requested:null
  const startAt=linkedArtist||home
  const view=params.get('view')
  setLens(personal,true)
  resize();setYear(-1);pilot.park(startAt,shotFor(startAt));near=startAt;arrive(startAt,true);updateQuest()
  if(view!=='void'&&(!linkedArtist||view==='universe'||view==='world')){
    showMap(null,true)
    if(view!=='universe')atlas.world(null,true)
  }
  if(view==='style'&&linkedArtist){
    showMap(atlas.origin(startAt),false,true)
    atlas.back()
  }
  if(view==='void'){
    // Warm up the orbit shaders on direct entry so the first jump doesn't
    // pay their compilation cost in the middle of the burst.
    project(0);sky.render(frame,time,0,scan,true,found,results)
    rememberView();hole.open()
  }
  $('loading').hidden=true;requestAnimationFrame(loop)
  // Modal panels pause the flight loop, so paint the orbit first.
  const target=params.get('panel')
  if(target==='stats')requestAnimationFrame(()=>analytics(undefined,params.get('report')==='albums'?4:params.get('report')==='tracks'?2:0))
  if(target==='charts')requestAnimationFrame(()=>charts.open(params.get('room')))
  if(target==='spotify'||target==='about')requestAnimationFrame(()=>views.guide(target==='about'?1:2))
  if(target==='intro'&&!hole.active)intro.open()
  else if(!location.search)intro.welcome()
  if(!atlas.active&&params.get('panel')==='connections'&&startAt===requested)
    requestAnimationFrame(()=>{if(!dialog.open&&focus===startAt)connections()})
}
start().catch(e=>{
  console.error(e)
  $('loading').innerHTML='<span>Unable to start the flight. Check that WebGL 2 is enabled and reload.</span><button>Reload</button>'
  $('loading').querySelector('button').onclick=()=>location.reload()
})
