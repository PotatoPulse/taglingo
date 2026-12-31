const reviewSize = 12

function coursePath(done, reviews=[], mastery={}) {
  const path = []
  let offset = 0
  for (const [unitIndex,unit] of units.entries()) {
    const previous = units[unitIndex-1]
    const blocked = previous && !mastery[previous.id]
    const reviewIds = []
    unit.lessons.forEach((lesson,local) => {
      const index = offset+local
      const missing = lesson.prerequisites.find(id=>!done.includes(id))
      const unlock = blocked ? 'Finish '+previous.title :
        missing ? 'First complete '+lessonBank.get(missing).name : ''
      path.push({...lesson, index, number:local+1, locked:!!unlock&&!done.includes(lesson.id), unlock})
      if ((local+1)%3 === 0) {
        const end=index+1
        const id='review-'+lesson.id
        reviewIds.push(id)
        path.push({
          id, end, unitId:unit.id, number:local+1,
          name:'Review '+reviewIds.length, emoji:'🔁', color:'#def6eb',
          locked:!lessons.slice(0,end).every(l=>done.includes(l.id))
        })
      }
    })
    const ready=unit.lessons.every(l=>done.includes(l.id)) && reviewIds.every(id=>reviews.includes(id))
    path.push({
      id:'mastery-'+unit.id, unitId:unit.id, assessment:true,
      name:'Unit check', emoji:'🏆', color:'#fff0cb', size:unit.lessons.length,
      locked:!!blocked, challenge:!blocked && !ready
    })
    offset+=unit.lessons.length
  }
  return path
}

// Test one representative translation per objective, independent of weakness scores.
function masteryRounds(unit) {
  const reserve=reservation()
  return shuffle(unit.lessons).map(lesson=>{
    const candidates=lessonItems(lesson).filter(item=>lesson.examples.includes(item.pair[0]))
    const assessment=extensions.find(item=>item.lessonId===lesson.id && item.assessment)
    const item=[assessment,...shuffle(candidates)].find(entry=>entry&&reserve.take(entry))
    return asPrompt({...item,concept:lesson.concept})
  })
}

// Count each target once per prompt. Correcting a just-revealed answer
// isn't independent evidence of recall.
function updateWeakness(scores, target, answer, match, revealed = false) {
  const expected = new Set(normalize(target).split(' '))
  const typed = new Set(normalize(answer).split(' '))
  const accepted = match && !revealed
  for (const word of expected) {
    if (!accepted && !revealed && typed.has(word)) continue
    // An alternative translation may legitimately omit the original word.
    if (accepted && !normalize(match.text).split(' ').includes(word)) continue
    const score = (scores[word] || 0) + (accepted ? -1 : 2)
    if (score > 0) scores[word] = score
    else delete scores[word]
  }
}

function reviewRounds(previous,scores,learned,schedule={},concepts={},recent=[]) {
  const ids=new Set(previous.map(lesson=>lesson.id))
  const all=catalog.filter(item=>ids.has(item.lessonId)&&!item.assessment)
  const familiar=learned&&all.filter(item=>item.keys.every(key=>learned.has(key)))
  const current=previous.at(-1)?.unitId
  for(const pool of [familiar,all]){
    if(!pool || pool.length<reviewSize)continue
    const plan=sampleReview(pool,scores,schedule,concepts,current,new Set(recent))
    if(plan)return plan
  }
  throw new Error('Review requires 12 distinct eligible prompts')
}

function sampleReview(items,scores,schedule,concepts,current,recent) {
  const today=studyDay()
  const candidates=new Map()
  const sentences=[]
  for(const item of shuffle(items).sort((a,b)=>Number(recent.has(a.id))-Number(recent.has(b.id)))){
    const tokens=item.pair[0].match(/\p{L}+/gu)
    if(tokens.length>1)sentences.push(item)
    tokens.forEach((token,i)=>{
      const key=normalize(token)
      if(!candidates.has(key))candidates.set(key,[])
      candidates.get(key).push({item,token,key:recallKey(item,i)})
    })
  }
  const keys=shuffle([...candidates.keys()])
  const weak=keys.filter(key=>scores[key]>0).sort((a,b)=>scores[b]-scores[a])
  const due=dueWords(schedule).map(key=>key.split('|')[0]).filter(key=>candidates.has(key))
  const priority=[...new Set([...weak.slice(0,4),...due,...weak])]
  const dueConcepts=new Set(dueWords(concepts))
  sentences.sort((a,b)=>Number(b.concepts.some(k=>dueConcepts.has(k)))-Number(a.concepts.some(k=>dueConcepts.has(k))))
  // If a narrow pool has a conflict, reserve the sentence slots first on retry.
  for(const fullFirst of [false,true]){
    const reserve=reservation(),picked=new Set(),stages=[]
    const families=new Set()
    function addWord(key){
      if(picked.has(key))return
      const choices=candidates.get(key).filter(o=>reserve.available(o.item))
      const weight=o=>Number(schedule[o.key]?.due<=today)*2-Number(families.has(o.item.family))
      const choice=choices.sort((a,b)=>weight(b)-weight(a))[0]
      if(!choice)return
      const {item,token}=choice
      reserve.take(item)
      families.add(item.family)
      picked.add(key)
      stages.push(asPrompt(item,item.tokens.length>1,token))
    }
    function personalized(){
      for(const key of priority){
        if(picked.size===reviewSize/2)break
        addWord(key)
      }
    }
    if(!fullFirst)personalized()
    const older=sentences.some(item=>item.unitId!==current)
    const required=older?[true,true,false]:[true,true,true]
    for(const sameUnit of required){
      const pool=sentences.filter(item=>(item.unitId===current)===sameUnit&&reserve.available(item))
      const item=pool.find(item=>!families.has(item.family))||pool[0]
      if(!item)break
      reserve.take(item)
      families.add(item.family)
      stages.push(asPrompt(item))
    }
    if(stages.length-picked.size!==3)continue
    if(fullFirst)personalized()
    for(const key of keys){
      if(stages.length===reviewSize)break
      addWord(key)
    }
    if(stages.length===reviewSize)return shuffle(stages)
  }
  return null
}

