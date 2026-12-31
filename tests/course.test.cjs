const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { test } = require('node:test')

const root = path.join(__dirname, '..')
const read = file => fs.readFileSync(path.join(root, file), 'utf8')
const scripts = [...read('index.html').matchAll(/<script src="([^"]+)"/g)].map(match => match[1])
const context = vm.createContext({})
for (const file of scripts) {
  const script = new vm.Script(read(file), { filename: file })
  if (file !== 'app.js') script.runInContext(context)
}
const lessons = vm.runInContext('lessons', context)
const { loadProgress, lessonItems, vocabulary, quizOptions, choiceLabel, enrich } = context

test('every lesson file loads once before the UI', () => {
  const files = fs.readdirSync(path.join(root, 'curriculum/units'), {recursive:true})
    .filter(file=>file.includes('lessons/') && file.endsWith('.js'))
    .map(file=>'curriculum/units/'+file)
  assert.deepEqual(scripts.filter(file => file.includes('/lessons/')).sort(), files.sort())
  assert.equal(lessons.length, files.length)
  assert.equal(scripts.at(-1), 'app.js')
})

test('old progress follows the lesson ID even after reordering', () => {
  const first = loadProgress({ done: [0], xp: 10 })
  assert.deepEqual([...first.done], ['how-are-you', 'time-of-day'])
  assert.equal(first.xp, 10)
  const second = loadProgress({ courseVersion: 2, done: [2], studied: [2] })
  lessons.reverse()
  try {
    const current = loadProgress(second)
    assert.deepEqual([...current.done], ['how-are-you'])
    assert.ok(current.learned.includes('ka|you'))
    assert.ok(!current.learned.includes('masaya|happy'))
  } finally {
    lessons.reverse()
  }
})

for (const lesson of lessons) {
  test(lesson.id, () => {
    assert.ok(lesson.name && lesson.emoji && lesson.color && lesson.minutes > 0)
    assert.ok(lesson.newWordCount >= 5 && lesson.newWordCount <= 10)
    for (const phrase of lesson.phrases) {
      assert.ok(!('situation' in phrase) && Array.isArray(phrase.alternatives))
      assert.ok(phrase.tagalog.match(/\p{L}+/gu).includes(phrase.focus))
      for (const language of ['tagalog', 'english']) {
        const hints = phrase[language + 'Hints']
        assert.equal(hints.length, phrase[language].match(/\p{L}+(?:’\p{L}+)*/gu).length, phrase[language])
        assert.ok(hints.every(hint => hint.trim()))
      }
    }
    const items = lessonItems(lesson)
    for (const entry of vocabulary(items).values()) {
      const { choices, answer } = quizOptions(entry)
      assert.equal(new Set(choices.map(choiceLabel)).size, 3)
      assert.ok(choices.includes(answer))
    }
    for (const item of items.map(enrich)) {
      assert.ok(!item.situation)
      assert.ok(context.matchAnswer(item.pair[0],[item.pair[0],...item.alternatives]))
    }
  })
}

test('one spelling edit per word, including adjacent swaps', () => {
  const { matchAnswer } = context
  const result = matchAnswer('Mabuti namam aok', ['Mabuti naman ako.'])
  assert.equal(result.edits.size, 2)
  assert.equal(result.edits.get(1).at, 4)
  assert.equal(result.edits.get(2).size, 2)
  const missing = matchAnswer('Kumsta kaa', ['Kumusta ka?'])
  assert.equal(missing.edits.get(0).at, 3)
  assert.equal(missing.edits.get(1).size, 0)
  assert.equal(matchAnswer('KAMUSTA KA', ['Kumusta ka?', 'Kamusta ka']).edits.size, 0)
  for (const wrong of ['', 'Kumusta', 'Kumusta ka ba', 'Kxmusta xx', 'Kumsta kaaa']) {
    assert.equal(matchAnswer(wrong, ['Kumusta ka?']), null)
  }
})

