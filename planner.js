// Plan a full session before rendering it. The bank contains plain data only.
const lessonById = new Map(lessons.map(l=>[l.id,l]))
const orderedIds = lessons.map(l=>l.id)
const coreItems = lessons.flatMap(lessonItems)
const assessmentPrompts = new Set([
  'Ito ba ang libro ko?', 'Iyon ba ang libro mo?', 'Nasa kusina ang bag ko.',
  'Nasaan ang tinidor mo?', 'Berde ang libro mo.', 'Gusto mo ba ng mangga?',
  'Ito ang mga pusa mo.', 'Ito ang aso ni Ana.', 'Nasa paaralan kami.',
  'Ito ang guro natin.', 'May kabayo ka ba?', 'Walang keso sa kusina.',
  'Ilan ang pusa mo?', 'Walo ba ang plato sa mesa?', 'Gusto ko ng tatlong itlog.',
  'Gusto ko ng dalawang baso ng tubig.', 'Magkano ang isang tasa ng gatas?', 'Ito po ang sukli mo.'
])
const extensions = sentenceBank.map(row=>{
  const lesson = lessonById.get(row.id)
  glosses[row.tl] = row.senses
  glosses[row.en] = row.eh
  const tokens = row.tl.match(/\p{L}+/gu)
  const focus = tokens.find((word,i)=>lexicon[word.toLowerCase()].senses[row.senses[i]]===row.id)
  return {
    ...exercise([row.tl,row.en],focus||tokens[0]),
    assessment:assessmentPrompts.has(row.tl),unitId:lesson.unitId,lessonId:lesson.id,concept:row.concepts[0],
    concepts:row.concepts,family:row.family,alternatives:row.alternatives
  }
})
function sentenceKeys(item) {
  return item.signatures ?? ['en:'+normalize(item.meaning), ...[item.pair[0],...item.alternatives].map(t=>'tl:'+normalize(t))]
}
function reservation() {
  const used = new Set()
  const available = item=>sentenceKeys(item).every(k=>!used.has(k))
  return {available,take(item){
    if (!available(item)) return false
    for (const key of sentenceKeys(item)) used.add(key)
    return true
  }}
}
const catalog = [...coreItems,...extensions]
for (const item of catalog) {
  item.signatures = sentenceKeys(item)
  item.keys = item.pair[0].match(/\p{L}+/gu).map((word,i)=>word.toLowerCase()+'|'+glosses[item.pair[0]][i])
  item.tokens = normalize(item.pair[0]).split(' ')
  item.id = normalize(item.pair[0]).replaceAll(' ','-')
  item.family ??= item.tokens.length===1 ? item.id : item.tokens.slice(0,2).join('-')
  item.concepts ??= [lessonById.get(item.lessonId).concept]
  item.difficulty = Math.max(...item.tokens.map(word=>lexicon[word].difficulty))
}
const sourceIndex = new Map(catalog.map(item=>[item.lessonId+'|'+item.pair[0],item]))
function enrich(item) {
  return sourceIndex.get(item.lessonId+'|'+item.pair[0])||item
}
function asPrompt(item,gap=false,focus=item.word) {
  const task = gap ? {...item,...exercise(item.pair,focus)} : {...item}
  return {gap,label:gap?'Fill in the missing Tagalog word':undefined,queue:[task]}
}
function promptsFor(stage) {
  return stage.queue||stage.options||(stage.item?[stage.item]:[])
}
function collectHistory(stages) {
  return stages.flatMap(promptsFor).map(item=>item.id).filter(Boolean)
}

// Content words, rather than high-frequency function words, drive carryover.
const functionWords = new Set('ang ng mga ko mo ka ako siya ito iyan iyon ba si ni sa na po din lang naman kami tayo sila kayo natin namin nila may'.split(' '))
function contentWords(item) {
  return item.tokens.filter(w=>!functionWords.has(w) && lexicon[w].band!=='name')
}
const wordOrigin = new Map([...courseWords].map(word=>[
  word,lessonById.get(Object.values(lexicon[word].senses)[0]).unitId
]))
function recallKey(item,i){
  const word=item.tokens[i]
  return Object.keys(lexicon[word].senses).length>1 ? item.keys[i] : word
}
function priorityScore(item, profile, recent, today) {
  const due = item.tokens.some((w,i)=>profile.schedule?.[recallKey(item,i)]?.due<=today||profile.schedule?.[w]?.due<=today)
  const weak = item.tokens.some(w=>profile.weakness?.[w]>0)
  const grammarDue = item.concepts.some(key=>profile.concepts?.[key]?.due<=today)
  return Number(due)+Number(weak)+Number(grammarDue)-4*Number(recent.has(item.id))
}

