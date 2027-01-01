import {unzipSync} from 'fflate'
import {normalizeAudio,mergeAudio} from './lib/history-analytics.ts'

const maxBytes=128*1024*1024
const maxRows=250000
const audioFile=/(?:^|[\\/])Streaming[_ ]History[_ ]Audio[^\\/]*\.json$/i
const decoder=new TextDecoder()
const limit='Choose a smaller batch (128 MB of audio JSON, up to 250,000 rows).'

export async function readHistory(files){
  let bytes=0,rows=0
  const parts=[],tags=new Map()
  function reserve(n){
    bytes+=n
    if(bytes>maxBytes)throw Error(limit)
  }
  function parse(bytes){
    let entries
    try{entries=JSON.parse(decoder.decode(bytes))}catch{throw Error('Could not read the audio JSON. Choose the original Spotify files.')}
    if(!Array.isArray(entries))throw Error('Select the audio files from Extended streaming history.')
    rows+=entries.length
    if(rows>maxRows)throw Error(limit)
    const part=normalizeAudio(entries)
    parts.push(part)
    // Standard exports have no genre. Accept optional local annotations.
    const valid=new Set(part.events.map(e=>e.track))
    for(const row of entries){
      if(!Array.isArray(row?.genres)||typeof row.spotify_track_uri!=='string')continue
      const id=row.spotify_track_uri.slice(14)
      if(!valid.has(id))continue
      const names=row.genres.slice(0,5).filter(s=>typeof s==='string'&&/^[\p{L}\p{N}][\p{L}\p{N} &./-]{0,48}$/u.test(s)).map(s=>s.toLowerCase())
      if(names.length)tags.set(id,[...new Set(names)])
    }
  }
  if(!files.length||files.length>100||files.reduce((n,f)=>n+f.size,0)>maxBytes)throw Error(limit)
  for(const file of files){
    if(/\.json$/i.test(file.name)){
      reserve(file.size)
      parse(new Uint8Array(await file.arrayBuffer()))
    }else if(/\.zip$/i.test(file.name)){
      const data=new Uint8Array(await file.arrayBuffer())
      let count=0
      const selected=unzipSync(data,{filter:item=>{
        if(!audioFile.test(item.name)||item.name.includes('__MACOSX/'))return false
        if(++count>100)throw Error(limit)
        reserve(item.originalSize)
        if(item.compression===0&&item.size!==item.originalSize)throw Error('Invalid archive size.')
        return true
      }})
      for(const bytes of Object.values(selected))parse(bytes)
    }else throw Error('Choose a Spotify ZIP or audio JSON file.')
  }
  if(!parts.length)throw Error('No Streaming_History_Audio JSON files found in the ZIP.')
  const archive=mergeAudio(parts)
  let plays=0
  for(const e of archive.events){
    if(e.ms>=30000)plays++
    if(!tags.has(e.track))tags.set(e.track,['unknown'])
  }
  if(!plays)throw Error('No music plays of 30 seconds or longer. Choose Spotify Extended streaming history.')
  if(new Set([...tags.values()].flat()).size>1000)throw Error('Too many different genre annotations.')
  return {archive,tags,plays}
}
