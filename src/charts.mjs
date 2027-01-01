import {reportsFor} from '../library.mjs'
import {ANALYTICS_ROOMS as rooms,ANALYTICS_SKETCHES as charts} from '../lib/analytics-v2.ts'
import {chartBody,inspectPoint,line,num,date,month,color} from './chart-views.mjs'
import {highlightNetwork} from './chart-network.mjs'

const $=id=>document.getElementById(id)
const groups=[{id:'all',label:'All charts'},...rooms]
const inGroup=id=>charts.filter(c=>id==='all'||id===c.room)
const rangeLabel=id=>id==='all'?'All time':id==='90d'?'90 days':id==='365d'?'365 days':id.includes('-')?month(id):id
const points='[data-point],[data-hour],[data-slice],[data-flow]'

const notes={
  'style-mix':'Select a genre or its arc to fly to that galaxy. Unknown covers plays without a genre.',
  'style-bridges':'Genres heard back to back. Select either genre to fly to its galaxy.',
  'rising-fading':'Change in share of plays between the first and second halves of this period, in percentage points.',
  'current-favorites':'Select an artist to fly to their planet. Use the disc for tracks in this period.',
  'artist-network':'Select a planet to fly there or a line for dates. Analytics counts gaps of up to 30 minutes. My music uses 10 minutes.',
  'taste-phases':'A value of 100% means a completely different set of artists from the previous month.',
  'era-artists':'Top three by plays each year, with their share of that year’s plays.',
  'era-compare':'Compare listening time, leading artists and genre shares for any two months.',
  'new-artists':'The latest first plays in your archive. Dates show when each artist appeared.',
  'forgotten-artists':'At least 20 past plays and 180 days away. Ranked by historical listening time.',
  'taste-boundary':'Cumulative number of artists heard since the start of your archive.'
}

function controls(room,period,annual){
  const dated=/^\d{4}/.test(period),peak=Math.max(1,...annual.map(y=>y.hours))
  return `<div class="chartControls">
    <div class="chartTabs" role="group" aria-label="Chart groups">${groups.map(g=>
      `<button data-room="${g.id}" aria-pressed="${g.id===room}">${g.label}<small>${inGroup(g.id).length}</small></button>`).join('')}</div>
    <div class="chartPeriod" role="group" aria-label="Chart period">
      ${['all','90d','365d'].map(id=>`<button data-range-id="${id}" aria-pressed="${period===id}">${rangeLabel(id)}</button>`).join('')}
      <button id="chartYear" aria-label="Year${dated?' · '+rangeLabel(period):''}" aria-haspopup="listbox"
        aria-expanded="false" aria-controls="chartYears" class="${dated?'hasRange':''}">
        ${dated?rangeLabel(period):'Year'}${ICONS['chevron-down']}</button>
      <div id="chartYears" role="listbox" aria-label="Year by listening time" hidden>
        ${annual.map(({year,hours})=>`<button role="option" tabindex="-1" data-year-option="${year}"
          aria-selected="${String(year)===period}" aria-label="${year}, ${num(hours)} hours">
          <span>${year}</span><i aria-hidden="true" style="--share:${100*hours/peak}%"></i>
          <small>${num(hours)} h</small>${ICONS.check}</button>`).join('')}
      </div>
    </div>
  </div>`
}
function snapshot(r){
  const s=r.summary,peak=Math.max(1,...r.monthly.map(m=>m.hours))
  return `<div class="chartSnapshot">
    <div class="rangeCaption"><span class="mono">${date(r.period.from)} – ${date(r.period.to)} · UTC</span>
      <div class="historyRibbon" aria-hidden="true">${r.monthly.map(m=>`<i title="${month(m.month)} · ${num(m.hours)} h" style="height:${Math.max(3,100*m.hours/peak)}%"></i>`).join('')}</div></div>
    <div class="chartNumbers">${[[s.hours,'Hours'],[s.plays,'Plays'],[s.artists,'Artists'],[s.tracks,'Tracks']].map(([n,name])=>
      `<div><strong>${num(n)}</strong><small>${name}</small></div>`).join('')}</div>
    </div>`
}

