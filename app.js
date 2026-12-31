const icons={
Settings:'M3 6H8M12 6H21M3 12H14M18 12H21M3 18H6M10 18H21M8 6a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M14 12a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M6 18a2 2 0 1 0 4 0a2 2 0 1 0 -4 0',
Learn:'M3 10L12 3L21 10V21H15V14H9V21H3Z',
Practice:'M6 4V20M3 8V16M18 4V20M21 8V16M6 12H18',
Words:'M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20',
arrow:'M4 12H20M13 5L20 12L13 19',
fire:'M11 2Q21 10 20 15A8 8 0 0 1 4 15Q4 11 8 7L9 12Q13 8 11 2Z',
bolt:'M14 2L4 14H11L10 22L20 9H13Z',
close:'M5 5L19 19M5 19L19 5'}
function icon(key,color='none'){
 return `<svg width="22" height="22" viewBox="0 0 24 24" fill="${color}" stroke="${color==='none'?'currentColor':color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[key]}"/></svg>`
}
const main=document.querySelector('main'),nav=document.querySelector('nav')
let state = loadProgress()
let saved = true
try {
 state = loadProgress(JSON.parse(localStorage.taglingo || '{}'))
} catch {
 saved = false
}
function day(offset=0){
 const d=new Date()
 d.setDate(d.getDate()-offset)
 return d.toDateString()
}
function highlightEdit(word, edit){
 if(!edit)return word
 const {at,size}=edit
 const mark=size
  ? `<mark class="spelling">${word.slice(at,at+size)}</mark>`
  : '<span class="extra-letter" aria-label="Extra letter removed"></span>'
 return word.slice(0,at)+mark+word.slice(at+size)
}
function correctedAnswer(match,item,gap){
 if(gap){
  const corrected=highlightEdit(match.text,match.edits.get(0))
  return words(item.pair[0],item.word,corrected)
 }
 if(glosses[match.text])return words(match.text,'','',match.edits)
 // Alternative answers don't necessarily have word hints.
 let i=0
 return match.text.replace(/\p{L}+/gu,word=>highlightEdit(word,match.edits.get(i++)))
}
function words(sentence,focus='',blank='',edits){
 const meanings=glosses[sentence]
 let i=0, matched=false
 return sentence.replace(/\p{L}+(?:’\p{L}+)*/gu,(word,offset)=>{
  const meaning=meanings[i++]
  const selected=focus && word===focus && !matched
  if(selected)matched=true
  if(selected && blank)return blank
  const button=`<button type="button" class="word" data-gloss="${meaning}" aria-expanded="false">${highlightEdit(word,edits?.get(i-1))}</button>`
  return selected?`<mark>${button}</mark>`:button
 })
}
const tip=document.createElement('div')
tip.id='translation'
tip.setAttribute('role','status')
tip.hidden=true
document.body.append(tip)
let anchor
function closeTip(){
 if(!anchor)return
 anchor.setAttribute('aria-expanded','false')
 anchor.removeAttribute('aria-describedby')
 anchor=null
 tip.hidden=true
}
document.addEventListener('click',event=>{
 const button=event.target.closest('.word')
 const same=button===anchor
 closeTip()
 if(!button||same)return
 anchor=button
 button.setAttribute('aria-expanded','true')
 button.setAttribute('aria-describedby',tip.id)
 tip.textContent=button.dataset.gloss
 tip.hidden=false
 const box=button.getBoundingClientRect()
 const center=box.left+box.width/2
 const left=Math.max(10,Math.min(center-tip.offsetWidth/2,document.documentElement.clientWidth-tip.offsetWidth-10))
 const above=box.bottom+tip.offsetHeight+12>window.innerHeight
 tip.classList.toggle('above',above)
 tip.style.left=left+'px'
 tip.style.top=(above?box.top-tip.offsetHeight-10:box.bottom+10)+'px'
 tip.style.setProperty('--pointer',Math.max(14,Math.min(center-left,tip.offsetWidth-14))+'px')
})
document.addEventListener('keydown',event=>{
 if(['Escape','Tab','Enter'].includes(event.key))closeTip()
})
window.addEventListener('resize',closeTip)
window.addEventListener('scroll',closeTip,true)
window.addEventListener('hashchange',closeTip)