test('reviews unlock after every three regular lessons', () => {
  const path = context.coursePath(lessons.slice(0, 3).map(l => l.id))
  const reviews = Array.from(path).filter(step => step.end)
  assert.deepEqual(reviews.map(step => step.end), [3, 6, 9, 12, 17, 20, 23, 26, 29, 32])
  assert.equal(reviews[0].locked,false)
  assert.ok(reviews.slice(1).every(step=>step.locked))
})

test('fixed length and weakest-word selection across different review histories', () => {
  for (const end of [3, 6, 9, 12]) {
    const previous = lessons.slice(0, end)
    const items = previous.flatMap(lessonItems)
    const tokens = [...new Set(items.flatMap(item => context.normalize(item.pair[0]).split(' ')))]
    for (const size of [0, 1, 5, 6, tokens.length]) {
      const scores = Object.fromEntries(tokens.slice(0, size).map((token,i) => [token, size-i]))
      for (let trial = 0; trial < 10; trial++) {
        const stages = context.reviewRounds(previous, scores)
        assert.equal(stages.flatMap(stage => stage.queue).length, 12)
        const words = new Set()
        for (const stage of stages) {
          const item = stage.queue[0]
          assert.ok(previous.some(l=>l.id===item.lessonId))
          if (stage.gap || !item.pair[0].includes(' ')) words.add(context.normalize(item.word))
        }
        assert.equal(words.size, 9)
        for (const key of tokens.slice(0, Math.min(6,size))) assert.ok(words.has(key))
      }
    }
  }
})

test('missed words persist and independent recall lowers their scores', () => {
  const scores = {}
  context.updateWeakness(scores, 'Mabuti naman ako.', 'mabuti ako', null)
  assert.deepEqual(scores, { naman: 2 })
  context.updateWeakness(scores, 'naman', 'naman', {text:'naman'})
  assert.equal(scores.naman, 1)
  const restored = context.loadProgress(JSON.parse(JSON.stringify({ weakness: scores })))
  assert.equal(restored.weakness.naman, 1)
  context.updateWeakness(scores, 'naman', 'naman', {text:'naman'})
  assert.deepEqual(scores, {})
  context.updateWeakness(scores, 'Salamat', 'salamat', {text:'salamat'}, true)
  assert.equal(scores.salamat, 2)
})

test('tracking defaults on and disabled saves discard scores only', () => {
  assert.equal(context.loadProgress().tracking, true)
  const saved = context.loadProgress({
    tracking: false, weakness: {ako: 3}, courseVersion: 4,
    done: ['hello'], learned: ['ako|I'], xp: 30
  })
  assert.equal(saved.tracking, false)
  assert.equal(Object.keys(saved.weakness).length, 0)
  assert.equal(saved.done[0], 'hello')
  assert.equal(saved.learned[0], 'ako|I')
  assert.equal(saved.xp, 30)
})

test('Review 1 mixes other sentences into a two-phrase history', () => {
  const previous = lessons.slice(0, 3)
  const narrow = lessonItems(previous[2]).slice(0, 2)
  const learned = new Set(vocabulary(narrow).keys())
  const scores = { ka: 12, kumusta: 9, naman: 8, mabuti: 7, ako: 6 }
  const weakPrompts = new Set(narrow.map(item => item.meaning))
  const randomSelections = new Set()
  for (let trial = 0; trial < 100; trial++) {
    const stages = context.reviewRounds(previous, scores, learned)
    const prompts = Array.from(stages, stage => stage.queue[0].meaning)
    const sentences = stages.filter(s => !s.gap && s.queue[0].pair[0].includes(' '))
    assert.equal(prompts.length, 12)
    assert.equal(new Set(prompts).size,12)
    assert.ok(prompts.every(p => prompts.filter(text => text === p).length === 1))
    assert.equal(sentences.length, 3)
    assert.ok(sentences.some(s => !weakPrompts.has(s.queue[0].meaning)))
    assert.ok(stages.some(s => s.gap && s.queue[0].word.toLowerCase() === 'ka'))
    randomSelections.add(prompts.sort().join('|'))
  }
  assert.ok(randomSelections.size > 1)
})