function chartCard(c,report,state,reports,zoom){
  const group=rooms.find(g=>g.id===c.room)
  const split=c.id==='rising-fading'&&report.comparison.middle?' · Midpoint '+date(report.comparison.middle):''
  return `<article data-chart="${c.id}" aria-labelledby="graph-${c.id}">
    <div class="chartHeading">
      <div class="mono">${c.number} <span>/</span> ${group.label}</div>
      <h3 id="graph-${c.id}">${c.title}</h3>
      <p>${notes[c.id]||c.description}</p>
      <button data-zoom="${c.id}" aria-label="${zoom?'Restore grid':'Expand '+c.title}" title="${zoom?'Restore grid':'Expand'}">${ICONS[zoom?'shrink':'expand']}</button>
    </div>
    <div class="chartBody">${chartBody(c.id,report,state,reports)}</div>
    <details class="chartSource"><summary>About this chart</summary>${c.source}${split}</details>
  </article>`
}

// UTC day boundaries and the artist's track indices are shared with Play.
// No lookups in Spotify and no extra copy of the event log.
function artistSummary(a,report,replay,esc){
  const start=Date.parse(report.period.from)/86400000,end=Date.parse(report.period.to)/86400000
  const byTrack=new Map(),playsByMonth=new Map()
  let plays=0,days=0,first,last
  for(const [d,[i,day]] of replay.days.entries()){
    if(day<start)continue
    if(day>end)break
    const limit=replay.days[d+1]?.[0]??replay.sequence.length
    for(let k=i;k<limit;k++){
      if(Math.abs(replay.sequence[k])!==a.id+1)continue
      const t=replay.tracks[k],iso=new Date(day*86400000).toISOString().slice(0,10)
      first??=iso
      if(last!==iso)days++
      last=iso
      const m=iso.slice(0,7)
      playsByMonth.set(m,(playsByMonth.get(m)||0)+1)
      byTrack.set(t,(byTrack.get(t)||0)+1)
      plays++
    }
  }
  if(!plays)return '<p class="chartEmpty">No plays for this artist in the selected period.</p>'
  const top=[...byTrack].sort((a,b)=>b[1]-a[1]).slice(0,10)
  const hours=report.artistHours[a.name.normalize('NFKC').trim().toLowerCase()]
  return `<p>${num(plays)} ${plays===1?'play':'plays'} · ${num(hours)} h · ${num(days)} ${days===1?'day':'days'}<br>
    ${date(first)}${first===last?'':' – '+date(last)}</p>
    ${line(report.monthly,report.monthly.map(m=>playsByMonth.get(m.month)||0),' plays',color(a.family))}
    <div class="mono">Top tracks</div>
    <ol>${top.map(([i,count])=>`<li><button data-track="${esc(a.tracks[i].track)}" data-track-artist="${a.id}"
      data-track-period="${report.period.id}" title="Fly to ${esc(a.name)} and show this track">
      <span>${esc(a.tracks[i].title)}${top.some(([j])=>j!==i&&a.tracks[j].title===a.tracks[i].title)?
        `<span class="trackAlbum">${esc(a.tracks[i].album)}</span>`:''}</span><b>${num(count)}</b>${ICONS.orbit}</button></li>`).join('')}</ol>`
}

