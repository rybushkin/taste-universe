// View history is independent of credited flights. Only settled destinations
// count. Keep the latest year and camera state for each stop.
export function makeNavigation(){
  const stack=[]
  let returning=null
  function visit(place){
    if(returning?.key===place.key)stack.pop()
    returning=null
    if(stack.at(-1)?.key===place.key)stack[stack.length-1]=place
    else stack.push(place)
  }
  function begin(){
    if(returning)return null
    returning=stack.at(-2)||null
    return returning
  }
  return {visit,begin,get returning(){return returning},get previous(){return stack.at(-2)||null}}
}
