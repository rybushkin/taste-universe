export const captionHeight=54

// The preview is a screen-space image. It never participates in ray picking.
export function makePortrait(figure){
  const image=figure.querySelector('img'),caption=figure.querySelector('figcaption span')
  const album=figure.querySelector('figcaption small')
  figure.style.setProperty('--caption-height',captionHeight+'px')
  let current=null,ready=false,since=0
  image.onload=()=>{ready=true}
  image.onerror=()=>{
    image.hidden=true
    figure.style.removeProperty('--cover')
    ready=!!current?.topAlbum
  }
  return function preview(artist,point,frame){
    const next=artist?.topAlbum&&point?artist:null
    if(next!==current){
      figure.hidden=true
      current=next
      since=performance.now()
      if(!next)return
      ready=false
      image.alt=caption.textContent=next.name
      album.textContent=next.topAlbum?.title||''
      image.hidden=!next.art
      if(next.art){
        image.src=next.art
        figure.style.setProperty('--cover','url("'+image.src+'")')
        ready=image.complete&&image.naturalWidth>0
      }else{
        image.removeAttribute('src')
        figure.style.removeProperty('--cover')
        ready=true
      }
    }
    if(!current||!ready||performance.now()-since<95)return
    const {x,y,r}=point
    const size=frame?.w??Math.round(Math.min(276,innerWidth*.33,innerHeight*.32,180+r*.37))
    const offset=r+22
    const placeRight=innerWidth-x>=offset+size+16||x<innerWidth*.5
    const left=frame?frame.x-size/2:placeRight?x+offset:x-offset-size
    const height=captionHeight+(image.hidden?0:size)
    const top=frame?frame.y-frame.h/2:Math.max(16,Math.min(innerHeight-height-16,y-height/2))
    figure.style.width=size+'px'
    figure.style.transform='translate3d('+Math.round(Math.max(12,Math.min(innerWidth-size-12,left)))+'px,'+Math.round(top)+'px,0)'
    figure.hidden=false
  }
}