test('interleaved practice introduces at most two words before use', () => {
  for (const lesson of lessons) {
    const items = lessonItems(lesson)
    const seen = new Set(lessons.slice(0,lessons.indexOf(lesson)).flatMap(l=>l.newSenses))
    const stages = context.learningPath(items, seen, 0)
    let pending = 0
    for (const stage of stages) {
      if (stage.intro) {
        pending += stage.intro.length
        assert.ok(pending <= 2)
        stage.intro.forEach(entry => seen.add(entry.key))
        continue
      }
      pending = 0
      for (const item of stage.queue || stage.options || (stage.item ? [stage.item] : [])) {
        for (const key of vocabulary([item]).keys()) assert.ok(seen.has(key), key)
      }
      if(stage.activity === 'match') {
        assert.equal(stage.entries.length,5)
        assert.ok(stage.entries.every(entry=>seen.has(entry.key)))
        assert.equal(new Set(stage.entries.map(e => e.word.toLowerCase())).size,5)
        assert.equal(new Set(stage.entries.map(e => choiceLabel(e.meaning))).size,5)
      }
    }
    assert.ok(stages.some(s => s.activity === 'match'))
    if(lesson.id!=='hello')assert.ok(stages.some(s => s.activity === 'english'))
    if (lesson.pattern) {
      assert.ok(stages.some(s => s.activity === 'build'))
      for (const text of lesson.pattern.examples) assert.ok(items.some(i => i.pair[0] === text))
    }
    assert.equal(stages.flatMap(s=>s.queue||[]).length,lesson.typingBudget)
  }
})

test('real words are distinct even at edit distance one', () => {
  for (const [typed, target] of [['ka','ko'],['mo','ko'],['ano','ako'],['ang','ng'],['si','sa'],['Gutom ka','Gutom ako']]) {
    assert.equal(context.matchAnswer(typed,[target]),null)
  }
  assert.ok(context.matchAnswer('Mabuti namam aok',['Mabuti naman ako.']))
  assert.equal(context.matchAnswer('Kumusta',['Kamusta','Kumusta']).edits.size,0)
})

test('spaced recall grows only on due days, resets on misses and respects tracking', () => {
  const schedule = {}
  const recall = day => context.scheduleRecall(schedule,'ako','ako',{text:'ako'},false,day)
  recall(10)
  recall(10)
  assert.equal(schedule.ako.due,11)
  recall(11)
  assert.equal(schedule.ako.due,14)
  recall(14)
  assert.equal(schedule.ako.due,21)
  context.scheduleRecall(schedule,'ako','',null,false,15)
  assert.equal(schedule.ako.due,16)
  assert.equal(context.dueWords(schedule,15).length,0)
  assert.equal(context.dueWords(schedule,16)[0],'ako')
  assert.equal(Object.keys(context.loadProgress({tracking:false,schedule}).schedule).length,0)
})

test('overdue words feature in practice and reviews without expanding the review',()=>{
  const schedule = {salamat:{due:1,level:0}}
  const previous = lessons.slice(0,3)
  for(let i=0;i<20;i++) {
    assert.ok(context.practiceSample(previous.flatMap(lessonItems),schedule).some(item=>item.word==='Salamat'))
    const stages=context.reviewRounds(previous,{},null,schedule)
    assert.equal(stages.length,12)
    assert.ok(stages.some(stage=>stage.queue[0].word.toLowerCase()==='salamat'))
  }
})

const {roadmap,manifests,lessonBank,lexicon,grammar,units}=vm.runInContext(
  '({roadmap,manifests,lessonBank,lexicon,grammar,units})',context)

test('roadmap and playable units are separate and ordered',()=>{
  assert.equal(roadmap.length,12)
  assert.ok(roadmap.every(plan=>plan.goal && plan.focus))
  assert.ok(units.length>0)
  assert.ok(lessons.every(l=>l.objective && l.newSenses.length>=5))
})

