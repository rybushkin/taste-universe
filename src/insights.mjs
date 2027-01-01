import palette from './orbit-colors.json'
import {label,proximity,styleKey} from './context.mjs'
import {summarize} from './genres.mjs'
import {distance,duration} from './listening.mjs'
import {clock} from './ranking.mjs'
import {albumRanking} from './albums.mjs'

const $=id=>document.getElementById(id)
const num=n=>n.toLocaleString('en-US')
const date=d=>new Date(d+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
const tabs=(action,items,index)=>'<div class="creditFilters">'+items.map((s,i)=>
  '<button data-'+action+'="'+i+'" aria-pressed="'+(i===index)+'">'+s+'</button>').join('')+'</div>'
const period=y=>y||'All years'
const method='Galaxies use local genre tags. Tracks without a genre appear under Unknown. Positions are for navigation.'

export function insights({panel,esc,summary,row,external,chip,artists,years,genres,stats,albums,context,getYear}){
  let term='',filter=0
  function directory(resume=false){
    if(!resume){term='';filter=0}
    const {items,heard}=context()
    const options=['All '+num(items.length),'In history '+num(heard),'Outside '+num(items.length-heard)]
    panel('directory','All styles',tabs('filter-styles',options,filter)+
      '<input type="search" id="query" aria-label="Style name" autocomplete="off" placeholder="Find a style">'+
      '<div id="results"></div>')
    const input=$('query'),results=$('results')
    const sorted=items.filter(s=>filter===0||(filter===1?!!s.count:!s.count)).sort((a,b)=>
      b.mass-a.mass||(a.distance??2)-(b.distance??2)||a.name.localeCompare(b.name))
    let max=45
    function display(){
      term=input.value
      const q=styleKey(term)
      const list=sorted.filter(s=>styleKey(s.name).includes(q))
      if(q)list.sort((a,b)=>Number(styleKey(b.name)===q)-Number(styleKey(a.name)===q))
      results.innerHTML=list.slice(0,max).map(s=>row('point',s.id,label(s.name),
        (s.count?num(s.count)+' plays':proximity(s))+(s.near?' · near '+label(s.near.name):'')+(!s.pos?' · outer rim':''))).join('')||summary('No matches in this catalogue.')
      if(list.length>max){
        results.insertAdjacentHTML('beforeend','<button id="moreStyles" class="row">Show more · '+num(list.length-max)+' left</button>')
        $('moreStyles').onclick=()=>{max+=60;display()}
      }
    }
    input.oninput=()=>{max=45;display()}
    input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();results.querySelector('[data-point]')?.click()}}
    input.value=term;display()
    if(innerWidth>760)input.focus()
  }
  function point(s,fromList=false){
    const status=s.count?num(s.count)+(s.count===1?' play':' plays'):'No matching tag'
    const detail=s.count?'Tracks tagged with this style appear in your archive. A track can carry more than one tag.':
      s.near?'The nearest of your leading styles is '+label(s.near.name)+'. Positions are for navigation only.':
      'This catalogue entry has no mapped comparison for this period.'
    let html='<button class="crumb" data-list="'+Number(fromList)+'">'+ICONS['arrow-left']+' '+(fromList?'Back to results':'All styles')+'</button>'+
      chip(status+' · '+period(years[getYear()]))+summary(detail)
    html+=row('dive',s.id,'Fly into '+label(s.name),s.samples.length+(s.samples.length===1?' artist':' artists')+' · examples',ICONS.orbit)
    html+=row('locate',s.id,'Show on map',s.pos?proximity(s):'Outer rim · distance unknown',ICONS['locate-fixed'])
    const entry=s.count?s:s.near
    if(entry)html+=row('branch',entry.id,'Fly to '+label(entry.name),entry.family+' · '+num(entry.count)+' tagged plays')
    if(s.samples.length)html+=chip('Example recordings')+
      s.samples.slice(0,3).map(([artist,title])=>'<div class="row"><span><strong>'+esc(title)+'</strong><small>'+esc(artist)+'</small></span></div>').join('')
    if(s.pos){
      const neighbors=context().placed.filter(o=>o!==s&&!o.count).map(o=>[o,Math.hypot(s.pos[0]-o.pos[0],s.pos[1]-o.pos[1])])
        .sort((a,b)=>a[1]-b[1]).slice(0,3)
      if(neighbors.length)html+=chip('Explore nearby styles')+neighbors.map(([o])=>row('point',o.id,label(o.name),proximity(o))).join('')
    }
    html+=row('guide',1,'How distance works','About the map')
    panel('point',label(s.name),html)
  }
  function recordings(style,acts,index){
    const detail=index!=null
    let html=summary(detail?label(style.name)+' · Catalogue recordings':'Select an artist to approach their planet.')
    if(detail){
      const a=acts[index]
      if(a.via)html+=chip('Your connection · '+a.via.host.name)+summary(a.via.reason)+
        external(a.via.source,a.via.caption,a.via.label+' · '+(a.via.source.includes('musicbrainz.org')?'MusicBrainz':'Source'))+chip('Catalogue examples')
      html+=a.titles.map(title=>'<div class="row"><span><strong>'+esc(title)+'</strong><small>'+esc(a.name)+'</small></span></div>').join('')
      if(a.heard)html+=row('fly',a.member.id,'Visit my orbit',num(a.heard)+' plays in this period')
    }else{
      html+=acts.map((a,i)=>row('act',i,a.name,a.titles.join(' / '))).join('')
    }
    html+=chip('Source')+summary('Up to 12 examples from this library. Viewing a recording does not add a play.')
    panel('recordings',detail?acts[index].name:label(style.name),html)
  }
  let metric='distance',report=0
  function analytics(choice,period=getYear(),model=context(),section=0){
    if(section!==null)report=section
    if(choice==='plays'||choice==='distance')metric=choice
    const journey=metric==='distance'
    const y=period,p=y<0?stats.all:stats.annual[y]
    const {heard,items}=model
    const data=summarize(artists,genres,y)
    const groups=data.groups.slice().sort((a,b)=>b.weight-a.weight)
    const hits=a=>y<0?a.plays:a.years[y]
    const top=artists.filter(a=>hits(a)>0).map(a=>({a,value:journey?duration(a,y):hits(a)}))
      .sort((a,b)=>b.value-a.value).slice(0,report===1?25:5)
    const measure=p=>journey?p.ms:p.plays
    const max=Math.max(1,...stats.annual.map(measure))
    const metrics=[['Plays',p.plays],['Hours',Math.round(p.ms/36e5)],['Artists',p.artists],['Tracks',p.tracks]]
    let html=tabs('report',['Overview','Artists','Tracks','Genres','Albums'],report)+
      '<div class="archiveMenu" role="group" aria-label="Listening charts">'+
      '<button data-charts="all">'+ICONS['chart-no-axes-column']+'All 20 charts'+ICONS['arrow-right']+'</button>'+
      ['Now','Connections','Eras','Discoveries'].map(label=>
        '<button data-charts="'+label.toLowerCase()+'">'+label+'</button>').join('')+'</div>'
    const switches='<div class="periodSwitch"><div><button data-metric="distance" aria-pressed="'+journey+'">'+(report?'Time':'Distance')+'</button> <button data-metric="plays" aria-pressed="'+!journey+'">Plays</button></div><button data-period="-1" aria-pressed="'+(y<0)+'">All years</button></div>'
    if(report){
      html+='<div class="reportYears">'+['All',...years].map((year,i)=>'<button data-period="'+(i-1)+'" aria-pressed="'+(i-1===y)+'">'+year+'</button>').join('')+'</div>'
      const rank=i=>String(i+1).padStart(2,'0')+'  ·  '
      if(report===1){
        html+=switches+top.map(({a,value},i)=>row('fly',a.id,rank(i)+a.name,journey?(value/36e5).toFixed(1)+' hours':num(value)+' plays')).join('')
      }else if(report===2){
        const tracks=[]
        for(const a of artists)if(hits(a))for(const t of a.tracks){
          const n=y<0?t.n:t.counts[y]
          if(n)tracks.push({a,t,n})
        }
        html+=chip('Most played tracks')+tracks.sort((a,b)=>b.n-a.n).slice(0,25).map(({a,t,n},i,list)=>
          '<div class="row reportTrack"><span>'+
          '<button data-track="'+esc(t.track)+'" data-track-artist="'+a.id+'" title="Fly to '+esc(a.name)+' and show this track"><span><strong>'+esc(rank(i)+t.title)+'</strong>'+
          (list.some(r=>r.a===a&&r.t!==t&&r.t.title===t.title)?'<span class="trackAlbum">'+esc(t.album)+'</span>':'')+'</span></button>'+
          '<button data-fly="'+a.id+'" title="Fly to '+esc(a.name)+'">'+ICONS.orbit+esc(a.name)+'</button>'+
          '</span><small>'+num(n)+(n===1?' play':' plays')+'</small>'+
          (document.body.dataset.source==='demo'?'':'<a href="https://open.spotify.com/track/'+encodeURIComponent(t.track)+'" target="_blank" rel="noopener noreferrer" title="Open in Spotify" aria-label="Open '+esc(t.title)+' in Spotify">'+ICONS['arrow-up-right']+'</a>')+'</div>').join('')
      }else if(report===4){
        const releases=albums[y+1]
        html+=switches+chip('Top albums · '+(years[y]||'All years'))+
          albumRanking(releases,journey).map((r,i)=>{
            const artist=artists[r.artist].name
            const value=journey?num(+(r.ms/36e5).toFixed(1))+' h':num(r.plays)+' plays'
            return `<button class="albumRow" data-album="${releases.indexOf(r)}" title="Fly to ${esc(artist)} and show album tracks">
              <span class="albumRank">${String(i+1).padStart(2,'0')}</span>
              ${r.art?`<img src="${r.art}" alt="" width="56" height="56">`:`<span class="missingArt">${ICONS['disc-3']}</span>`}
              <span class="albumName"><strong>${esc(r.title)}</strong><small>${esc(artist)}</small></span>
              <span class="albumMeasure">${value}</span>
            </button>`
          }).join('')
      }else{
        html+=chip('Share of plays')+groups.filter(g=>g.weight>0).map((g,i)=>
          row('family',g.id,rank(i)+g.name,(100*g.share).toFixed(1)+'% · '+num(g.members.size)+' artists')).join('')
      }
      panel('analytics','Analytics',html)
      return
    }
    html+='<p class="period">'+date(p.start)+' – '+date(p.end)+' · UTC</p>'+
      '<div class="totals">'+metrics.map(([k,n])=>'<div><strong>'+num(n)+'</strong><small>'+k+'</small></div>').join('')+'</div>'+
      '<div class="mileage"><strong>'+distance(p.ms)+'</strong><span>One light-second for each second of listening.</span></div>'+
      switches+
      '<div class="yearBars">'+stats.annual.map((v,i)=>{
        const title=years[i]+' · '+distance(v.ms)+' · '+num(v.plays)+' plays · '+v.months+' months with data'
        return '<button class="'+(v.months<12?'partial':'')+'" data-period="'+i+'" title="'+title+'" aria-label="'+title+'" aria-pressed="'+(y===i)+'"><i style="height:'+Math.max(2,Math.round(measure(v)*72/max))+'px"></i>'+String(years[i]).slice(-2)+'</button>'
      }).join('')+'</div>'+
      summary(y<0?'Pick a year to see its stats. Stripes mark years with fewer than 12 months of data.':p.months+' months with data · '+num(p.fresh)+' artists first heard in '+years[y]+'.')+
      '<button class="contextLink" data-world><span><strong>'+num(heard)+' of '+num(items.length)+' styles</strong><small>Matched by tag · Explore the map</small></span>'+ICONS.telescope+'</button>'+
      '<div class="leaders"><div>'+chip('Top genres · share')+groups.slice(0,5).map(g=>
        '<button data-family="'+g.id+'"><i style="background:'+palette[g.name]+'"></i><span>'+esc(g.name)+'</span><small>'+(100*g.share).toFixed(1)+'%</small></button>').join('')+'</div>'+
      '<div>'+chip(journey?'Farthest · light-hours':'Top artists · plays')+top.map(({a,value})=>'<button data-fly="'+a.id+'"><span>'+esc(a.name)+'</span><small>'+(journey?(value/36e5).toFixed(1):num(value))+'</small></button>').join('')+'</div></div>'+
      '<p class="statNote">Plays start at 30 seconds. Hours include shorter streams. A play is shared equally across its genre families. Some tags are estimates.</p>'
    panel('analytics','Analytics',html)
  }
  function guide(tab=0){
    let html=tabs('guide',['Guide','About','Spotify'],tab)
    if(!tab){
      html+=row('import',1,'Import history','Spotify ZIP or audio JSON · This browser only')+
        row('intro',1,'Watch intro','Fly from a galaxy to your first play',ICONS.play)+
        chip('First flight')+summary('In My music, drag toward a galaxy to see who you listened to longest in that style. Release to fly there, or tap the artist. Tap a galaxy to explore the whole style. Pick a year to change the ranking.')+
        chip('Flight controls')+summary('Hold W to fly forward and S to reverse. A and D strafe. Q descends and E climbs. Drag or use the arrow keys to turn a full 360° in any direction. Scroll sideways to turn in flight. Hold Shift with a direction for up to 4× thrust. Press Esc to brake or R to recenter.')+
        summary('On the map, point at a destination and hold W to dive or S to pull back. A / D turn, Q / E tilt. In the outer sky they pan the view. Tap ↑ or ↓ to travel one level.')+
        row('hole',1,'Enter black hole','B · Random tracks from your history')+
        summary('Boost straight ahead for a few seconds to find the black hole. Fly in or tap its centre. Stars spiral into the rim. Hold Shift or Boost to speed up the vortex and your flight. A glint marks a track you played just once. Hover to hold a track. Select it to jump straight to the artist. Space shuffles and Esc jumps back.')+
        chip('01   /   Find your way')+summary('Scroll out from your genres to see the full sky. Point at a style and scroll in, or tap its name to fly to its artists. Zoom into the centre for your genres. Shift + scroll magnifies the star field.')+
        chip('02   /   Fly in')+summary('Aim at a galaxy. Scroll or tap to move from genre to subgenre to artist. Select the TASTE logo to go home. Backspace returns to the previous stop. Select a year to see what changed. Hover over an artist to see your most played release. Open Tracks for the all-time play count.')+
        summary('Planet size reflects your listening time. The number below each name counts plays of 30 seconds or more.')+
        chip('03   /   My music')+summary('Press Play beside the years to watch your listening history unfold. The title below the featured artist is the first track you played. The top five ranks artists by listening time so far. Hold Shift to speed up or select a year to jump ahead.')+
        summary('Press Space to pause. Pick a planet to see the tracks you played that month up to the pause. If you haven’t played the artist yet that month, the list shows the last month you did. Stats pauses the flight while you compare years. Esc returns you to the map or orbit.')+
        summary('Each second you listened adds one light-second to your journey. The distance measures time spent listening, independently of the positions on the map. A link means you played two different artists back to back for at least 30 seconds each, up to 10 minutes apart.')+
        chip('04   /   Discovery')+summary('The fictional demo has sample recording credits. Imported archives use your own listening links.')+
        '<details class="keys"><summary>Keyboard & touch controls</summary>'+
        [['Backspace','Previous view'],['U','Map / Return'],['Space','Scan'],['W / S','Forward / reverse'],['A / D','Strafe'],['Arrows or drag','Look around'],['Q / E','Down / up'],['Hold Shift','Boost up to 4×'],['R / H','Recenter / home'],['/  or  ⌘ K','Find an artist'],['M / F','Missions / fullscreen'],['Esc','Close / brake'],['Hold double arrow','Fly, then boost on touchscreens']].map(([x,y])=>'<div class="row line"><span>'+x+'</span><small>'+y+'</small></div>').join('')+'</details>'+
        row('world','','Explore all styles','See your taste in context')
    }else if(tab===1){
      const {all}=stats
      html+=chip('TASTE  /  Universe 0.1')+
        '<div class="mileage"><strong>'+distance(all.ms)+'</strong><span>'+date(all.start)+' – '+date(all.end)+'</span></div>'+
        summary('You spent '+clock(all.ms)+' listening to '+num(all.artists)+(all.artists===1?' artist.':' artists.')+' Imagine travelling at the speed of light for every second you listened. That’s the distance you’ve covered.')+
        row('intro',1,'Watch intro','Explore your universe in four chapters',ICONS.play)+
        row('analytics','','Analytics','Your rankings and all 20 TASTE charts')+
        chip('My music')+summary('A planet appears after 30 seconds of listening to a track. Links connect artists played back to back within ten minutes. Listening time determines favourite artists and planet size.')+
        chip('Local data')+summary('The demo is fictional. Importing a Spotify archive replaces it on this device. Genre tags are optional. The standard export groups untagged artists under Unknown.')+
        row('import',1,'Manage history','Import your archive or restore the demo')
    }else{
      html+=summary('Request Extended streaming history in Spotify privacy settings. When it arrives, choose the ZIP or select the audio JSON files together. Check the preview before saving.')+
        row('import',1,'Import history','Read locally in this browser')+
        external('https://www.spotify.com/account/privacy/','Request your history','Spotify privacy settings')
    }
    panel('help',['Flight controls','About Flight','Spotify'][tab],html)
    if(tab!==0||document.activeElement===document.body)$('content').querySelector('[data-guide="'+tab+'"]').focus({preventScroll:true})
  }
  return {directory,point,recordings,analytics,guide,filter(i){filter=i;directory(true)}}
}