export function makeCharts({panel,esc,artists,replay,summary,visit,visitGenre}){
  const host=$('panel'),content=$('content')
  let reports,loading,artistIndex,room,period,state,zoom,gridTop,returnTop
  const active=()=>host.open&&host.dataset.type==='charts'
  function back(){
    const button=room
    summary()
    content.scrollTop=returnTop
    content.querySelector('[data-charts="'+button+'"]')?.focus({preventScroll:true})
  }
  function draw(focusSelector,scroll=0){
    const r=reports[period]
    const list=inGroup(room)
    const display=zoom?list.filter(c=>c.id===zoom):list
    const index=list.findIndex(c=>c.id===zoom)
    const pager=`<div class="chartPager">
      <button data-grid>${ICONS['arrow-left']} Back to charts</button>
      <span>${index+1} / ${list.length}</span>
      <button data-step="-1" aria-label="Previous chart">${ICONS['arrow-left']}</button>
      <button data-step="1" aria-label="Next chart">${ICONS['arrow-right']}</button></div>`
    content.innerHTML=`<section id="charts" data-range="${period}">
      ${controls(room,period,reports.all.annual)}
      ${zoom?pager:snapshot(r)}
      <div class="chartGrid${zoom?' isZoom':''}">${display.map(c=>chartCard(c,r,state,reports,!!zoom)).join('')}</div>
      <p class="chartFoot">Plays start at 30 seconds. Total hours include shorter listens. Charts use sourced genres. The map also includes estimates.</p>
    </section>
    <dialog id="chartDetail" aria-labelledby="detailName"></dialog>`
    const graph=content.querySelector('[data-chart="artist-network"]')
    if(graph&&state.edge!=null)highlightNetwork(graph,state.edge,r)
    content.scrollTop=scroll
    if(focusSelector)content.querySelector(focusSelector)?.focus({preventScroll:true})
    const detail=$('chartDetail')
    detail.onclick=e=>{
      if(e.target.closest('[data-dismiss]'))detail.close()
      if(e.target===detail){
        const {left,right,top,bottom}=detail.getBoundingClientRect()
        if(e.clientX<left||e.clientX>right||e.clientY<top||e.clientY>bottom)detail.close()
      }
    }
  }
  async function load(){
    content.innerHTML='<div class="chartEmpty" role="status">Loading your charts…</div>'
    try{
      loading??=Promise.resolve().then(reportsFor)
      reports=await loading
    }catch{
      loading=null
      if(active())content.innerHTML='<div class="chartEmpty" role="alert">Couldn’t load the local charts. <button data-retry>Try again</button></div>'
      return
    }
    if(active())draw()
  }
  function open(group,range){
    room=groups.some(g=>g.id===group)?group:'all'
    period=String(range||'all')
    returnTop=content.scrollTop
    state={}
    zoom=null
    panel('charts','Analytics','')
    host.focus({preventScroll:true})
    if(reports)draw()
    else load()
  }
  function restore(){
    const id=zoom
    zoom=null
    draw('[data-zoom="'+id+'"]',gridTop)
    const button=content.querySelector('[data-zoom="'+id+'"]')
    const y=button.getBoundingClientRect().top
    if(y<content.querySelector('.chartControls').getBoundingClientRect().bottom||y+button.offsetHeight>innerHeight)
      button.closest('article').scrollIntoView({block:'start'})
  }
  function range(value){
    if(!reports[value])return
    state={}
    period=value
    draw(['all','90d','365d'].includes(value)?'[data-range-id="'+value+'"]':'#chartYear')
  }
  function planet(id){
    artistIndex??=new Map(artists.filter(a=>a.plays).map(a=>[a.name.normalize('NFKC').trim().toLowerCase(),a]))
    return artistIndex.get(id)
  }
  function inspectArtist(id){
    const a=planet(id)
    if(!a)return
    const detail=$('chartDetail')
    const report=reports[period]
    // A forgotten favourite may have no plays in this range. Show the most
    // recent active month explicitly without changing the report's filter.
    const forgotten=report.artistHours[id]==null&&report.discoveries.forgotten.find(x=>x.id===id)
    const fallback=forgotten&&reports[forgotten.last.slice(0,7)]
    detail.innerHTML=`<div class="detailHeading"><span class="mono">${rangeLabel(period)} / Artist</span>
      <button data-artist="${esc(id)}" aria-label="Fly to ${esc(a.name)}">Fly to planet ${ICONS['arrow-up-right']}</button>
      <button data-dismiss aria-label="Close artist details">${ICONS.x}</button></div>
      <h2 id="detailName">${esc(a.name)}</h2>
      ${fallback?`<p>No plays this period. Showing ${month(fallback.period.id)}, the last active month.</p>`:''}
      ${artistSummary(a,fallback||report,replay,esc)}`
    detail.showModal()
    detail.scrollTop=0
  }
  function closeYears(refocus=false){
    const list=$('chartYears')
    if(!list||list.hidden)return
    list.hidden=true
    $('chartYear').setAttribute('aria-expanded','false')
    if(refocus)$('chartYear').focus({preventScroll:true})
  }
  function focusYear(key){
    const list=$('chartYears'),options=[...list.children]
    let i=options.indexOf(document.activeElement)
    if(i===-1){
      list.hidden=false
      $('chartYear').setAttribute('aria-expanded','true')
      i=options.findIndex(b=>b.dataset.yearOption===period.slice(0,4))
      if(i<0)i=key==='ArrowUp'?options.length-1:0
    }else if(key==='ArrowUp'||key==='ArrowDown')i+=key==='ArrowUp'?-1:1
    if(key==='Home')i=0
    if(key==='End')i=options.length-1
    const next=options[Math.max(0,Math.min(i,options.length-1))]
    next.focus({preventScroll:true})
    next.scrollIntoView({block:'nearest'})
  }
  for(const event of ['pointerdown','focusin'])host.addEventListener(event,e=>{
    if(active()&&!e.target.closest('#chartYear,#chartYears'))closeYears()
  })
  function click(e){
    const b=e.target.closest('button,[role=button],[data-galaxy]')
    if(!b)return
    const d=b.dataset
    if(b.id==='chartYear')return $('chartYears').hidden?focusYear():closeYears(true)
    if('yearOption'in d)return d.yearOption===period?closeYears(true):range(d.yearOption)
    if('galaxy'in d){
      const point=b.closest(points)
      if(point)inspectPoint(point,reports[period])
      visitGenre(d.galaxy,period)
      return
    }
    if('retry'in d){load();return}
    if('room'in d){
      room=d.room;zoom=null
      draw('[data-room="'+room+'"]')
    }else if('rangeId'in d)range(d.rangeId)
    else if('grid'in d||('zoom'in d&&zoom))restore()
    else if('zoom'in d){
      gridTop=content.scrollTop
      zoom=d.zoom
      draw('[data-zoom]')
    }else if('step'in d){
      const list=inGroup(room),i=list.findIndex(c=>c.id===zoom)
      zoom=list[(i+Number(d.step)+list.length)%list.length].id
      draw('[data-step="'+d.step+'"]')
    }else if('artistTracks'in d)inspectArtist(d.artistTracks)
    else if('artist'in d){
      const a=planet(d.artist)
      if(!a)return
      if($('chartDetail').open)$('chartDetail').close()
      visit(a,period)
    }
    else if('edge'in d){
      state.edge=+d.edge
      highlightNetwork(b.closest('.chartBody'),state.edge,reports[period])
    }
    else if(b.matches(points))inspectPoint(b,reports[period])
  }
  content.addEventListener('change',e=>{
    if(!active())return
    const key=e.target.dataset.option
    if(!key)return
    state[key]=e.target.value
    const card=e.target.closest('[data-chart]')
    card.querySelector('.chartBody').innerHTML=chartBody(card.dataset.chart,reports[period],state,reports)
    card.querySelector('[data-option="'+key+'"]').focus({preventScroll:true})
  })
  for(const event of ['pointerover','focusin'])content.addEventListener(event,e=>{
    if(!active())return
    const el=e.target.closest(points)
    if(el)inspectPoint(el,reports[period])
  })
  content.addEventListener('keydown',e=>{
    if(!active())return
    const el=e.target
    if(el.closest('#chartYear,#chartYears')){
      if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){
        e.preventDefault()
        focusYear(e.key)
      }else if(e.key==='Escape'&&!$('chartYears').hidden){
        e.preventDefault()
        closeYears(true)
      }else if(e.key==='Tab')closeYears(true)
      return
    }
    if(el.matches('svg [role=button]')&&['Enter',' '].includes(e.key)){
      e.preventDefault()
      click(e)
    }
    if(el.matches('[data-point],[data-hour],[data-flow]')&&e.key.startsWith('Arrow')){
      const cells=[...el.closest('.chartTrend,.weekGrid,.chartFlow').querySelectorAll('[data-hour],[data-point],[data-flow]')]
      const stride=el.hasAttribute('data-hour')?24:1
      const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-stride,ArrowDown:stride}[e.key]
      e.preventDefault()
      cells[cells.indexOf(el)+delta]?.focus()
    }
  })
  $('chartsBack').onclick=back
  host.addEventListener('cancel',e=>{
    if(!active()||e.target!==host)return
    if($('chartYears')&&!$('chartYears').hidden){e.preventDefault();closeYears(true)}
    else if(zoom){e.preventDefault();restore()}
  })
  return {open,click}
}
