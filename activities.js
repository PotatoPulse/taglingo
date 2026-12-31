// Only draw from introduced senses. The same spelling or visible translation
// cannot appear twice, even if it has several meanings in the course.
function matchingSet(focus, pool) {
  const entries = []
  const spellings = new Set()
  const labels = new Set()
  for (const entry of [...focus, ...shuffle([...pool.values()])]) {
    const spelling = normalize(entry.word)
    const label = normalize(choiceLabel(entry.meaning))
    if (spellings.has(spelling) || labels.has(label)) continue
    spellings.add(spelling)
    labels.add(label)
    entries.push(entry)
    if (entries.length === 5) return shuffle(entries)
  }
  return null
}

function showActivity(stage, progress, finish) {
  const {activity, item} = stage
  const instructions = {
    recall:'Choose the Tagalog word',
    match:'Match the Tagalog words with their meanings',
    english:'Choose the English translation',
    build:'Build the Tagalog sentence. Some words are extra.'
  }
  main.innerHTML = `<section class="panel">${progress}<p>${instructions[activity]}</p>
    <div id="task"></div><div id="feedback" aria-live="polite"></div></section>`
  const task = main.querySelector('#task')
  function grade(correct, solution, target) {
    if (!stage.retrying && state.tracking) {
      if (!correct)recordAttempt(target,'',null,false,item||stage.entry)
      else if(activity==='build')recordAttempt(target,normalize(target),{text:target},false,item)
    }
    task.inert = true
    const feedback = main.querySelector('#feedback')
    feedback.innerHTML = `<div class="${correct?'good':'bad'}">${correct?'Tama! Correct.':solution}</div>
      <button class="primary">${correct?'Continue':'Try again'}</button>`
    if(correct)main.querySelector('progress').value++
    const button = feedback.querySelector('button')
    button.onclick = () => finish(correct)
    button.focus()
  }
  if (activity === 'english') {
    task.innerHTML = `<h1 lang="tl">${words(item.pair[0])}</h1>` +
      stage.options.map(option => `<button class="answer">${option.meaning}</button>`).join('')
    task.querySelectorAll('.answer').forEach((button,i) => {
      button.onclick = () => grade(stage.options[i]===item,item.meaning,item.pair[0])
    })
    return
  }
  if (activity === 'recall') {
    task.innerHTML = `<h1>${choiceLabel(stage.entry.meaning)}</h1>` +
      stage.entries.map(entry => `<button class="answer" lang="tl">${entry.word}</button>`).join('')
    task.querySelectorAll('button').forEach((button,i) => {
      button.onclick = () => grade(stage.entries[i]===stage.entry,stage.entry.word,stage.entry.word)
    })
    return
  }
  if (activity === 'match') {
    const entries = stage.entries
    const labels = shuffle(entries)
    task.innerHTML = `<div class="pairs">${[entries,labels].map((list,i) =>
      `<div>${list.map(entry => `<button class="answer">${i?choiceLabel(entry.meaning):entry.word}</button>`).join('')}</div>`
    ).join('')}</div>`
    const selected = []
    let remaining = entries.length
    task.querySelectorAll('.pairs > div').forEach((column,side) => {
      column.querySelectorAll('button').forEach((button,i) => {
        button.onclick = () => {
          selected[side]?.button.classList.remove('chosen')
          selected[side] = {button,entry:(side?labels:entries)[i]}
          button.classList.add('chosen')
          if (!selected[0] || !selected[1]) return
          const entry = selected[0].entry
          if(entry!==selected[1].entry) return grade(false,explain(entry),entry.word)
          selected.forEach(({button}) => {
            button.disabled = true
            button.classList.add('correct')
          })
          selected.length = 0
          if (--remaining===0) grade(true)
        }
      })
    })
    return
  }
  const tokens = item.pair[0].replace(/[!?,.]/g,'').split(' ')
  const tiles = shuffle([...tokens,...(stage.optional||[]),...(stage.extras||[])])
  if (tiles.join(' ')===tokens.join(' ')) tiles.push(tiles.shift())
  const order = []
  task.innerHTML = `<h1>${words(item.meaning)}</h1><div class="tiles composed" aria-label="Your sentence"></div>
    <div class="tiles bank"></div><button class="primary" disabled>Check</button>`
  const check = task.querySelector('.primary')
  const composed=task.querySelector('.composed')
  const bank=task.querySelector('.bank')
  function place(id,area,index){
    const from=order.indexOf(id)
    if(from>=0)order.splice(from,1)
    if(area===composed)order.splice(index,0,id)
    draw()
    const focus=area===composed ? composed.children[index] : bank.querySelector('[data-id="'+id+'"]')
    focus?.focus({preventScroll:true})
  }
  function draw() {
    for(const [area,indices] of [[composed,order],[bank,tiles.map((_,i)=>i).filter(i=>!order.includes(i))]]) {
      area.replaceChildren()
      for(const i of indices) {
        const button = document.createElement('button')
        button.lang='tl'
        button.dataset.id=i
        button.textContent=tiles[i]
        button.onclick=()=>{
          if(button.isConnected)place(i,area===bank?composed:bank,order.length)
        }
        if(area===composed)button.onkeydown=event=>{
          if(!['ArrowLeft','ArrowRight'].includes(event.key))return
          event.preventDefault()
          const index=order.indexOf(i)+(event.key==='ArrowLeft'?-1:1)
          if(index>=0&&index<order.length)place(i,composed,index)
        }
        enableTileDrag(button,composed,bank,(target,index)=>place(i,target,index))
        area.append(button)
      }
    }
    check.disabled=order.length===0
  }
  draw()
  check.onclick=()=>{
    check.remove()
    const answer=order.map(i=>tiles[i]).join(' ')
    const correct=[item.pair[0],...item.alternatives].some(text=>normalize(text)===normalize(answer))
    grade(correct,item.pair[0],item.pair[0])
  }
}

