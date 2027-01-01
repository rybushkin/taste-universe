export const flightKey=code=>/^(Key[WASDQE]|Arrow(Up|Down|Left|Right)|Shift(Left|Right))$/.test(code)

// 480 world units per zoom level. A 120px tick moves 1/10 of a level.
// Bound OS-accelerated wheel events before they reach the flight controls.
export function wheelTravel(delta,mode=0){
  const pixels=delta*(mode===1?18:mode===2?480:1)
  return Math.max(-96,Math.min(96,pixels*.4))
}

// Sample physical keys per animation frame, independent of OS repeat rate.
// Preserve quick taps that land between two frames.
export function makeInput(){
  const held=new Set(),taps=new Set()
  let factor=1,thrust=false,hold=0
  function read(dt,cruise=false){
    const down=k=>held.has(k)||taps.has(k)
    const axis=(a,b)=>Number(down(a))-Number(down(b))
    const x=axis('KeyD','KeyA'),y=axis('KeyE','KeyQ')
    const z=Number(down('KeyS'))-Number(down('KeyW')||thrust)
    const lookX=axis('ArrowRight','ArrowLeft'),lookY=axis('ArrowDown','ArrowUp')
    const moving=!!(x||y||z||lookX||lookY)
    hold=thrust?hold+dt:0
    const boost=(moving||cruise)&&(down('ShiftLeft')||down('ShiftRight')||hold>1.1||cruise&&down('Boost'))
    const goal=boost?4:1
    factor=goal+(factor-goal)*Math.exp(-dt*(boost?8:6))
    if(Math.abs(factor-goal)<.005)factor=goal
    taps.clear()
    return {x,y,z,lookX,lookY,moving,factor,boost,thrust}
  }
  return {read,held,
    press(k){held.add(k);taps.add(k)},
    release(k){held.delete(k)},
    thrust(on){thrust=on;hold=0},
    clear(keepShift=false){
      for(const k of held)if(!keepShift||!k.startsWith('Shift'))held.delete(k)
      taps.clear();thrust=false;hold=0
      if(!held.size)factor=1
    }}
}

export function makeHints(input){
  const row=document.getElementById('steering'),meter=document.getElementById('pilotMeter')
  const [mode,bar,speed]=meter.children
  const game=document.getElementById('game')
  let previous='',previousKeys='',previousSpeed=''
  function draw(state){
    const map=game.dataset.scale
    const target=document.getElementById('atlas').dataset.destination
    const view=target||map||'orbit'
    const keys=[...input.held].join(',')
    if(view!==previous||keys!==previousKeys){
      if(view!==previous){
        const free=view==='orbit'
        const field=view==='world'||view==='catalogue'
        const commands=view==='act'?[['S','Pull back'],['Shift','Boost'],['Space','Scan'],['Backspace','Back']]:
          [[free?'W A S D':'W S',free?'Fly':'Zoom'],...(free?[]:[['A D',field?'Pan':'Turn']]),
          ['Q E',free?'Height':field?'Pan vertically':'Tilt'],['Shift','Boost'],[free?'← ↑ ↓ →':'',free?'Look':'Aim with mouse'],['Esc','Brake']]
        row.innerHTML=commands.map(([caps,label])=>'<span>'+caps.split(' ').filter(Boolean).map(k=>
          '<kbd data-key="'+k+'">'+k+'</kbd>').join('')+'<b>'+label+'</b></span>').join('')
        previous=view
      }
      const arrows={'←':'ArrowLeft','↑':'ArrowUp','↓':'ArrowDown','→':'ArrowRight'}
      for(const el of row.querySelectorAll('kbd')){
        const k=el.dataset.key
        const on=k==='Shift'?input.held.has('ShiftLeft')||input.held.has('ShiftRight'):input.held.has(arrows[k]||'Key'+k)
        el.classList.toggle('pressed',on)
      }
      previousKeys=keys
    }
    const show=state.moving
    if(show===meter.hidden)meter.hidden=!show
    if(!show)return
    const text=state.boost?'Boost':state.thrust?'Hold to boost':innerWidth<=870?'Hold Shift to boost':map?'Navigate':'Free flight'
    const value=state.factor.toFixed(1)+'×'
    if(previousSpeed===text+value)return
    previousSpeed=text+value
    mode.textContent=text
    speed.textContent=value
    bar.style.setProperty('--power',state.factor/4)
    meter.classList.toggle('fast',state.boost)
  }
  return draw
}
