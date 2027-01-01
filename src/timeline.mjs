// Index at the first Play. Geometry, counters and the scrubber all read the
// same play position, including when seeking backwards or skipping a year.
function floorIndex(rows,x,key){
  let l=0,r=rows.length
  while(l<r){
    const m=(l+r)>>>1
    if(key(rows[m])<=x)l=m+1
    else r=m
  }
  return l-1
}
const first=row=>row[0],when=row=>row.at,begin=row=>row.start,clock=row=>row.time
export function timeline({sequence,days,mileage,leaders=[]}){
  const last=sequence.length-1
  const births=[],edges=[],seen=new Set(),byId=new Map()
  let prev
  for(const [at,value] of sequence.entries()){
    const id=Math.abs(value)-1
    if(!byId.has(id)){
      const b={id,at,routes:[]}
      births.push(b)
      byId.set(id,b)
    }
    if(value>0){
      const key=Math.min(id,prev)*4294967296+Math.max(id,prev)
      if(!seen.has(key)){
        seen.add(key)
        const edge={from:prev,to:id,at}
        edges.push(edge)
        byId.get(prev).routes.push(edge)
        byId.get(id).routes.push(edge)
      }
    }
    prev=id
  }
  // Slow down the opening. Then aim each leg at a newly discovered artist
  // with several new neighbours spread through the next part of the archive.
  const stops=[births[0]]
  const firstArrival=edges.length&&byId.get(edges[0].to)
  if(firstArrival&&firstArrival.at===edges[0].at&&firstArrival.at<100)stops.push(firstArrival)
  const leg=7200
  for(let i=450;i<last-leg*.55;i+=leg){
    let best=null,high=-1
    for(let j=floorIndex(births,i-1,when)+1;j<births.length&&births[j].at<i+leg*.32;j++){
      const b=births[j],bins=new Set()
      let n=0
      for(const e of b.routes){
        if(e.at>=i+leg)break
        bins.add(Math.floor((e.at-b.at)*6/leg))
        n++
      }
      const score=bins.size+Math.log1p(n)*.8
      if(score>high){high=score;best=b}
    }
    if(best)stops.push(best)
  }
  let duration=0
  const shots=stops.map((b,i)=>{
    const start=b.at,end=(stops[i+1]?.at??last+1)-1
    const routes=b.routes.filter(r=>r.at>=start&&r.at<=end)
    const span=i===0&&end<100?3.4:5
    const shot={id:b.id,start,end,routes,time:duration,span}
    duration+=span
    return shot
  })
  function at(p){
    // seconds(index) may round down by a fraction of a floating-point ulp.
    const index=Math.max(0,Math.min(last,Math.floor(p+1e-8)))
    return {index,day:days[floorIndex(days,index,first)][1],ms:mileage[index],
      artists:floorIndex(births,index,when)+1,links:floorIndex(edges,index,when)+1,
      leaders:leaders[floorIndex(leaders,index,first)],shot:floorIndex(shots,index,begin)}
  }
  function seconds(p){
    const s=shots[floorIndex(shots,p,begin)]
    return s.time+s.span*(p-s.start)/(s.end+1-s.start)
  }
  function position(time){
    const s=shots[floorIndex(shots,time,clock)]
    return Math.min(last,s.start+(s.end+1-s.start)*(time-s.time)/s.span)
  }
  // Give each year one full cell on the scrubber, even if the archive has
  // very few plays for it. Travel within a cell follows the listening pace.
  const years=[]
  for(const [index,day] of days){
    const year=new Date(day*86400000).getUTCFullYear()
    if(years.at(-1)?.year!==year)years.push({year,time:seconds(index)})
  }
  const end=i=>years[i+1]?.time??duration
  function progress(time){
    const i=floorIndex(years,time,clock)
    return i+(time-years[i].time)/(end(i)-years[i].time)
  }
  function fromProgress(value){
    const i=Math.min(years.length-1,Math.floor(value))
    return years[i].time+(value-i)*(end(i)-years[i].time)
  }
  return {births,edges,byId,shots,at,duration,seconds,position,last,years,progress,fromProgress}
}