// Keep the source in the layout so wrapping stays stable while dragging.
function enableTileDrag(button,composed,bank,drop){
  button.onpointerdown=start=>{
    if(!start.isPrimary||start.button!==0)return
    const id=start.pointerId
    button.setPointerCapture(id)
    let dragging=false,marker
    function clear(){
      marker?.classList.remove('insert-left','insert-right')
      bank.classList.remove('drop-target')
      composed.classList.remove('drop-target')
    }
    function destination(x,y){
      clear()
      for(const area of [composed,bank]){
        const box=area.getBoundingClientRect()
        if(x<box.left||x>box.right||y<box.top||y>box.bottom)continue
        area.classList.add('drop-target')
        if(area===bank)return {area}
        // Pick the closest tile edge on the nearest line, excluding the moving tile.
        let index=0,best=Infinity,side
        const others=Array.from(area.children).filter(tile=>tile!==button)
        others.forEach((tile,i)=>{
          const rect=tile.getBoundingClientRect()
          const right=x>rect.left+rect.width/2
          const distance=Math.abs(y-rect.top-rect.height/2)*10000+Math.abs(x-(right?rect.right:rect.left))
          if(distance>=best)return
          best=distance
          marker=tile
          side=right?'insert-right':'insert-left'
          index=i+Number(right)
        })
        if(others.length)marker.classList.add(side)
        return {area,index}
      }
    }
    button.onpointermove=event=>{
      if(event.pointerId!==id)return
      const dx=event.clientX-start.clientX,dy=event.clientY-start.clientY
      if(!dragging&&Math.hypot(dx,dy)<6)return
      dragging=true
      button.classList.add('dragging')
      button.style.transform='translate('+dx+'px,'+dy+'px)'
      destination(event.clientX,event.clientY)
    }
    button.onpointerup=button.onlostpointercapture=button.onpointercancel=event=>{
      if(event.pointerId!==id)return
      button.onpointermove=button.onpointerup=button.onlostpointercapture=button.onpointercancel=null
      if(!dragging)return
      const target=event.type==='pointerup'&&destination(event.clientX,event.clientY)
      clear()
      button.classList.remove('dragging')
      button.style.transform=''
      // A drop outside the two areas must not turn into a tap.
      button.addEventListener('click',suppress,{once:true,capture:true})
      function suppress(e){e.stopImmediatePropagation()}
      setTimeout(()=>button.removeEventListener('click',suppress,true),0)
      if(target)drop(target.area,target.index)
    }
  }
}
