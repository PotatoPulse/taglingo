const manifests = new Map()
const lessonBank = new Map()
const units = []
const lessons = []
const courseWords = new Set()
const glosses = Object.create(null)

function registerUnit(unit) {
  if (manifests.has(unit.id)) throw new Error('Duplicate unit: ' + unit.id)
  manifests.set(unit.id, unit)
}

function registerLesson(lesson) {
  if (lessonBank.has(lesson.id)) throw new Error('Duplicate lesson: ' + lesson.id)
  lessonBank.set(lesson.id,lesson)
}

// Compile in roadmap order, independently of the order of the content scripts.
function compileCurriculum(outline, definitions, bank, dictionary, concepts) {
  const result = []
  const seen = new Set()
  const taught = new Map()
  const used = new Set()
  const senses = new Set()
  const hints = Object.create(null)
  const check = (condition,message) => {
    if (!condition) throw new Error(message)
  }
  check(new Set(outline.map(unit=>unit.id)).size===outline.length,'Duplicate roadmap unit')
  for (const [position,plan] of outline.entries()) {
    const unit = definitions.get(plan.id)
    if (!unit) continue
    check(position===result.length,'Missing prerequisite unit before '+plan.id)
    check(unit.lessons.length>=3,plan.id+' needs at least three lessons')
    const content = []
    for (const {id,concept,typingBudget} of unit.lessons) {
      check(Number.isInteger(typingBudget)&&typingBudget>0,id+': missing or invalid typing budget')
      const lesson = bank.get(id)
      const rule = concepts[concept]
      check(lesson && !used.has(id),'Missing or duplicate lesson: '+id)
      check(rule && !taught.has(concept),id+': missing or repeated primary concept '+concept)
      for (const prerequisite of rule.requires) {
        check(taught.has(prerequisite),id+': teach '+prerequisite+' first')
      }
      const before = seen.size
      const newWords = new Set()
      const newSenses = []
      let familiar = 0, tokens = 0
      for (const phrase of lesson.phrases) {
        const words = phrase.tagalog.toLowerCase().match(/\p{L}+/gu)
        check(words.includes(phrase.focus.toLowerCase()),id+': missing focus '+phrase.focus)
        for (const language of ['tagalog','english']) {
          const text = phrase[language]
          const labels = phrase[language+'Hints']
          check(text.match(/\p{L}+(?:’\p{L}+)*/gu).length===labels.length,id+': hint count for '+text)
          check(!hints[text] || JSON.stringify(hints[text])===JSON.stringify(labels),id+': conflicting hints for '+text)
          hints[text]=labels
        }
        words.forEach((word,index)=>{
          const entry = dictionary[word]
          const meaning = phrase.tagalogHints[index]
          const source = entry?.senses[meaning]
          check(source,id+': unknown word or meaning '+word+' / '+meaning)
          const key = word+'|'+meaning
          check(source===id || senses.has(key),id+': premature '+key+' from '+source)
          if (!senses.has(key)) newSenses.push(key)
          senses.add(key)
          tokens++
          if (seen.has(word)) familiar++
          else newWords.add(word)
        })
      }
      check(newWords.size>=5 && newWords.size<=10,id+': expected 5–10 new words, found '+newWords.size)
      const ratio = familiar/tokens
      if (position>0) check(ratio>=0.7,id+': fewer than 70% familiar word occurrences')
      check(lesson.examples.length===2 && lesson.examples.every(text=>lesson.phrases.some(p=>p.tagalog===text)),id+': invalid pattern examples')
      newWords.forEach(word=>seen.add(word))
      content.push({
        ...lesson,unitId:plan.id,concept,typingBudget,objective:rule.title,
        prerequisites:rule.requires.map(key=>taught.get(key)),
        pattern:rule.tip ? {tip:rule.tip,examples:lesson.examples} : null,
        newWordCount:seen.size-before,newSenses,familiarRatio:ratio
      })
      taught.set(concept,id)
      used.add(id)
    }
    result.push({...plan,description:unit.description,lessons:content})
  }
  check(result.length===definitions.size,'Unmapped unit')
  check(used.size===bank.size,'Lesson loaded outside a unit')
  for(const [word,entry] of Object.entries(dictionary)){
    check(['core','common','topic','name'].includes(entry.band) && [1,2,3].includes(entry.difficulty),'Invalid vocabulary metadata: '+word)
    for(const [meaning,source] of Object.entries(entry.senses)){
      check(!used.has(source)||senses.has(word+'|'+meaning),'Unused sense: '+word+' in '+source)
    }
  }
  return {units:result,words:seen,hints}
}

function initializeCurriculum(){
  const compiled=compileCurriculum(roadmap,manifests,lessonBank,lexicon,grammar)
  units.push(...compiled.units)
  lessons.push(...units.flatMap(unit=>unit.lessons))
  for(const word of compiled.words)courseWords.add(word)
  Object.assign(glosses,compiled.hints)
}
