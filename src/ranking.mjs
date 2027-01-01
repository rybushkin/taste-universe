import palette from './orbit-colors.json' with {type:'json'}

export function clock(ms){
  const seconds=Math.floor(ms/1000),minutes=Math.floor(seconds/60)
  const pad=n=>String(n%60).padStart(2,'0')
  return minutes<60?minutes+'m '+pad(seconds)+'s':Math.floor(minutes/60)+'h '+pad(minutes)+'m'
}

function entry(artist){
  const item=document.createElement('li')
  item.style.setProperty('--tone',palette[artist.family]||palette.Unknown)
  item.innerHTML='<span></span><strong></strong><i aria-hidden="true"></i><small></small><b></b>'
  const [number,name,change,time,bar]=item.children
  name.textContent=artist.name
  item.title=artist.name
  return {item,number,change,time,bar}
}

export function leaderboard(board,artists){
  const list=board.querySelector('ol')
  const rows=new Map()
  let previous
  return (snapshot,animate)=>{
    if(!snapshot){board.hidden=true;return}
    if(animate&&snapshot===previous)return
    const count=(snapshot.length-1)/2
    for(const [id,row] of rows){
      if(!animate){
        row.move?.cancel()
        row.mark?.cancel()
      }
      if(!snapshot.some((value,i)=>i%2===1&&value===id)){
        row.item.remove()
        rows.delete(id)
      }
    }
    for(let i=0;i<count;i++){
      const id=snapshot[1+2*i],ms=snapshot[2+2*i]
      if(!rows.has(id))rows.set(id,entry(artists[id]))
      const row=rows.get(id),{item,number,time,bar,change}=row
      if(list.children[i]!==item)list.insertBefore(item,list.children[i]||null)
      if(row.rank!==i){
        number.textContent='0'+(i+1)
        if(animate){
          const fresh=row.rank===undefined
          const delta=(fresh?count:row.rank)-i
          row.move?.cancel()
          row.move=item.animate([
            {transform:'translateY('+(fresh?35:100*delta)+'%)',opacity:fresh?0:.65},
            {transform:'none',opacity:1}
          ],{duration:320,easing:'cubic-bezier(.2,.72,.24,1)'})
          row.mark?.cancel()
          if(!fresh||previous?.length===11){
            change.textContent=fresh?'NEW':(delta>0?'↑':'↓')+Math.abs(delta)
            row.mark=change.animate([{opacity:1},{opacity:1,offset:.7},{opacity:0}],1100)
          }
        }
        row.rank=i
      }
      if(row.ms!==ms){
        time.textContent=clock(ms)
        row.ms=ms
      }
      bar.style.transform='scaleX('+ms/snapshot[2]+')'
    }
    previous=snapshot
  }
}