function saveProgress(){
 try{localStorage.taglingo=JSON.stringify(state);saved=true}catch{saved=false}
}
function renderSettings(){
 main.innerHTML=`<section class="panel settings">
  <h1>Settings</h1>
  <div class="setting-line">
   <h3 id="tracking-title">Weak-word tracking</h3>
   <button id="tracking" role="switch" aria-labelledby="tracking-title" aria-describedby="tracking-info" aria-checked="${state.tracking}">${state.tracking?'On':'Off'}</button>
  </div>
  <p id="tracking-info">Turning this off deletes word scores, review dates and recent sentence history and stops tracking recall. Reviews still include 12 randomly selected questions.</p>
  <hr>
  <h3>Clear all data</h3>
  <p>Erase all Taglingo progress and settings in this browser.</p>
  <button class="danger" id="reset">Clear all data</button>
  <p role="status"></p>
  <dialog aria-labelledby="reset-title" aria-describedby="reset-warning">
   <h2 id="reset-title">Erase all progress?</h2>
   <p id="reset-warning">You’ll lose every completed lesson, review, learned word, word score, streak, XP and setting in this browser. This cannot be undone.</p>
   <form method="dialog">
    <button value="cancel" autofocus>Cancel</button>
    <button class="danger" value="erase">Erase all progress</button>
   </form>
  </dialog>
 </section>`
 const toggle=main.querySelector('#tracking')
 const status=main.querySelector('[role=status]')
 toggle.onclick=()=>{
  state.tracking=!state.tracking
  if(!state.tracking){state.weakness={};state.schedule={};state.concepts={};state.recent=[]}
  saveProgress()
  toggle.setAttribute('aria-checked',String(state.tracking))
  toggle.textContent=state.tracking?'On':'Off'
  status.textContent=!saved?'Could not save this change in your browser.':state.tracking?'Tracking enabled.':'Scores, review dates and recent sentence history cleared. Tracking is off.'
 }
 const dialog=main.querySelector('dialog')
 main.querySelector('#reset').onclick=()=>{
  dialog.returnValue=''
  dialog.showModal()
 }
 dialog.onclose=()=>{
  if(dialog.returnValue!=='erase')return
  try{
   localStorage.removeItem('taglingo')
   saved=true
  }catch{
   saved=false
  }
  state=loadProgress()
  render()
  main.querySelector('[role=status]').textContent=saved?'All Taglingo data cleared.':'Session reset. Could not clear browser storage.'
 }
}
function renderCourse(path,completed){
 const next=path.find(step=>!completed.has(step.id))
 const requested=location.hash.split('/')[1]
 const unit=units.find(u=>u.id===(requested||next?.unitId))||units.at(-1)
 const steps=path.filter(step=>step.unitId===unit.id)
 const count=steps.filter(step=>completed.has(step.id)).length
 const number=String(unit.number).padStart(2,'0')
 main.innerHTML=`<section class="hero" data-unit="${number}">${document.querySelector('#land').innerHTML}
  <div class="copy"><small>Unit ${number} · ${unit.level}</small><h1>${unit.title}</h1>
   <p>${unit.description}</p><progress value="${count}" max="${steps.length}"></progress>
   <div class="meta">${count} of ${steps.length} steps<span>${Math.round(count/steps.length*100)}%</span></div>
  </div></section>
  <details class="roadmap"><summary>Course roadmap · ${units.length} available</summary>
  ${roadmap.map(plan=>`<div><strong>${plan.number}. ${plan.title}</strong>
   ${manifests.has(plan.id)?`<a href="#Learn/${plan.id}">Open</a>`:'<small>Planned</small>'}
   <p>${plan.goal}</p><p>${plan.focus}</p></div>`).join('')}</details>
  <div class="heading"><h2>Your lessons</h2><button onclick="location.hash='Words'">${icon('Words')} Phrasebook</button></div>`+
 steps.map(step=>{
  const current=step===next
  const part=completedParts(state,step.id)
  const label=step.assessment?'Assessment':step.end?'Review':`Lesson ${String(step.number).padStart(2,'0')}`
  const result=state.mastery[unit.id]
  const description=step.assessment
   ? (step.locked?'Pass the previous unit check':step.challenge?
      `${challengeMinimum(unit)}/${step.size*2} to ${units[unit.number]?'skip to the next unit':'complete this unit'}`:result?`Last score · ${result.score}/${result.total} on the first try`:`${step.size} questions · One per lesson`)
   :step.end?`${reviewSize} questions · ${unit.number===1?'Lessons 1–'+step.number:'Mixed units'}`
   :step.locked?step.unlock:part===3?'All 3 parts complete':`Part ${part+1} of 3 · ${partNames[part]}`
  const action=step.assessment?`startMastery(${unit.number-1})`:step.end?`startReview(${step.end})`:`start(${step.index})`
  const button=step.locked?'Locked':step.challenge?(units[unit.number]?'Try to skip':'Try'):completed.has(step.id)?'✓ Review':part?'Continue':current?'Start':'Try'
  return `<section class="row ${current?'current':''}"><div class="tile" style="background:${step.color}">${step.emoji}</div>
   <div><small>${label}</small><h3>${step.name}</h3><p>${description}</p></div>
   <button class="${current||step.challenge?'primary':''}" ${step.locked?'disabled':''} onclick="${action}">${button} ${step.locked?'':icon('arrow')}</button></section>`
 }).join('')
}
function render(){
 let streak=0,i=state.days.includes(day())?0:1
 while(state.days.includes(day(i++)))streak++
 document.querySelector('#stats').innerHTML=icon('fire','#ff8137')+streak+icon('bolt','#f4b51d')+state.xp+' XP'
 document.querySelector('#stats').title=streak+' day streak'
 const page=location.hash.slice(1).split('/')[0]||'Learn'
 nav.innerHTML=['Learn','Practice','Words','Settings'].map(k=>`<button class="${page===k?'active':''}" onclick="location.hash='${k}'">${icon(k)}${k}</button>`).join('')
 const path=coursePath(state.done,state.reviews,state.mastery)
 const completed=new Set([...state.done,...state.reviews,...Object.keys(state.mastery).map(id=>'mastery-'+id)])
 const count=path.filter(step=>completed.has(step.id)).length

 if(page==='Settings'){
  renderSettings()
 }else if(page==='Words'){
 main.innerHTML='<h1>Phrasebook</h1><p>Tap any underlined word for its meaning.</p>'+units.map(unit=>
  `<details class="roadmap phrase-unit"><summary>Unit ${unit.number} · ${unit.title}</summary>`+unit.lessons.map(l=>`<h2 class="heading">${l.name}</h2>`+l.phrases.map(({tagalog:a,english:b})=>`<div class="row"><strong lang="tl">${words(a)}</strong><p>${words(b)}</p></div>`).join('')).join('')
  +'</details>').join('')
 }else if(page==='Practice'){
 main.innerHTML=`<section class="panel"><small>Practice</small><h1>Mixed review</h1><p>${count?'Practice words and phrases from your completed lessons.':'Start with the words from the first lesson.'} Retry missed phrases before moving on.</p><button class="primary" onclick="start(${count?-1:0})">Start practice ${icon('arrow')}</button></section>`
 const due=dueWords(state.schedule).flatMap(key=>{
  const [word,sense]=key.split('|')
  if(!courseWords.has(word))return []
  if(!sense)return [word]
  return Object.hasOwn(lexicon[word].senses,sense)?[word+' ('+sense+')']:[]
 })
 if(due.length)main.insertAdjacentHTML('beforeend',`<section class="panel weak"><h2>Due for review</h2><p lang="tl">${due.join(' · ')}</p></section>`)
 const topics=dueWords(state.concepts).filter(key=>grammar[key])
 if(topics.length)main.insertAdjacentHTML('beforeend',`<section class="panel weak"><h2>Patterns to practise</h2><ul>${topics.map(key=>`<li>${grammar[key].title}</li>`).join('')}</ul></section>`)
 const weak=Object.keys(state.weakness).filter(word=>courseWords.has(word)).sort((a,b)=>state.weakness[b]-state.weakness[a])
 if(weak.length)main.insertAdjacentHTML('beforeend',`<section class="panel weak"><h2>Words to revisit</h2><p lang="tl">${weak.join(' · ')}</p></section>`)
 }else{
 renderCourse(path,completed)
 }
 if(!saved)main.insertAdjacentHTML('afterbegin','<p>Browser storage unavailable. Progress lasts until you reload.</p>')
 window.scrollTo(0,0)
}
function recordAttempt(target,answer,match,revealed=false,item=null){
 if(!state.tracking)return
 updateWeakness(state.weakness,target,answer,match,revealed)
 const keys={}
 if(item?.tokens) item.tokens.forEach((word,i)=>{keys[word]??=recallKey(item,i)})
 if(item?.key&&Object.keys(lexicon[normalize(target)].senses).length>1)keys[normalize(target)]=item.key
 scheduleRecall(state.schedule,target,answer,match,revealed,studyDay(),keys)
 saveProgress()
}
function introduce(fresh,begin,title){
 const total=fresh.length
 function next(){
  if(!fresh.length)return begin()
  const done=total-fresh.length
  const entry=fresh.shift()
  const {question,answer,choices}=quizOptions(entry)
  main.innerHTML=`<section class="panel">
   <div class="heading"><small>${title||('New word · '+(done+1)+' of '+total)}</small><button aria-label="Exit" onclick="render()">${icon('close')}</button></div>
   <p>${question}</p><h1 lang="tl">${entry.word}</h1>
   <div id="choices">${choices.map(text=>`<button class="answer">${choiceLabel(text)}</button>`).join('')}</div>
   <div id="feedback" aria-live="polite"></div>
  </section>`
  const options=main.querySelectorAll('.answer')
  options.forEach((button,i)=>button.onclick=()=>{
   const match=choices[i]===answer
   if(!match){
    fresh.unshift(entry)
    if(state.tracking&&!entry.missed){
     recordAttempt(entry.word,'',null,false,entry)
     entry.missed=true
    }
   }
   options.forEach((option,j)=>{
    option.disabled=true
    if(choices[j]===answer)option.classList.add('correct')
    else if(i===j)option.classList.add('incorrect')
   })
   const feedback=main.querySelector('#feedback')
   feedback.innerHTML=`<p class="intro">${explain(entry)}</p><button class="primary">${match?'Continue':'Try again'} ${icon('arrow')}</button>`
   const advance=feedback.querySelector('button')
   advance.onclick=next
   advance.focus()
  })
  options[0].focus({preventScroll:true})
 }
 next()
}
function startMastery(unitIndex){
 const unit=units[unitIndex]
 const step=coursePath(state.done,state.reviews,state.mastery).find(s=>s.assessment&&s.unitId===unit.id)
 if(!step||step.locked)return
 if(step.challenge){
  const next=units[unitIndex+1]
  main.innerHTML=`<section class="panel">
   <div class="heading"><small>Unit ${unit.number} · Unit check</small><button aria-label="Exit" onclick="render()">${icon('close')}</button></div>
   <h1>${next?'Skip to Unit '+next.number+'?':'Complete this unit early?'}</h1>
   <p>Translate two prompts per lesson into Tagalog without hints.</p>
   <p>Get at least <strong>${challengeMinimum(unit)} of ${step.size*2}</strong> right on your first try, including at least one from every lesson.</p>
   <p>Passing gives you credit for the remaining lessons and reviews. Your progress is safe if you don’t pass.</p>
   <button class="primary">Start unit check</button></section>`
  main.querySelector('.primary').onclick=()=>runSession(challengeRounds(unit),step.name,null,null,'Unit check · No hints',unit)
  return
 }
 const total=unit.lessons.length
 runSession(masteryRounds(unit),step.name,missed=>{
  const score=total-missed.size
  state.mastery[unit.id]={score,total}
  const next=units[unitIndex+1]
  const link=next?`<a class="next-unit" href="#Learn/${next.id}">Continue to Unit ${next.number} · ${next.title} →</a>`:''
  const topics=[...missed].map(key=>`<li>${grammar[key].title}</li>`).join('')
  return `<p>${score} of ${total} correct on the first try.</p>${topics?`<h3>Practise next</h3><ul>${topics}</ul>`:''}${link}`
 })
}
function startReview(end){
 const step=coursePath(state.done,state.reviews,state.mastery).find(step=>step.end===end)
 if(!step||step.locked)return
 const stages=reviewRounds(lessons.slice(0,end),state.weakness,new Set(state.learned),state.schedule,state.concepts,state.recent)
 runSession(stages,step.name,()=>{
  if(!state.reviews.includes(step.id))state.reviews.push(step.id)
 })
}
function start(index,part){
 const lesson=lessons[index]
 if(lesson){
  const step=coursePath(state.done,state.reviews,state.mastery).find(s=>s.id===lesson.id)
  if(step.locked)return
  const count=completedParts(state,lesson.id)
  if(part===undefined && count===3){
   main.innerHTML=`<section class="panel"><div class="heading"><small>Review lesson</small><button aria-label="Exit" onclick="render()">${icon('close')}</button></div>
    <h1>${lesson.name}</h1>${partNames.map((name,i)=>`<button class="answer" onclick="start(${index},${i})">${i+1} · ${name}</button>`).join('')}</section>`
   return
  }
  part??=count
  if(!Number.isInteger(part)||part<0||part>2||part>count)return
  const known=new Set(state.learned)
  const stages=planPart(index,part,known,state)
  const title=`Part ${part+1} of 3 · ${partNames[part]}`
  runSession(stages,part===2?lesson.name:`${lesson.name} · Part ${part+1} of 3`,()=>{
   finishPart(state,lesson,part)
   state.learned=[...new Set([...known,...vocabulary(lessonItems(lesson)).keys()])]
   if(part<2)return `<button class="primary" onclick="start(${index},${part+1})">Next · ${partNames[part+1]} ${icon('arrow')}</button>`
  },lesson.pattern,title)
  return
 }
 const selected=lessons.filter(l=>state.done.includes(l.id))
 const known=new Set(state.learned)
 const available=new Set(selected.map(l=>l.id))
 const pool=catalog.filter(item=>available.has(item.lessonId)&&!item.assessment&&item.keys.every(k=>known.has(k)))
 const items=practiceSample(pool.length?pool:selected.flatMap(lessonItems),state.schedule,state.concepts,state.weakness,state.recent)
 const stages=learningPath(items,known,index,state)
 runSession(stages,'Mixed review',()=>{
  state.learned=[...new Set([...known,...vocabulary(items).keys()])]
 })
}
function showChallengeResult(unit,errors){
 const {passed,score,total,missed}=finishChallenge(state,unit,errors)
 const next=units[unit.number]
 const topics=[...missed].map(key=>`<li>${grammar[key].title}</li>`).join('')
 if(passed){
  state.xp+=10
  if(!state.days.includes(day()))state.days.push(day())
  saveProgress()
  render()
 }
 main.innerHTML=`<section class="panel"><small>Unit ${unit.number} · ${score}/${total} on the first try</small>
  <h1>${passed?'Unit passed!':'Keep practising'}</h1>
  <p>${passed?(saved?'You earned 10 XP.':'Progress only lasts until reload.'):
    `You need ${challengeMinimum(unit)} correct and at least one from every lesson. Your lesson progress is unchanged.`}</p>
  ${topics?`<h3>Practise next</h3><ul>${topics}</ul>`:''}
  ${passed&&next?`<a class="next-unit" href="#Learn/${next.id}">Continue to Unit ${next.number} · ${next.title} →</a>`:''}
  <button class="primary" onclick="render()">Back to lessons</button></section>`
}