test('audit rejects premature words and grammar and unregistered meanings',()=>{
  const build=(bank=lessonBank,dict=lexicon,rules=grammar)=>
    context.compileCurriculum(roadmap,manifests,bank,dict,rules)
  assert.throws(()=>build(lessonBank,{...lexicon,kumusta:{...lexicon.kumusta,senses:{hello:'names'}}}),/premature/)
  assert.throws(()=>build(lessonBank,lexicon,{...grammar,greetings:{requires:['linker']}}),/teach linker first/)
  const bad=new Map(lessonBank)
  const lesson=structuredClone(bad.get('hello'))
  lesson.phrases[0].tagalogHints[0]='not registered'
  bad.set('hello',lesson)
  assert.throws(()=>build(bad),/unknown word or meaning/)
})

test('mastery requires regular lessons and reviews and covers all objectives',()=>{
  const done=lessons.map(l=>l.id)
  const steps=context.coursePath(done)
  assert.ok(steps.at(-1).locked)
  const reviews=steps.filter(s=>s.end).map(s=>s.id)
  const path=context.coursePath(done,reviews)
  assert.equal(path.find(step=>step.assessment).locked,false)
  for(const unit of units){
    const stages=context.masteryRounds(unit)
    assert.equal(stages.length,unit.lessons.length)
    assert.deepEqual(new Set(stages.map(s=>s.queue[0].concept)),new Set(unit.lessons.map(l=>l.concept)))
  }
})

test('concepts use separate spaced review dates and respect opt-out',()=>{
  const concepts={}
  context.scheduleConcept(concepts,'short-answers',true,1)
  context.scheduleConcept(concepts,'short-answers',true,2)
  assert.equal(concepts['short-answers'].due,5)
  context.scheduleConcept(concepts,'short-answers',false,3)
  assert.equal(concepts['short-answers'].due,4)
  assert.equal(Object.keys(context.loadProgress({tracking:false,concepts}).concepts).length,0)
})

test('a later unit reuses familiar words and honours earlier grammar prerequisites',()=>{
  const definitions=new Map(manifests)
  const bank=new Map(lessonBank)
  const dictionary={...lexicon}
  const rules={...grammar}
  const unit={id:roadmap[units.length].id,lessons:[]}
  definitions.set(unit.id,unit)
  for(const [i,suffix] of ['a','b','c'].entries()){
    const id='test-'+suffix
    const concept='concept-'+suffix
    rules[concept]={title:concept,requires:[i?unit.lessons[i-1].concept:'meeting']}
    unit.lessons.push({id,concept,typingBudget:10})
    const phrases=[]
    for(const prefix of ['aa','bb','cc','dd','ee']){
      const word=prefix+suffix
      dictionary[word]={band:'topic',difficulty:2,senses:{example:id}}
      phrases.push({tagalog:'Ito ang '+word+' ko.',focus:word,english:'This is my '+word+'.',
        tagalogHints:['this','marks the topic','example','my'],englishHints:['ito','is','ko',word],alternatives:[]})
    }
    bank.set(id,{id,phrases,examples:phrases.slice(0,2).map(p=>p.tagalog)})
  }
  const compile=()=>context.compileCurriculum(roadmap,definitions,bank,dictionary,rules)
  const second=compile().units.at(-1)
  assert.equal(second.lessons[0].familiarRatio,0.75)
  assert.equal(second.lessons[0].prerequisites[0],'see-you-again')
  for(const phrase of bank.get('test-a').phrases){
    phrase.tagalog=phrase.focus+'.'
    phrase.tagalogHints=['example']
  }
  assert.throws(compile,/70% familiar/)
})

