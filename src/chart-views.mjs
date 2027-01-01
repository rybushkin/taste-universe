import palette from './orbit-colors.json'
import {historyPath} from '../lib/history-analytics.ts'
import {network} from './chart-network.mjs'

const number=new Intl.NumberFormat('en-US',{maximumFractionDigits:1})
const full=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
const short=new Intl.DateTimeFormat('en-US',{month:'short',year:'numeric',timeZone:'UTC'})
export const date=value=>full.format(Date.parse(value))
export const month=m=>short.format(Date.parse(m+'-01'))
export const num=n=>number.format(n)
export const color=family=>Object.hasOwn(palette,family)?palette[family]:palette.Unknown
const esc=value=>String(value??'').replace(/[&<>"']/g,x=>'&#'+x.charCodeAt(0)+';')
const empty=text=>`<p class="chartEmpty">${text||'No qualifying plays in this period.'}</p>`
// Separate buttons keep flight and period tracks accessible on touch and keyboard.
function artistActions(a,body,attrs=''){
  const id=esc(a.id),name=esc(a.name)
  return `<div class="chartArtist">
    <button data-artist="${id}" title="Fly to ${name}" aria-description="Fly to planet" ${attrs}>${body}</button>
    <button data-artist-tracks="${id}" title="Show tracks for ${name}" aria-label="Show tracks for ${name}" aria-haspopup="dialog">${ICONS['disc-3']}</button>
  </div>`
}
const ink=f=>`style="--tone:${color(f)}"`
const share=(m,f)=>m.plays?(m.families[f]||0)*100/m.plays:0
const ticks=(arr,fn)=>arr.map(fn).join('')

const galaxy=name=>name==='Unknown'?'':`data-galaxy="${esc(name)}"`
const genreTitle=name=>name==='Unknown'?'Unknown':`Fly to the ${esc(name)} galaxy`
function genreAction(name,body=esc(name)){
  if(name==='Unknown')return `<span ${ink(name)}>${body}</span>`
  return `<button ${galaxy(name)} ${ink(name)} title="${genreTitle(name)}" aria-description="Fly to galaxy">${body}</button>`
}

function bars(rows,format=num,diverging=false){
  if(!rows.length)return empty('No matching plays in this period.')
  const max=Math.max(.001,...rows.map(r=>Math.abs(r.value)))
  return `<div class="chartBars${diverging?' diverging':''}">${ticks(rows,(r,i)=>{
    const tone=diverging?(r.value<0?palette.Electronic:palette.Rock):r.color||color(r.family)
    const w=Math.abs(r.value)/max*(diverging?50:100)
    const attrs=`class="chartBar" style="--tone:${tone};--length:${w}%;--start:${diverging?(r.value<0?50-w:50):0}%"`
    const label=r.source?`<span class="genrePair">${genreAction(r.source)}<span aria-hidden="true">↔</span>${genreAction(r.target)}</span>`:
      `<span class="barName">${esc(r.name)}</span>`
    const body=`<span class="rank">${String(i+1).padStart(2,'0')}</span>
      ${label}
      ${r.note?`<small>${esc(r.note)}</small>`:''}<strong>${format(r.value)}</strong>
      <i></i>`
    return r.id?artistActions(r,body,attrs):`<div ${attrs}>${body}</div>`
  })}</div>`
}

function ring(r){
  if(!r.families.length||!r.summary.plays)return empty()
  let at=0
  const parts=ticks(r.families,({name,plays,share},i)=>{
    const portion=plays/r.summary.plays*100,offset=at
    at+=portion
    const title=`${genreTitle(name)} · ${num(share)}%`
    return `<circle data-slice="${i}" ${galaxy(name)} role="button" tabindex="0" aria-label="${title}" cx="100" cy="100" r="80" fill="none" stroke="${color(name)}"
      stroke-width="17" pathLength="100" stroke-dasharray="${Math.max(portion*.6,portion-.32)} 100" stroke-dashoffset="-${offset}" transform="rotate(-90 100 100)">
      <title>${title}</title></circle>`
  })
  const first=r.families[0]
  return `<div class="genreComposition">
    <div class="chartDonut" ${ink(first.name)}>
      <svg viewBox="0 0 200 200" role="group" aria-label="Genre mix">
        <circle cx="100" cy="100" r="98" stroke="#fff5" stroke-dasharray=".65 3.2" fill="none"/>
        <circle cx="100" cy="100" r="65" stroke="#fff3" stroke-width=".5" fill="none"/>${parts}
      </svg><div><strong>${num(first.share)}%</strong><span>${esc(first.name)}</span></div>
    </div>
    <div class="genreLegend">${ticks(r.families,(f,i)=>`<button data-slice="${i}" ${galaxy(f.name)} title="${genreTitle(f.name)}" aria-pressed="${i===0}" ${ink(f.name)}>
      <i></i><span>${esc(f.name)}</span><b>${num(f.share)}%</b></button>`)}</div>
  </div>`
}

function behavior({summary:s}){
  const rates=[['Marked as skipped',s.skippedRate,palette.Electronic],['Shuffle enabled',s.shuffleRate,palette['Hip-hop']]]
  return `<div class="behavior">${ticks(rates,([name,n,tone])=>`<div><strong>${n==null?'—':num(n)+'%'}</strong>
    <span>${name}</span><div><i style="width:${n||0}%;background:${tone}"></i></div></div>`)}
    <div><strong>${num(s.short)}</strong><span>Plays under 30 seconds</span></div></div>
    <p class="chartNote">Skip status is known for ${num(s.skippedKnown)} of ${num(s.events)} events. A short play alone doesn’t count as a skip.</p>`
}

function rhythm(r){
  const max=Math.max(1,...r.heatmap.flat())
  const days=['Mon','Tue','Wed','Thu','Fri','Sat','Sun']
  const text=(d,h,n)=>days[d]+' · '+String(h).padStart(2,'0')+':00 UTC · '+num(n)+' plays'
  const day=r.heatmap.findIndex(row=>row.includes(max))
  const hour=day<0?-1:r.heatmap[day].indexOf(max)
  const peak=day<0?'':text(day,hour,max)
  return `<div class="weekGrid"><div><span></span>${ticks(r.heatmap[0],(_,i)=>`<span>${i%3===0?String(i).padStart(2,'0'):''}</span>`)}</div>
    ${ticks(r.heatmap,(row,d)=>`<div><span>${days[d]}</span>${ticks(row,(n,h)=>
      `<button data-hour title="${text(d,h,n)}" aria-label="${text(d,h,n)}" tabindex="${d===day&&h===hour?0:-1}" style="--power:${n ? .14+.86*n/max : .03}"></button>`)}</div>`)}
    </div><div class="chartNote"><output>${peak}</output><span>Less <i class="heatKey"></i> More</span></div>`
}

function field(title,key,choices,value){
  return `<label class="chartField">${title}<select data-option="${key}">${ticks(choices,([id,name])=>
    `<option value="${esc(id)}"${id===value?' selected':''}>${esc(name)}</option>`)}</select></label>`
}
function neighbors({graph:{nodes,edges}},state){
  if(!nodes.length)return empty()
  const id=state.near||nodes[0].id
  const pairs=edges.filter(e=>e.source===id||e.target===id).slice(0,8).map(e=>({
    ...nodes.find(a=>a.id===(e.source===id?e.target:e.source)),value:e.count
  }))
  return field('Artist','near',nodes.map(a=>[a.id,a.name]),id)+
    (pairs.length?bars(pairs,n=>num(n)+' ×'):empty('No links for this artist among the top 30.'))
}
function path({graph:{nodes,edges}},state){
  if(nodes.length<2||!edges.length)return empty('No paths between artists for this period.')
  const from=state.from??edges[0].source,to=state.to??edges[0].target
  const chain=historyPath(edges,from,to),options=nodes.map(a=>[a.id,a.name])
  const inputs=`<div class="chartFields">${field('From','from',options,from)}${field('To','to',options,to)}</div>`
  if(!chain.length)return inputs+empty('No connected path between these artists in this period.')
  if(from===to)return inputs+empty('Choose two different artists.')
  return inputs+`<div class="artistPath">${ticks(chain,(id,i)=>{
    const a=nodes.find(a=>a.id===id),b=chain[i+1]
    const edge=b&&edges.find(e=>e.source===id&&e.target===b||e.source===b&&e.target===id)
    return artistActions(a,`<i></i>${esc(a.name)}`,ink(a.family))+
      (edge?`<small>${num(edge.count)} transition${edge.count===1?'':'s'}</small>`:'')
  })}</div>`
}

function flow({families,monthly}){
  // Arrow keys inspect months. Tab moves straight to the genre flights in the legend.
  return `<div class="chartFlow" role="group" aria-label="Genre mix by month">${ticks(monthly,(m,i)=>`<button data-flow="${m.month}" tabindex="${i===0?0:-1}" aria-label="${month(m.month)} · ${num(m.plays)} plays">
    ${ticks(families,f=>`<i ${galaxy(f.name)} style="height:${share(m,f.name)}%;background:${color(f.name)}" title="${month(m.month)} · ${genreTitle(f.name)} · ${num(share(m,f.name))}%"></i>`)}</button>`)}
    </div>${axis(monthly)}<output class="flowNote">Focus a month to see its mix. Select a genre to fly to its galaxy.</output>
    <div class="flowLegend">${ticks(families,f=>genreAction(f.name,`<i></i>${esc(f.name)} <b></b>`))}</div>`
}

function annual(r){
  return `<div class="annualRows">${ticks(r.annual,y=>`<div>
    <button data-range-id="${y.year}">${y.year}<small>${num(y.hours)} h</small></button>
    ${ticks(y.leaders,a=>artistActions(a,`<span>${esc(a.name)}</span><small>${num(a.share)}%</small>`,ink(a.family)))}
  </div>`)}</div>`
}
function axis(months){
  return `<div class="chartAxis"><span>${month(months[0].month)}</span><span>${months.length>1?month(months.at(-1).month):''}</span></div>`
}
export function line(months,values,unit,tone){
  const valid=values.filter(x=>x!=null)
  if(!valid.length)return empty('Not enough listening in adjacent months to compare.')
  const max=Math.max(1,...valid)
  const left=i=>values.length===1?50:i/(values.length-1)*100
  const top=v=>94-v/max*86
  // Leave gaps when a month lacks a comparison. Keep isolated observations.
  const path=values.map((v,i)=>v==null?'':(values[i-1]==null?'M':'L')+left(i)+' '+top(v)).join(' ')
  const peak=values.indexOf(Math.max(...valid))
  const label=i=>month(months[i].month)+' · '+num(values[i])+unit
  return `<div class="chartTrend" style="--tone:${tone}">
    <output>${label(peak)}</output>
    <div><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="${path}"/></svg>
    ${ticks(values,(v,i)=>v==null?'':`<button data-point title="${label(i)}" aria-label="${label(i)}"
      style="left:${left(i)}%;--y:${top(v)}%;width:${Math.min(8,100/values.length)}%" tabindex="${i===peak?0:-1}"></button>`)}</div>
    ${axis(months)}</div>`
}
function calendar(r,reports){
  const max=Math.max(1,...r.monthly.map(m=>m.hours))
  return `<div class="chartCalendar"><div><span></span>${ticks([...'JFMAMJJASOND'],m=>`<span>${m}</span>`)}</div>
    ${ticks(r.annual,y=>`<div><button data-range-id="${y.year}">${y.year}</button>${ticks(Array.from({length:12}),(_,i)=>{
      const m=r.monthly.find(m=>m.month===y.year+'-'+String(i+1).padStart(2,'0'))
      const label=m?month(m.month)+' · '+num(m.hours)+' hours · '+num(m.plays)+' plays':'Outside the selected period'
      return `<button title="${label}" aria-label="${label}" ${m&&Object.hasOwn(reports,m.month)?'data-range-id="'+m.month+'"':'disabled'} style="--power:${m?.hours ? .14+.86*m.hours/max : .035}"></button>`
    })}</div>`)}</div>
    <p class="chartNote">Choose a year or month to filter all charts. Dark cells have no plays of 30 seconds or more.</p>`
}
function compare({monthly,families},state){
  if(monthly.length<2)return empty('Choose a longer period to compare two months.')
  const a=monthly.find(m=>m.month===state.earlier)||monthly[0],b=monthly.find(m=>m.month===state.later)||monthly.at(-1)
  const options=monthly.map(m=>[m.month,month(m.month)])
  return `<div class="chartFields">${field('First month','earlier',options,a.month)}${field('Second month','later',options,b.month)}</div>
    <div class="monthPair">${ticks([a,b],m=>`<div><strong>${num(m.hours)} h</strong><small>${num(m.plays)} plays</small>
      ${m.leaders[0]?artistActions(m.leaders[0],esc(m.leaders[0].name)):'No plays'}</div>`)}</div>
    <div class="monthShares">${ticks(families.filter(f=>a.families[f.name]||b.families[f.name]).slice(0,8),f=>
      `<div ${ink(f.name)}>${genreAction(f.name,`<i></i>${esc(f.name)}`)}${ticks([a,b],m=>`<b style="--size:${share(m,f.name)}%">${num(share(m,f.name))}%</b>`)}</div>`)}</div>`
}

export function chartBody(id,r,state,reports){
  const d=r.discoveries
  switch(id){
    case 'style-mix':return ring(r)
    case 'current-favorites':return bars(r.artists.slice(0,10).map(a=>({...a,value:a.hours,note:num(a.plays)+' plays'})),n=>num(n)+' h')
    case 'rising-fading':return r.comparison.available?
      bars(r.comparison.movements.slice(0,8).map(a=>({...a,value:a.delta,note:num(a.before)+' → '+num(a.after)})),n=>(n>0?'+':'')+num(n)+' pp',true):
      empty('Each half of the period needs at least 30 plays.')
    case 'period-shift':return behavior(r)
    case 'listening-pulse':return rhythm(r)
    case 'artist-network':return network(r,{esc,num,date,color,artistActions})
    case 'style-bridges':return bars(r.graph.genreEdges.slice(0,10).map(e=>({source:e.source,target:e.target,value:e.count,
      color:`linear-gradient(90deg,${color(e.source)},${color(e.target)})`})))
    case 'bridge-artists':return bars(r.graph.bridges.map(a=>({...a,value:a.styleCount,note:a.neighbors+' neighbours'})),n=>n+(n===1?' style':' styles'))
    case 'artist-neighborhood':return neighbors(r,state)
    case 'artist-path':return path(r,state)
    case 'genre-flow':return flow(r)
    case 'era-artists':return annual(r)
    case 'taste-phases':return line(r.monthly,r.monthly.map(m=>m.change),'%',palette.Electronic)
    case 'listening-density':return calendar(r,reports)
    case 'returns':return d.returns.length?`<div class="chartReturns">${ticks(d.returns.slice(0,8),a=>
      artistActions(a,`<span>${esc(a.name)}<small>${date(a.before)} → ${date(a.at)}</small></span><b>${num(a.days)} days</b>`))}</div>`:
      empty('No returns after 180 days away and at least five earlier plays.')
    case 'era-compare':return compare(r,state)
    case 'new-artists':return bars(d.newArtists.map(a=>({...a,value:a.plays,note:date(a.first)})))
    case 'forgotten-artists':return bars(d.forgotten.map(a=>({...a,value:a.plays,note:num(a.days)+' days away'})))
    case 'rediscovered-artists':return bars(d.retained.map(a=>({...a,value:a.plays,note:num(a.days)+' days'})))
    case 'taste-boundary':{
      let total=d.baselineArtists
      return line(r.monthly,r.monthly.map(m=>total+=m.discoveries),' artists',palette.Rock)
    }
    default:throw Error('Missing chart '+id)
  }
}

export function inspectPoint(el,r){
  const root=el.closest('.chartBody')
  if(el.hasAttribute('data-point')||el.hasAttribute('data-hour')){
    const plot=el.closest('.chartTrend,.chartBody')
    const previous=plot.querySelector('[data-point][tabindex="0"],[data-hour][tabindex="0"]')
    if(previous)previous.tabIndex=-1
    el.tabIndex=0
    plot.querySelector('output').textContent=el.title
  }else if(el.hasAttribute('data-slice')){
    const i=+el.getAttribute('data-slice'),f=r.families[i],donut=root.querySelector('.chartDonut')
    donut.style.setProperty('--tone',color(f.name))
    donut.querySelector('strong').textContent=num(f.share)+'%'
    donut.querySelector('span').textContent=f.name
    for(const segment of root.querySelectorAll('circle[data-slice]'))segment.setAttribute('stroke-width',+segment.dataset.slice===i?23:17)
    for(const b of root.querySelectorAll('button[data-slice]'))b.setAttribute('aria-pressed',String(+b.dataset.slice===i))
  }else if(el.hasAttribute('data-flow')){
    const m=r.monthly.find(m=>m.month===el.dataset.flow)
    root.querySelector('output').textContent=month(m.month)+' · '+num(m.plays)+' plays · '+num(m.hours)+' hours'
    root.querySelectorAll('.flowLegend b').forEach((b,i)=>{b.textContent=num(share(m,r.families[i].name))+'%'})
    for(const b of root.querySelectorAll('[data-flow]')){
      b.tabIndex=b===el?0:-1
      b.setAttribute('aria-pressed',String(b===el))
    }
  }
}