function runSession(stages,name,complete,pattern,title,challenge){
 const errors=[]
 const total=stages.reduce((sum,s)=>sum+(s.activity?1:s.queue?.length||0),0)
 const history=collectHistory(stages)
 const missed=new Set()
 const practised=new Set()
 function progress(){
  return `${title?`<small>${title}</small>`:''}<div class="heading"><progress aria-label="Lesson progress" max="${total}" value="${correct}"></progress><button aria-label="Exit" onclick="render()">${icon('close')}</button></div>`
 }
 let correct=0
 window.scrollTo(0,0)
 function show(){
 while(stages[0]?.queue?.length===0)stages.shift()
 const stage=stages[0]
 if(stage?.intro){
  stages.shift()
  return introduce(stage.intro.slice(),show,title)
 }
 if(stage?.activity){
  return showActivity(stage,progress(),passed=>{
   if(passed){correct++;stages.shift()}
   else stage.retrying=true
   show()
  })
 }
 if(!stage){
 if(challenge)return showChallengeResult(challenge,errors)
 const result=complete(missed)
 if(state.tracking)state.recent=[...new Set([...history,...state.recent])].slice(0,100)
 state.xp+=10
 if(!state.days.includes(day()))state.days.push(day())
 saveProgress()
 render()
 main.innerHTML=`<section class="panel"><small>+10 XP</small><h1>Magaling! 🎉</h1><p>Great job! You finished ${name}.${saved?'':' Progress only lasts until reload.'}</p>${result||''}<button class="${title&&result?'back-to-path':'primary'}" onclick="render()">${title&&result?'Back to lessons':'Done'}</button></section>`
 return
 }
 const item=stage.queue.shift()
 const {pair,word,meaning,before,after}=item
 const {gap}=stage
 const label=stage.label||(pair[0].includes(' ')?'Type the full phrase in Tagalog':'Type the word in Tagalog')
 const target=gap?word:pair[0]
 const accepted=gap?[word,...(word==='Kumusta'?['Kamusta']:[])]:[target,...item.alternatives]
 const input=`<input lang="tl" aria-label="${gap?'Missing word':'Tagalog translation'}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="${gap?'…':'Type in Tagalog'}" required>`
 main.innerHTML=`<section class="panel">
  ${progress()}
  <p>${label}</p><h1>${challenge?meaning:words(meaning)}</h1>
  <form>
   ${gap?`<div class="sentence" lang="tl">${words(before+word+after,word,input)}</div>`:input}
   ${challenge?'':'<div class="helpers"><button type="button" id="hint">Hint</button><span role="status"></span></div>'}
   <button class="primary" disabled>Check</button>
  </form>
  <div id="feedback" aria-live="polite"></div>
 </section>`
 const form=main.querySelector('form')
 const field=form.querySelector('input')
 const check=form.querySelector('.primary')
 const hint=form.querySelector('#hint')
 const clue=form.querySelector('span')
 field.oninput=()=>{check.disabled=!normalize(field.value)}
 if(hint)hint.onclick=()=>{
  clue.textContent=target.replace(/(\p{L})\p{L}*/gu,(_,first)=>first+'…')
  hint.textContent='Show answer'
  hint.onclick=()=>{
   clue.textContent=target
   hint.hidden=true
   item.revealed=true
   field.focus()
  }
  field.focus()
 }
 field.onkeydown=event=>{
  if(event.key!=='Enter'||event.isComposing||field.value.trim())return
  event.preventDefault()
  submitAnswer('')
 }
 form.onsubmit=event=>{
  event.preventDefault()
  const answer=normalize(field.value)
  if(answer)submitAnswer(answer)
 }
 function submitAnswer(answer){
  if(field.disabled)return
  const match=matchAnswer(answer,accepted)
  const typo=match?.edits.size>0
  const retry=!match||item.revealed
  if(!item.retrying && challenge){
   if(retry)errors.push(item.concept)
  }else if(!item.retrying){
   if(!gap&&item.concept){
    if(retry)missed.add(item.concept)
    if(state.tracking)scheduleConcept(state.concepts,item.concept,!retry)
   }
   recordAttempt(target,answer,match,item.revealed,item)
  }
  if(retry)stage.queue.unshift({...item,retrying:true,revealed:false})
  else correct++
  item.revealed=false
  field.disabled=true
  check.remove()
  form.querySelector('.helpers')?.remove()
  main.querySelector('progress').value=correct
  const feedback=main.querySelector('#feedback')
  const message=!match?'Correct answer':retry?'Good! Now try it without the answer.':typo?'Accepted! Check the spelling.':'Tama! Correct.'
  const correction=typo?correctedAnswer(match,item,gap):!match?words(pair[0]):''
  const extra=typo&&[...match.edits.values()].some(edit=>edit.size===0)
  feedback.innerHTML=`<div class="${match?'good':'bad'}"><strong>${message}</strong>${correction?`<br><span lang="tl">${correction}</span>`:''}${extra?'<p>The orange line marks a removed letter.</p>':''}</div><button class="primary">${retry?'Try again':'Continue'}</button>`
  if(!retry)practised.add(pair[0])
  if(!retry && pattern?.examples.includes(pair[0]) && pattern.examples.every(text=>practised.has(text))){
   const examples=pattern.examples.map(text=>`<p lang="tl">${words(text)}</p>`).join('')
   feedback.querySelector('.primary').insertAdjacentHTML('beforebegin',
    `<details class="pattern"><summary>Grammar tip</summary>${examples}<p>${pattern.tip}</p></details>`)
  }
  const next=feedback.querySelector('.primary')
  next.onclick=show
  next.focus()
 }
 field.focus()
 }
 show()
}
window.onhashchange=render
render()

// Keep an older tab from restoring cleared data on its next save.
window.addEventListener('storage',event=>{
 if(event.key!=='taglingo')return
 const updated=loadProgress(JSON.parse(event.newValue||'{}'))
 if(!event.newValue||updated.tracking!==state.tracking){
  state=updated
  closeTip()
  render()
 }
})