test('each published unit follows the previous assessment and unlocks its first lesson',()=>{
  const done=[], reviews=[], mastery={}
  for (const [i,unit] of units.entries()) {
    const path=()=>context.coursePath(done,reviews,mastery).filter(step=>step.unitId===unit.id)
    assert.equal(path()[0].locked,false)
    if(units[i+1])assert.ok(context.coursePath(done,reviews,mastery).find(s=>s.unitId===units[i+1].id).locked)
    for(const step of path()){
      const current=path().find(s=>s.id===step.id)
      assert.equal(current.locked,false,step.id)
      if(step.end)reviews.push(step.id)
      else if(step.assessment)mastery[unit.id]={score:step.size,total:step.size}
      else done.push(step.id)
    }
  }
})

test('cross-unit reviews always mix earlier work with two current sentences',()=>{
  for(const step of context.coursePath([]).filter(s=>s.end&&s.unitId!==units[0].id)){
    const prior=lessons.slice(0,step.end)
    const learned=new Set(vocabulary(prior.flatMap(lessonItems)).keys())
    for(const scores of [{},{ka:8,ako:6,ko:4,ang:4,ng:4,ba:4}]){
      for(let trial=0;trial<10;trial++){
        const stages=context.reviewRounds(prior,scores,learned)
        const full=stages.filter(s=>!s.gap&&s.queue[0].pair[0].includes(' '))
        assert.equal(stages.length,12)
        assert.equal(full.length,3)
        assert.equal(full.filter(s=>s.queue[0].unitId===step.unitId).length,2)
        assert.equal(new Set(stages.map(s=>s.queue[0].meaning)).size,12)
      }
    }
  }
})

function uniquePlan(stages){
  const used=context.reservation()
  for(const item of stages.flatMap(context.promptsFor)){
    assert.ok(used.take(item),'Repeated translation or accepted variant: '+item.pair[0])
  }
}

test('lessons keep their typing budget, reserve distractors and recycle earlier content',()=>{
  const known=new Set()
  for(const [index,lesson] of lessons.entries()){
    const stages=context.learningPath(lessonItems(lesson),known,index)
    uniquePlan(stages)
    const tasks=stages.flatMap(stage=>stage.queue||[])
    assert.equal(tasks.length,lesson.typingBudget,lesson.id)
    assert.ok(tasks.every(item=>!item.assessment))
    if(lesson.unitId!==units[0].id){
      assert.ok(lesson.familiarRatio>=0.7)
      const transfer=tasks.filter(item=>item.lessonId!==lesson.id||item.concepts.length>1)
      assert.ok(transfer.length>=Math.ceil(tasks.length/4))
      const older=new Set()
      const sources=new Set()
      for(const word of tasks.flatMap(context.contentWords)){
        const source=units.find(u=>u.lessons.some(l=>l.newSenses.some(k=>k.startsWith(word+'|'))))
        if(source.id!==lesson.unitId){older.add(word);sources.add(source.id)}
      }
      assert.ok(older.size>=3)
      assert.ok(sources.size>=Math.min(2,units.findIndex(u=>u.id===lesson.unitId)))
    }
    for(const key of lesson.newSenses)known.add(key)
  }
})

test('matching uses five distinct known pairs on first visits and replays',()=>{
  const known=new Set()
  for (const [index,lesson] of lessons.entries()){
    const items=lessonItems(lesson)
    for(let visit=0;visit<2;visit++){
      const stages=context.learningPath(items,known,index)
      let matches=0
      for(const stage of stages){
        if(stage.intro)stage.intro.forEach(entry=>known.add(entry.key))
        if(stage.activity!=='match')continue
        matches++
        assert.equal(stage.entries.length,5)
        assert.equal(new Set(stage.entries.map(e=>context.normalize(e.word))).size,5)
        assert.equal(new Set(stage.entries.map(e=>context.normalize(choiceLabel(e.meaning)))).size,5)
        assert.ok(stage.entries.every(e=>known.has(e.key)))
      }
      assert.ok(matches>0)
    }
  }
})

