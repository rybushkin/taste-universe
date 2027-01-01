export const artistKey=name=>name.normalize('NFC').trim().toLowerCase()

// A comma can be part of a band's name. Keep the credited act intact.
// The catalogue never appends listeners, statistics or synthetic artist edges.
export function roster(style,index,year){
  const acts=new Map()
  for(const [i,[name,title]] of style.samples.entries()){
    const key=artistKey(name)
    if(!acts.has(key)){
      const member=index.get(key)
      const heard=member?(year<0?member.plays:member.years[year]||0):0
      acts.set(key,{name,titles:[],member,heard,reach:member?.reach??style.reach?.[i]})
    }
    const list=acts.get(key).titles
    if(!list.includes(title))list.push(title)
  }
  return [...acts.values()]
}

// A view is an affine projection of the plane at z=0. Interpolating the
// projected size keeps the target on its segment even across a big change of scale.
export function approach(a,b,t){
  if(t<=0)return a
  if(t>=1)return b
  const k=a.k*(b.k/a.k)**t
  const q=Math.abs(b.k-a.k)<1e-6?t:(k-a.k)/(b.k-a.k)
  return {x:a.x+(b.x-a.x)*q,y:a.y+(b.y-a.y)*q,k}
}

export function unmapped(items){
  const rim=items.filter(s=>!s.pos)
  return rim.map((s,i)=>{
    const angle=(i+.5)*2*Math.PI/rim.length
    return Object.assign(s,{u:1.074*Math.cos(angle),v:1.074*Math.sin(angle),distance:null,light:s.count?1:.45})
  })
}
