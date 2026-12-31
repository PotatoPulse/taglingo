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
    build:'Build the Tagalog sentence'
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
  const tokens = item.pair[0].replace(/[!?.]/g,'').split(' ')
  const tiles = shuffle(tokens)
  if (tiles.join(' ')===tokens.join(' ')) tiles.push(tiles.shift())
  const order = []
  task.innerHTML = `<h1>${words(item.meaning)}</h1><div class="tiles composed" aria-label="Your sentence"></div>
    <div class="tiles bank"></div><button class="primary" disabled>Check</button>`
  const check = task.querySelector('.primary')
  function draw() {
    for(const [selector,indices] of [['.composed',order],['.bank',tiles.map((_,i)=>i).filter(i=>!order.includes(i))]]) {
      const area = task.querySelector(selector)
      area.replaceChildren()
      for(const i of indices) {
        const button = document.createElement('button')
        button.lang='tl'
        button.textContent=tiles[i]
        button.onclick=()=>{
          if(order.includes(i))order.splice(order.indexOf(i),1)
          else order.push(i)
          draw()
          task.querySelector('.bank button,.primary:enabled')?.focus()
        }
        area.append(button)
      }
    }
    check.disabled=order.length!==tiles.length
  }
  draw()
  check.onclick=()=>{
    check.remove()
    const answer=order.map(i=>tiles[i]).join(' ')
    const correct=[item.pair[0],...item.alternatives].some(text=>normalize(text)===normalize(answer))
    grade(correct,item.pair[0],item.pair[0])
  }
}