test('the published bank matches its source and uses only available senses and concepts',()=>{
  require('node:child_process').execFileSync(process.execPath,['tools/build-bank.cjs','--check'],{cwd:root})
  const rows=vm.runInContext('sentenceBank',context)
  const known=new Set(),concepts=new Set()
  for(const lesson of lessons){
    lesson.newSenses.forEach(key=>known.add(key))
    concepts.add(lesson.concept)
    for(const row of rows.filter(r=>r.id===lesson.id)){
      const tokens=row.tl.toLowerCase().match(/\p{L}+/gu)
      assert.equal(tokens.length,row.senses.length,row.tl)
      assert.equal(row.en.match(/\p{L}+(?:’\p{L}+)*/gu).length,row.eh.length,row.en)
      assert.ok(tokens.every((w,i)=>known.has(w+'|'+row.senses[i])),row.tl)
      assert.ok(row.concepts.every(key=>concepts.has(key)),row.tl)
    }
  }
})

test('personalized replays, mixed practice and checks reserve every translation',()=>{
  const catalog=vm.runInContext('catalog',context)
  const known=new Set(lessons.flatMap(l=>l.newSenses))
  const profile={weakness:{ang:99,ko:80},schedule:{ako:{due:0}},recent:[]}
  for(const [index,lesson] of lessons.entries()){
    const plan=context.learningPath(lessonItems(lesson),known,index,profile)
    uniquePlan(plan)
    assert.equal(plan.filter(s=>s.queue).length,lesson.typingBudget,lesson.id)
    profile.recent=context.collectHistory(plan)
  }
  for(const unit of units)uniquePlan(context.masteryRounds(unit))
  for(let trial=0;trial<10;trial++){
    const sample=context.practiceSample(catalog.filter(i=>!i.assessment),profile.schedule,{},profile.weakness,profile.recent)
    assert.equal(sample.length,8)
    uniquePlan(context.learningPath(sample,known,-1))
    uniquePlan(context.reviewRounds(lessons,profile.weakness,known,profile.schedule,{},profile.recent))
  }
})

test('three parts move from understanding to guided and independent production',()=>{
  let progress=loadProgress()
  for(const [index,lesson] of lessons.entries()){
    for(let part=0;part<3;part++){
      const known=new Set(progress.learned)
      const stages=context.planPart(index,part,known,progress)
      uniquePlan(stages)
      for(const stage of stages){
        for(const entry of stage.intro||[])known.add(entry.key)
        for(const item of context.promptsFor(stage)){
          assert.ok(item.keys.every(k=>known.has(k)),item.pair[0])
          assert.ok(!item.assessment)
        }
        if(stage.activity==='match')assert.equal(stage.entries.length,5)
      }
      const typed=stages.filter(s=>s.queue)
      if(part===0){
        assert.ok(stages.some(s=>s.activity==='english'),lesson.id)
        assert.ok(stages.some(s=>s.activity==='match'))
        assert.ok(stages.every(s=>s.intro||['match','english'].includes(s.activity)))
        assert.ok(lesson.newSenses.every(k=>known.has(k)))
      }else if(part===1){
        assert.ok(typed.some(s=>s.gap),lesson.id)
        assert.ok(typed.every(s=>s.gap||s.queue[0].tokens.length===1))
      }else{
        assert.ok(typed.length>=Math.floor(lesson.typingBudget/2))
        assert.ok(stages.every(s=>s.queue&&!s.gap))
        assert.ok(lesson.examples.every(t=>typed.some(s=>s.queue[0].pair[0]===t)))
      }
      progress.learned=[...known]
      context.finishPart(progress,lesson,part)
      progress=loadProgress(JSON.parse(JSON.stringify(progress)))
      assert.equal(context.completedParts(progress,lesson.id),part+1)
      assert.equal(progress.done.includes(lesson.id),part===2)
    }
  }
})

test('replays preserve old completions and partial lessons keep reviews locked',()=>{
  const [a,b,c]=lessons
  const p=loadProgress({courseVersion:5,done:[a.id,b.id]})
  const locked=()=>context.coursePath(p.done).find(step=>step.end===3).locked
  context.finishPart(p,a,0)
  assert.equal(context.completedParts(p,a.id),3)
  for(const part of [2,0,0,1]){
    context.finishPart(p,c,part)
    assert.ok(locked())
  }
  context.finishPart(p,c,2)
  assert.equal(locked(),false)
})

