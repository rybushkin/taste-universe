// The artist may have gone quiet months before the pause. Find their last
// play first, then walk that UTC month backwards to keep recency order.
export function tracksAt({sequence,tracks,days},artistId,index){
  let k=Math.min(Math.floor(index),sequence.length-1)
  while(k>=0&&Math.abs(sequence[k])!==artistId+1)k--
  if(k<0)return null
  let d=days.findLastIndex(([start])=>start<=k)
  const day=days[d][1],first=day-new Date(day*86400000).getUTCDate()+1
  const recent=new Map()
  let plays=0
  for(;d>=0&&days[d][1]>=first;d--){
    const [start,date]=days[d]
    for(;k>=start;k--){
      if(Math.abs(sequence[k])!==artistId+1)continue
      const track=tracks[k]
      if(!recent.has(track))recent.set(track,{track,count:0,day:date})
      recent.get(track).count++
      plays++
    }
  }
  return {day,plays,tracks:[...recent.values()]}
}