function composeLesson(items, profile={}) {
  const lesson=lessonById.get(items[0].lessonId)
  const index=orderedIds.indexOf(lesson.id)
  const reserve=reservation()
  // Keep the two grammar examples ahead of any equivalent alternative.
  const sorted=[...items].sort((a,b)=>Number(!!b.concept)-Number(!!a.concept))
  const required=new Set(sorted.filter(item=>reserve.take(item)))
  const anchors=items.filter(item=>required.has(item))
  const known=new Set(profile.learned ?? catalog.filter(i=>orderedIds.indexOf(i.lessonId)<index).flatMap(i=>i.keys))
  for(const item of items)for(const key of item.keys)known.add(key)
  const recent=new Set(profile.recent||[])
  const today=studyDay()
  const earlier=new Set(orderedIds.slice(0,index))
  const eligible=shuffle(catalog.filter(item=>
    !item.assessment && (earlier.has(item.lessonId)||item.lessonId===lesson.id) &&
    item.keys.every(key=>known.has(key)) && reserve.available(item)
  ))
  const current=eligible.filter(item=>item.lessonId===lesson.id)
  const past=eligible.filter(item=>earlier.has(item.lessonId))
  const priority=new Map(eligible.map(item=>[item,priorityScore(item,profile,recent,today)]))
  const extras=[]
  const exposure=new Map()
  const usedWords=new Set()
  const origins=new Set()
  const novel=new Set(lesson.newSenses.map(key=>key.split('|')[0]))
  const lessonWords=new Set(items.flatMap(contentWords))
  const target=lesson.typingBudget
  function select(pool,number,bridge=false,limited=false) {
    for(let i=0;i<number;i++){
      let best,high=-Infinity
      for(const item of pool) {
        if(!reserve.available(item) || (limited && exposure.get(item.family)>=Math.ceil(target/5)))continue
        const content=contentWords(item)
        const fresh=content.filter(w=>!usedWords.has(w))
        const older=fresh.filter(w=>wordOrigin.get(w)!==lesson.unitId)
        const score=priority.get(item)+Number(content.some(w=>lessonWords.has(w)))+
          2*Number(fresh.some(w=>novel.has(w)))+Number(fresh.length>0)-
          (exposure.get(item.family)||0)*1.5+
          (bridge ? 3*Number(older.length>0)+5*Number(older.some(w=>!origins.has(wordOrigin.get(w)))) : 0)
        if(score>high){high=score;best=item}
      }
      if(!best)break
      reserve.take(best)
      extras.push(best)
      exposure.set(best.family,(exposure.get(best.family)||0)+1)
      for(const word of contentWords(best)){usedWords.add(word);origins.add(wordOrigin.get(word))}
    }
  }
  // An old pattern practised with a new noun counts as transfer.
  const bridge=eligible.filter(item=>item.tokens.length>1&&
    !item.assessment && (earlier.has(item.lessonId)||item.concepts.some(key=>key!==lesson.concept)))
  select(bridge,Math.min(Math.ceil(target/4),target-anchors.length),true)
  select(current,target-anchors.length-extras.length,false,true)
  select(past,target-anchors.length-extras.length,true)
  select(current,target-anchors.length-extras.length)
  const spare=eligible.filter(item=>reserve.available(item))
  const build=spare.find(item=>item.tokens.length>=2 && item.lessonId===lesson.id) ||
    spare.find(item=>item.tokens.length>=2)
  if(build)reserve.take(build)
  const options=[]
  for(const candidate of spare) {
    if(reserve.take(candidate))options.push(candidate)
    if(options.length===3)break
  }
  return {anchors,extras,build,options}
}

// Add introductions at the point of first use. A matching activity uses only
// introduced senses and never substitutes future vocabulary to fill the grid.
function introduceBefore(plan,entries,pool,seen) {
  while(entries.length){
    const pair=entries.splice(0,2)
    for(const entry of pair){
      seen.add(entry.key)
      pool.set(entry.key,entry)
    }
    plan.push({intro:pair})
    if(pair.length===2 && entries.length){
      const five=matchingSet(pair,pool)
      plan.push(five ? {activity:'match',entries:five} :
        {activity:'recall',entries:shuffle(pair),entry:pair[0]})
    }
  }
}

function buildStage(item,pool){
  const excluded=new Set([item.pair[0],...item.alternatives].flatMap(text=>normalize(text).split(' ')))
  const extras=[]
  for(const {word} of shuffle([...pool.values()])){
    const key=normalize(word)
    if(excluded.has(key))continue
    excluded.add(key)
    extras.push(word)
    if(extras.length===2)break
  }
  // Offer ba only when an authored answer explicitly permits inserting it.
  const optionalBa=item.alternatives.some(text=>{
    const variant=normalize(text).split(' ')
    const index=variant.indexOf('ba')
    if(index<0)return false
    variant.splice(index,1)
    return variant.join(' ')===normalize(item.pair[0])
  }) && [...pool.values()].some(entry=>normalize(entry.word)==='ba')
  return {activity:'build',item,extras,optional:optionalBa?['ba']:[]}
}

