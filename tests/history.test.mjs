import test from 'node:test'
import assert from 'node:assert/strict'
import {strToU8,zipSync} from 'fflate'
import {readHistory} from '../import-audio.mjs'
import {demo,demoCredits} from '../demo.mjs'
import {catalog} from '../catalog.mjs'
import {reportsFor} from '../library.mjs'
import {listeningLinks} from '../src/listening.mjs'
import {arrange} from '../src/world.mjs'

function event(id,minute,extra={}){
  return {
    ts:new Date(Date.UTC(2022,3,1,12,minute)).toISOString(),ms_played:60000,
    master_metadata_album_artist_name:'Orbit '+id,master_metadata_track_name:'Example '+id,
    master_metadata_album_album_name:'Sky '+id,spotify_track_uri:'spotify:track:'+String(id).padStart(22,'0'),...extra
  }
}
const json=rows=>new File([JSON.stringify(rows)],'audio.json')
const zip=entries=>new File([zipSync(entries)],'extended.zip')

test('ZIP and JSON combine chronologically, ignore non-audio files, deduplicate and drop private fields',async()=>{
  const row=event(1,3,{ip_addr:'PRIVATE',platform:'PRIVATE',username:'PRIVATE',offline_timestamp:123})
  const input=zip({'nested/Streaming_History_Audio_2022_0.json':strToU8(JSON.stringify([row,null])),
    'Streaming_History_Video_2022.json':strToU8('ignored'),'profile.json':strToU8('private')})
  const data=await readHistory([input,json([row,event(2,2),{spotify_episode_uri:'episode'}])])
  assert.equal(data.plays,2)
  assert.deepEqual(data.archive.events.map(e=>e.name),['Orbit 2','Orbit 1'])
  assert.equal(data.archive.files,2)
  assert.equal(data.archive.duplicates,1)
  assert.equal(data.archive.invalid,1)
  assert.equal(data.archive.nonMusic,1)
  assert.doesNotMatch(JSON.stringify(data.archive),/PRIVATE|offline_timestamp/)
  assert.deepEqual([...data.tags.values()],[['unknown'],['unknown']])
})

test('reject unreadable, unrelated, empty, too large and fragment-only histories',async()=>{
  await assert.rejects(readHistory([json([])]),/No music/)
  await assert.rejects(readHistory([json([event(1,1,{ms_played:29999})])]),/30 seconds/)
  await assert.rejects(readHistory([zip({'profile.json':strToU8('[]')})]),/No Streaming/)
  await assert.rejects(readHistory([new File(['{}!'],'x.json')]),/Could not read/)
  await assert.rejects(readHistory([{size:129*1024*1024}]),/smaller batch/)
})

test('single play supports the map, replay, leader, artist, album and chart drill-downs',async()=>{
  const data=await readHistory([json([event(1,1)])])
  const c=catalog(data.archive,data.tags)
  arrange(c.artists)
  assert.deepEqual(c.years,[2022])
  assert.deepEqual(c.genres,['Unknown'])
  assert.deepEqual(c.styles[0].leaders[0],[0,60000])
  assert.equal(c.history.replay.sequence.length,1)
  assert.equal(c.albums[0][0].title,'Sky 1')
  const r=reportsFor(data)
  for(const id of ['all','2022','2022-04','90d','365d'])assert.equal(r[id].summary.plays,1)
  assert.equal(r['2022-05'],undefined)
})

test('duration determines leaders and size, sessions exclude long gaps and non-qualifying plays',async()=>{
  const genres=['techno']
  const data=await readHistory([json([
    event(1,1,{genres}),event(1,2),event(2,5,{genres,ms_played:180000}),
    event(3,19),event(4,20,{ms_played:25000})
  ])])
  const c=catalog(data.archive,data.tags)
  assert.equal(c.artists.length,3)
  assert.ok(c.artists[1].reach>c.artists[0].reach)
  assert.deepEqual(c.styles.find(s=>s.name==='techno').leaders[0],[1,180000])
  assert.equal(c.history.replay.leaders.at(-1)[1],1)
  assert.equal(c.stats.all.ms,385000)
  const links=listeningLinks(c.artists,c.history.pairs)
  assert.deepEqual(links(c.artists[0],-1).map(l=>l.to),[1])
  assert.deepEqual(links(c.artists[2],-1),[])
  assert.ok(c.artists.every(a=>!a.links.length))
})

test('demo is repeatable, uses synthetic track IDs and has reciprocal sample credits',()=>{
  const data=demo(),c=catalog(data.archive,data.tags)
  assert.equal(c.artists.length,48)
  assert.equal(c.plays,12480)
  assert.equal(c.styles.length,12)
  assert.ok(data.archive.events.every(e=>/^demo[0-9]{18}$/.test(e.track)))
  demoCredits(c.artists)
  for(const a of c.artists)for(const link of a.links)assert.ok(c.artists[link.to].links.some(b=>b.to===a.id))
  const r=reportsFor(data)
  assert.equal(r.all.summary.plays,c.plays)
  assert.equal(r.all.artists.length,10)
  assert.equal(Object.keys(r.all.artistHours).length,48)
  for(const a of c.artists){
    const ms=a.listening.reduce((sum,n)=>sum+n,0)
    assert.equal(r.all.artistHours[a.name.toLowerCase()],Math.round(ms/360000)/10)
  }
  assert.equal(c.years.reduce((n,y)=>n+r[y].summary.plays,0),c.plays)
})
