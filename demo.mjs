import {mergeAudio,normalizeAudio} from './lib/history-analytics.ts'

// A repeatable synthetic catalogue. No external artist, track or album IDs.
export function demo(){
  const colors=['Copper','Velvet','Pale','Silver','Solar','Quiet','Violet','Lunar']
  const nouns=['Relay','Parallax','Contours','Transit','Meridian','Semaphore']
  const genres=['techno','indie rock','abstract hip hop','dream pop','neo soul','cool jazz','ambient','folk','orchestral','funk','house','synth pop']
  const tracks=['Refraction','Double Exposure','Local Midnight','Afterglow','Twilight Signal','Ice Drift','Slow Return','Inclination','Outer Harbor']
  const rows=[],tags=new Map()
  let seed=71
  const pick=n=>Math.floor(n*((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296))
  for(let month=0;month<96;month++){
    const year=2018+Math.floor(month/12)
    const pool=Math.min(48,6+Math.floor(month/2))
    for(let day=1;day<27;day+=2){
      let at=Date.UTC(year,month%12,day,8+pick(14))
      const favorite=Math.floor(month/12)*5
      for(let i=0;i<10;i++){
        const index=pick(10)<4?favorite:pick(pool)
        const n=pick(9),ms=62000+pick(240)*1000
        const id='demo'+String(index*10+n).padStart(18,'0')
        tags.set(id,[genres[index%genres.length]])
        at+=ms
        rows.push({ts:new Date(at).toISOString(),ms_played:ms,spotify_track_uri:'spotify:track:'+id,
          master_metadata_album_artist_name:colors[index%8]+' '+nouns[Math.floor(index/8)],
          master_metadata_album_album_name:['Night Atlas','Signal Path','Cloud Almanac'][Math.floor(n/3)]+' '+(index+1),
          master_metadata_track_name:tracks[n]+' / '+(index+1)})
      }
    }
  }
  return {archive:mergeAudio([normalizeAudio(rows)]),tags}
}

export function demoCredits(artists){
  for(const a of artists){
    for(const jump of [1,5,11]){
      const b=artists[(a.id+jump)%artists.length]
      const works=[{actor:a.id,role:'recording',title:a.tracks[0].title,source:'demo'}]
      a.links.push({to:b.id,rank:62-jump,works})
      b.links.push({to:a.id,rank:62-jump,works})
    }
  }
}