function learningPath(raw,known,index,profile={}) {
  const items=raw.map(enrich)
  const plan=[]
  const seen=new Set(known)
  const pool=new Map([...vocabulary(coreItems)].filter(([k])=>known.has(k)))
  const mixed=index<0
  const {anchors,extras,build,options}=mixed
    ? {anchors:items,extras:[],options:[]} : composeLesson(items,{...profile,learned:known})
  const remaining=shuffle(extras)
  let lastFamily,typed=0
  function append(item) {
    const gap=item.tokens.length>1 && typed%2===0
    plan.push(asPrompt(item,gap))
    lastFamily=item.family
    typed++
  }
  function vary(){
    const eligible=remaining.filter(item=>item.family!==lastFamily&&item.keys.every(key=>seen.has(key)))
    const frequency=key=>remaining.filter(item=>item.family===key).length
    const next=remaining.indexOf(eligible.sort((a,b)=>frequency(b.family)-frequency(a.family))[0])
    if(next<0)return false
    append(remaining.splice(next,1)[0])
    return true
  }
  for(const item of anchors){
    if(item.family===lastFamily)vary()
    const fresh=[...vocabulary([item]).values()].filter(e=>!seen.has(e.key))
    introduceBefore(plan,fresh,pool,seen)
    append(item)
    if(typed%3===0)vary()
  }
  // Equivalent core translations can have different secondary word senses.
  const leftover=[...vocabulary(items).values()].filter(e=>!seen.has(e.key))
  introduceBefore(plan,leftover,pool,seen)
  if(!mixed&&!plan.some(stage=>stage.activity==='match')){
    const five=matchingSet(shuffle([...vocabulary(items).values()]).slice(0,2),pool)
    if(five)plan.push({activity:'match',entries:five})
  }
  if(options.length===3)plan.push({activity:'english',options,item:shuffle(options)[0]})
  const middle=Math.ceil(remaining.length/2)
  while(remaining.length){
    if(build&&remaining.length===middle)plan.push(buildStage(build,pool))
    if(!vary())append(remaining.shift())
  }
  if(build&&!middle)plan.push(buildStage(build,pool))
  return plan
}

// A part is a separate session. Revisit core examples with less support,
// while the regular planner rotates the surrounding practice sentences.
function planPart(index,part,known,profile={}){
  const lesson=lessons[index]
  const core=lessonItems(lesson).map(enrich)
  // Replaying Understand includes its original vocabulary quizzes.
  if(part===0)known=new Set([...known].filter(key=>!lesson.newSenses.includes(key)))
  const plan=learningPath(core,known,index,profile)
  const typed=plan.flatMap(stage=>stage.queue||[])
  if(part===0){
    const stages=[]
    const seen=new Set(known)
    const reserve=reservation()
    const targets=typed.filter(i=>i.lessonId===lesson.id && i.tokens.length>1)
    const choices=shuffle(catalog.filter(i=>!i.assessment &&
      orderedIds.indexOf(i.lessonId)<=index && !targets.includes(i)))
    function recognize(item){
      if(!reserve.available(item))return
      const pool=[...choices,...targets].filter(i=>i!==item && reserve.available(i) &&
        i.keys.every(key=>seen.has(key)) && !sentenceKeys(i).some(k=>item.signatures.includes(k)))
      // Prefer distractors of comparable length.
      pool.sort((a,b)=>Math.abs(a.tokens.length-item.tokens.length)-Math.abs(b.tokens.length-item.tokens.length))
      const other=pool.find(i=>i!==pool[0]&&!i.signatures.some(k=>pool[0].signatures.includes(k)))
      if(!other)return
      const options=shuffle([item,pool[0],other])
      options.forEach(i=>reserve.take(i))
      stages.push({activity:'english',item,options})
    }
    for(const stage of plan){
      if(stage.intro){
        stage.intro.forEach(entry=>seen.add(entry.key))
        stages.push(stage)
      }else if(stage.activity==='match')stages.push(stage)
      else if(stage.queue && core.some(i=>i.id===stage.queue[0].id) && stage.queue[0].tokens.length>1)
        recognize(stage.queue[0])
    }
    for(const item of targets){
      if(stages.filter(s=>s.activity==='english').length>=Math.max(3,core.length))break
      recognize(item)
    }
    return stages
  }
  const stages=[]
  const focused=new Set()
  let extra=0
  for(const stage of plan){
    if(stage.intro)stages.push(stage)
    if(part===1 && ['match','build'].includes(stage.activity))stages.push(stage)
    if(!stage.queue)continue
    const item=stage.queue[0]
    const anchor=core.some(i=>i.id===item.id)
    if(!anchor && extra++%2!==part-1)continue
    if(part===2){
      stages.push(asPrompt(item))
    }else{
      const words=item.pair[0].match(/\p{L}+/gu)
      const fresh=item.keys.findIndex(key=>lesson.newSenses.includes(key)&&!focused.has(key))
      const focus=fresh<0?item.word:words[fresh]
      focused.add(item.keys[words.indexOf(focus)])
      stages.push(asPrompt(item,words.length>1,focus))
    }
  }
  return stages
}
