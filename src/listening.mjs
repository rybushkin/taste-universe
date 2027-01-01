const hour=3600000,lightYear=365.25*24*hour
export function duration(a,year){
  if(!a.listening)return 0
  return year<0?a.listening.reduce((total,t)=>total+t,0):a.listening[year]||0
}
export function distance(ms){
  const [unit,name]=ms>=lightYear?[lightYear,'year']:ms>=hour?[hour,'hour']:ms>=60000?[60000,'minute']:[1000,'second']
  const n=+(ms/unit).toFixed(unit===lightYear?2:unit===1000?0:1)
  return n.toLocaleString('en-US')+' light-'+name+(n===1?'':'s')
}
export function example(artists,x,y,i,j,day,count){
  return {role:'session',count,actor:x,title:artists[x].tracks[i].title,next:artists[y].tracks[j].title,
    date:new Date(day*86400000).toISOString().slice(0,10)}
}
// Index just the numeric rows once. Resolve titles only for visible artists.
export function listeningLinks(artists,pairs){
  const index=new Map(),cache=new Map()
  let period
  for(const [year,rows] of pairs.entries())for(const row of rows){
    for(const id of [row[0],row[1]]){
      if(!index.has(id))index.set(id,[])
      index.get(id).push([year,row])
    }
  }
  return (a,year)=>{
    if(period!==year){cache.clear();period=year}
    if(cache.has(a.id))return cache.get(a.id)
    const byId=new Map()
    for(const [y,row] of index.get(a.id)||[]){
      if(year>=0&&y!==year)continue
      const [x,z,n]=row,to=x===a.id?z:x
      byId.set(to,{row,count:n+(byId.get(to)?.count||0)})
    }
    const links=[...byId].map(([to,{row:[x,z,,i,j,d],count}])=>({
      to,count,rank:Math.min(96,Math.log2(1+count)*14),works:[example(artists,x,z,i,j,d,count)]
    })).sort((a,b)=>b.count-a.count||b.works[0].date.localeCompare(a.works[0].date))
    cache.set(a.id,links)
    return links
  }
}