// Use calendar days so a change to daylight saving time doesn't shift a review.
function studyDay(date = new Date()) {
  return Date.UTC(date.getFullYear(),date.getMonth(),date.getDate()) / 86400000
}
const intervals = [1,3,7,14,30,60]
function scheduleRecall(schedule,target,answer,match,revealed=false,today=studyDay(),keys={}) {
  const typed = new Set(normalize(answer).split(' '))
  const success = match && !revealed
  for(const word of new Set(normalize(target).split(' '))) {
    const key=keys[word]||word
    const last = schedule[key]
    if(success) {
      if(!normalize(match.text).split(' ').includes(word) || last?.due > today)continue
      const level = Math.min((last?.level ?? -1)+1, intervals.length-1)
      schedule[key] = {level,due:today+intervals[level]}
    } else if(revealed || !typed.has(word)) {
      schedule[key] = {level:-1,due:today+1}
    }
  }
}

function dueWords(schedule,today=studyDay()) {
  return Object.keys(schedule).filter(key=>schedule[key].due<=today)
    .sort((a,b)=>schedule[a].due-schedule[b].due)
}
function practiceSample(pool,schedule,concepts={},weakness={},recent=[]) {
  const history=new Set(recent),today=studyDay()
  const reserve=reservation(),selected=[]
  const ranked=shuffle(pool.map(enrich)).sort((a,b)=>
    priorityScore(b,{schedule,concepts,weakness},history,today)-
    priorityScore(a,{schedule,concepts,weakness},history,today))
  for(const item of ranked){
    if(reserve.take(item))selected.push(item)
    if(selected.length===8)break
  }
  return selected
}

function scheduleConcept(concepts,key,passed,today=studyDay()){
  const last=concepts[key]
  if(passed && last?.due>today)return
  const level=passed?Math.min((last?.level??-1)+1,intervals.length-1):-1
  concepts[key]={level,due:today+(intervals[level]||1)}
}

// Pair each assessment prompt with a different example from the same lesson.
function challengeRounds(unit){
  const first=masteryRounds(unit)
  const reserve=reservation()
  for(const stage of first)reserve.take(stage.queue[0])
  const second=first.map(stage=>{
    const original=stage.queue[0]
    const lesson=lessonById.get(original.lessonId)
    const candidates=shuffle(catalog.filter(item=>item.lessonId===lesson.id &&
      !item.assessment && reserve.available(item) &&
      (lesson.examples.includes(item.pair[0]) || item.keys.some(key=>lesson.newSenses.includes(key)))))
    const item=candidates.find(i=>i.tokens.length>1 && i.family!==original.family) ||
      candidates.find(i=>i.tokens.length>1) || candidates[0]
    if(!item)throw Error('Missing second assessment example for '+lesson.id)
    reserve.take(item)
    return asPrompt({...item,concept:lesson.concept})
  })
  return [...first,...second]
}

function challengeMinimum(unit){
  return Math.ceil(unit.lessons.length*2*0.9)
}

function finishChallenge(progress,unit,errors){
  const total=unit.lessons.length*2
  const score=total-errors.length
  const missed=new Set(errors)
  const passed=score>=challengeMinimum(unit) && missed.size===errors.length
  if(passed){
    const steps=coursePath(progress.done,progress.reviews,progress.mastery).filter(s=>s.unitId===unit.id)
    if(!steps.find(s=>s.assessment).challenge)throw Error('Unit challenge unavailable')
    for(const step of steps){
      if(step.assessment)continue
      const completed=step.end?progress.reviews:progress.done
      if(!completed.includes(step.id))completed.push(step.id)
      delete progress.parts[step.id]
    }
    const keys=vocabulary(unit.lessons.flatMap(lessonItems)).keys()
    progress.learned=[...new Set([...progress.learned,...keys])]
    progress.mastery[unit.id]={score,total,skipped:true}
  }
  return {passed,score,total,missed}
}
