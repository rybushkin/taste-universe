import {buildHistoryAnalytics} from './lib/history-analytics.ts'
import {catalog} from './catalog.mjs'
import {demo,demoCredits} from './demo.mjs'
import {readHistory} from './import-audio.mjs'

let active
const el=id=>document.getElementById(id)

function profile(action,profile){
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open('taste-universe',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('profiles')
    request.onerror=()=>reject(request.error)
    request.onsuccess=()=>{
      const db=request.result
      const tx=db.transaction('profiles',action==='get'?'readonly':'readwrite')
      const store=tx.objectStore('profiles')
      const op=action==='put'?store.put(profile,'local'):store[action]('local')
      tx.oncomplete=()=>{db.close();resolve(op.result)}
      tx.onabort=()=>{db.close();reject(tx.error)}
    }
  })
}

export async function loadLibrary(){
  let saved
  try{saved=await profile('get')}catch{el('sourceWarning').hidden=false}
  active=saved||demo()
  const data=catalog(active.archive,active.tags)
  if(!saved)demoCredits(data.artists)
  document.body.dataset.source=saved?'local':'demo'
  el('clearHistory').hidden=!saved
  el('sourceLabel').textContent=saved?'Local history':'Fictional demo'
  wireImport()
  return {...data,isDemo:!saved}
}

function wireImport(){
  const dialog=el('importer'),choose=el('selectHistory'),input=el('historyFiles')
  const build=el('buildHistory'),clear=el('clearHistory'),status=el('historyStatus')
  let pending,version=0
  function reset(){
    pending=null
    version++
    build.hidden=true
    input.value=''
    status.textContent=''
    clear.textContent='Delete local history and return to demo'
    choose.disabled=false
  }
  reset()
  dialog.onclose=reset
  dialog.onkeydown=e=>e.stopPropagation()
  dialog.oncancel=e=>{if(build.disabled)e.preventDefault()}
  el('closeImport').onclick=()=>dialog.close()
  choose.onclick=()=>input.click()
  input.onchange=async()=>{
    const files=Array.from(input.files)
    reset()
    const ticket=version
    if(!files.length)return
    choose.disabled=true
    status.textContent='Reading on this device…'
    try{
      const data=await readHistory(files)
      if(version!==ticket)return
      const {archive:a,plays,tags}=data
      const day=e=>new Date(e.at).toISOString().slice(0,10)
      const missing=[...tags.values()].every(names=>names[0]==='unknown')
      const count=(n,label)=>n+' '+label+(n===1?'':'s')
      status.textContent=[
        day(a.events[0])+'  —  '+day(a.events.at(-1))+' UTC',
        count(a.rawRows,'row')+'   ·   '+count(plays,'play')+' of 30s or more',
        count(a.duplicates,'duplicate')+'   ·   '+(a.nonMusic+a.invalid)+' excluded',
        'Play, artist planets, session links and analytics.',
        missing?'No genre tags. Artists will share the Unknown galaxy.':'Genres from your local tags.'
      ].join('\n')
      pending=data
      build.hidden=false
    }catch(err){
      if(version===ticket)status.textContent=err.code!=null?'Could not read the ZIP. Try the extracted audio JSON files.':err.message
    }finally{if(version===ticket)choose.disabled=false}
  }
  async function change(data){
    const controls=[build,clear,choose,el('closeImport')]
    controls.forEach(b=>b.disabled=true)
    status.textContent=data?'Building your universe…':'Removing local history…'
    try{
      if(data)catalog(data.archive,data.tags)
      await profile(data?'put':'delete',data)
      try{
        for(const key of ['taste.flight.01','taste.flight.discoveries.01','taste.flight.intro.2'])localStorage.removeItem(key)
        sessionStorage.removeItem('taste.flight.trail.01')
      }catch{}
      location.replace('/?mode=mine')
    }catch{
      controls.forEach(b=>b.disabled=false)
      status.textContent='Could not change your library. Check browser storage and the selected files.'
    }
  }
  build.onclick=()=>{if(pending)change(pending)}
  clear.onclick=()=>{
    if(clear.textContent==='Confirm deletion')change(null)
    else clear.textContent='Confirm deletion'
  }
}

function hoursByArtist(events,period,summary){
  const start=Date.parse(period.from),end=Date.parse(period.to)+86400000
  const totals=new Map()
  let plays=0
  for(const e of events){
    if(e.ms<30000||e.at<start||e.at>=end)continue
    totals.set(e.artist,(totals.get(e.artist)??0)+e.ms)
    plays++
  }
  if(plays!==summary.plays||totals.size!==summary.artists)
    throw Error('Inconsistent statistics and genre index for '+period.id)
  return Object.fromEntries([...totals].map(([id,ms])=>[id,Math.round(ms/3600000*10)/10]))
}

// A chart may reference every month on screen. Compute full drill-downs
// only when opened, and keep the cache local to the current profile.
export function reportsFor({archive,tags}=active){
  const reports=Object.create(null),genres=new Map()
  for(const e of archive.events)if(!genres.has(e.artist))genres.set(e.artist,tags.get(e.track))
  function report(id){
    const {source,period,summary,monthly,annual,families,heatmap,artists,comparison,graph,discoveries}=
      buildHistoryAnalytics(archive,id,genres,undefined,new Map(),tags)
    return {source,period,summary,monthly,annual,families,heatmap,artists:artists.slice(0,10),
      comparison,graph,discoveries,artistHours:hoursByArtist(archive.events,period,summary)}
  }
  reports.all=report('all')
  for(const id of new Set(['90d','365d',...reports.all.source.years,...reports.all.monthly.filter(m=>m.plays).map(m=>m.month)])){
    let cached
    Object.defineProperty(reports,id,{get:()=>cached??=report(String(id))})
  }
  return reports
}
