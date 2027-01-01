// Only recorded works can create an artist route. Reversing the flight
// changes neither the artist's role nor the order of the original credits.
export const category=role=>['producer','coproducer'].includes(role)?'Production':['remix','edit','mix'].includes(role)?'Remixes & edits':'Recordings'
export function describe(a,b,c){
  const first=c.actor===b.id?b:a,second=first===a?b:a
  if(c.role==='session'){
    const label=c.count===1?'Played back to back':c.count.toLocaleString('en-US')+' times back to back'
    return {kind:'session',label,caption:c.title+' → '+c.next,
      reason:label+' · '+c.date+'\n'+first.name+' — '+c.title+' → '+second.name+' — '+c.next}
  }
  const x=first.name,y=second.name,title='“'+c.title+'”'
  const details={
    remix:['Remix by '+x,c.note?.startsWith(y+' · ')?x+' · Remixes on '+title:x+' remixed '+title+' by '+y+'.'],
    mix:['Mix by '+x,x+' mixed '+title+' by '+y+'.'],
    edit:['Edit by '+x,x+' edited '+title+' by '+y+'.'],
    coproducer:['Co-producers',x+' and '+y+' both produced '+title+'.'],
    producer:['Production by '+x,x+' produced '+title+(c.note?.startsWith(y+' · ')?'.':' by '+y+'.')],
    feature:['Featuring '+x,title+' by '+y+' features '+x+'.'],
    recording:['Shared recording',x+' and '+y+' are both credited on '+title+'.'],
    writer:['Writing credits',x+' and '+y+' share writing credits on '+title+'.'],
    performer:['Performance by '+x,x+' performed on '+title+' by '+y+'.'],
    vocals:['Vocals by '+x,x+' contributed vocals to '+title+' by '+y+'.']
  }
  const [label,reason]=details[c.role]
  return {kind:'credit',label,caption:c.edition||c.title,reason:reason+(c.note?'\n'+c.note:''),source:c.source}
}
export function explain(a,b,year,link){
  const edge=link||a.links.find(l=>l.to===b.id)
  if(!edge?.works?.length)return null
  return describe(a,b,edge.works[0])
}