test('sentence builders add two distinct familiar words outside every accepted answer',()=>{
  const known=new Set()
  for(const [index,lesson] of lessons.entries()){
    lesson.newSenses.forEach(key=>known.add(key))
    const familiar=new Set([...known].map(key=>key.split('|')[0]))
    const stages=context.planPart(index,1,known)
    for(const {item,extras} of stages.filter(s=>s.activity==='build')){
      const answers=[item.pair[0],...item.alternatives].flatMap(t=>context.normalize(t).split(' '))
      assert.equal(new Set(extras.map(context.normalize)).size,2)
      for(const word of extras){
        assert.ok(familiar.has(context.normalize(word)))
        assert.ok(!answers.includes(context.normalize(word)))
      }
    }
  }
})

test('origin questions accept optional ba with and without a name',()=>{
  const items=vm.runInContext("catalog.filter(i=>i.lessonId==='origins')",context)
  const pool=vocabulary(lessons.slice(0,6).flatMap(lessonItems))
  for(const name of ['',', Ana']){
    const item=items.find(i=>i.pair[0]==='Taga-saan ka'+name+'?')
    const accepted=[item.pair[0],...item.alternatives]
    const stage=context.buildStage(item,pool)
    assert.ok(stage.optional.includes('ba'))
    assert.ok(!stage.extras.map(context.normalize).includes('ba'))
    for(const particle of ['',' ba']){
      const answer='Taga-saan ka'+particle+name
      assert.equal(context.matchAnswer(answer,accepted).edits.size,0)
      assert.ok(accepted.some(text=>context.normalize(text)===context.normalize(answer)))
    }
    assert.equal(context.matchAnswer('Taga-saan ba ka'+name,accepted),null)
  }
})

test('early checks cover every objective twice with distinct translations',()=>{
  for(const unit of units){
    for(let i=0;i<20;i++){
      const stages=context.challengeRounds(unit)
      uniquePlan(stages)
      assert.equal(stages.length,unit.lessons.length*2)
      for(const lesson of unit.lessons){
        assert.equal(stages.filter(s=>!s.gap&&s.queue[0].concept===lesson.concept).length,2)
      }
    }
  }
})

test('testing out preserves partial progress on failure and unlocks one unit at a time',()=>{
  let progress=loadProgress({courseVersion:5,parts:{hello:2},tracking:false})
  const path=()=>context.coursePath(progress.done,progress.reviews,progress.mastery)
  for(const [index,unit] of units.entries()){
    const check=()=>path().find(s=>s.unitId===unit.id&&s.assessment)
    assert.ok(check().challenge&&!check().locked)
    assert.ok(path().filter(s=>s.assessment&&s.unitId!==unit.id&&!progress.mastery[s.unitId]).every(s=>s.locked))
    const allowed=index===0?2:1
    const keys=unit.lessons.map(l=>l.concept)
    const snapshot=JSON.stringify(progress)
    for(const errors of [keys.slice(0,allowed+1),[keys[0],keys[0]]]){
      assert.equal(context.finishChallenge(progress,unit,errors).passed,false)
      assert.equal(JSON.stringify(progress),snapshot)
    }
    assert.ok(context.finishChallenge(progress,unit,keys.slice(0,allowed)).passed)
    progress=loadProgress(JSON.parse(JSON.stringify(progress)))
    assert.equal(check().challenge,false)
    assert.ok(unit.lessons.every(l=>progress.done.includes(l.id)&&!progress.parts[l.id]))
    assert.ok(unit.lessons.flatMap(l=>l.newSenses).every(key=>progress.learned.includes(key)))
    assert.ok(path().filter(s=>s.unitId===unit.id&&s.end).every(s=>progress.reviews.includes(s.id)&&!s.locked))
    if(units[index+1])assert.equal(path().find(s=>s.unitId===units[index+1].id).locked,false)
  }
})
