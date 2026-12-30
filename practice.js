function shuffle(items){
 const a=items.slice()
 for(let i=a.length-1;i>0;i--){
 const j=Math.floor(Math.random()*(i+1))
 ;[a[i],a[j]]=[a[j],a[i]]
 }
 return a
}
function normalize(text){
 return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u0302]/g,'')
  .normalize('NFC').replace(/[.!?,…“”"’']/g,'').replace(/[-–—\s]+/g,' ').trim()
}
function exercise(pair,word){
 const [sentence,meaning]=pair
 const at=[...sentence.matchAll(/\p{L}+/gu)].find(match=>match[0]===word).index
 return {pair,word,meaning,before:sentence.slice(0,at),after:sentence.slice(at+word.length)}
}
// A familiar spelling can have a new meaning, as with ko (I / my).
function vocabulary(items){
 const entries=new Map()
 for(const {pair:[text]} of items){
  const meanings=glosses[text]
  text.match(/\p{L}+/gu).forEach((word,i)=>{
   const meaning=meanings[i]
   const key=word.toLowerCase()+'|'+meaning
   entries.set(key,{word,meaning,key})
  })
 }
 return entries
}
function explain({word,meaning}){
 const term=`<strong lang="tl">${word}</strong>`
 const notes={
  'he or she':'Use <strong>siya</strong> for either “he” or “she”.',
  'marks a question':`Use ${term} to turn a statement into a question.`,
  'hello':`Say ${term} to greet someone.`,
  'thank you':`Say ${term} to thank someone.`,
  'how are':`Use ${term} to ask how someone is doing.`,
  'you':`Use ${term} for “you” when talking to one person.`,
  'I':`${term} means “I” here.`,
  'softens the reply':`${term} makes your reply sound softer.`,
  'good (maganda + linker)':`${term} means “good” in a greeting.`,
  'marks a person’s name':`Put ${term} before a person’s name.`,
  'Ana (name)':`${term} is a person’s name.`,
  'marks the topic':`${term} points to what you’re talking about.`,
  'from':`Use ${term}- to say where someone is from.`,
  'shows respect':`Add ${term} to sound polite.`,
  'anything (together, “you’re welcome”)':`${term} means “anything” in this polite reply.`,
  'I (with gusto)':`With gusto, ${term} means “I”.`,
  'marks what is wanted':`Put ${term} before the thing you want.`,
  'links “until” to “next time”':`${term} connects the two parts of this goodbye.`
 }
 return notes[meaning]||`${term} means “${meaning}”.`
}
// Keep the choices in English so distractors never introduce unstudied Tagalog.
const choiceGroups=[
 ['bag','book','key','phone','pencil'],
 ['that near you','that over there','this near me'],
 ['table','chair','door','window'],
 ['located at','far from','underneath'],
 ['house','kitchen','room','school'],
 ['where is','who is','what is'],
 ['glass','plate','spoon','fork'],
 ['red','blue','white','black','green'],
 ['mango','banana','apple','tomato'],
 ['sweet','sour','bitter'],
 ['plural marker','marks a named owner','marks a question'],
 ['dog','cat','bird','fish','rabbit','chicken','horse','pig'],
 ['friend','teacher','neighbour','doctor'],
 ['we excluding you','we including you','you plural','they'],
 ['here','there','everywhere'],
 ['our excluding you','our including you','their'],
 ['toy','vehicle','bicycle'],
 ['has or have','needs','likes'],
 ['there is no','there is or are','there used to be'],
 ['at or in a place','from a place','far from a place'],
 ['egg','cheese','salt','sugar','butter','uncooked rice'],
 ['how many','how much','how long'],
 ['one','two','three','four','five','six','seven','eight','nine','ten'],
 ['one before a noun','two before a noun','three before a noun','five before a noun','ten before a noun','twenty before a noun'],
 ['links a number to a noun','marks possession','marks a question'],
 ['bottle','kilogram','bag for goods','cup'],
 ['of after a measure','and between items','from before a place'],
 ['peso','dollar','euro'],
 ['inexpensive before a noun','expensive before a noun','large before a noun'],
 ['expensive','inexpensive','free of charge'],
 ['payment','change after paying','money','coins','receipt'],
 ['everything','nothing','something'],

 ['correct','wrong','unsure'],
 ['happy','sad','angry'],
 ['day','month','year'],
 ['country','town','city'],
 ['again','also','only','now','for now'],
 ['many','few','none'],
 ['okay','really','maybe'],
 ['allowed','forbidden','required'],
 ['marks a question','shows respect','marks the topic'],
 ['a moment','an hour','a week'],
 ['full after eating','hungry','thirsty'],
 ['eating','drinking','leaving','sleeping'],
 ['grandmother','grandfather','child','cousin','older sister','older brother'],
 ['safe','lost','late'],
 ['on','under','behind'],
 ['trip','meal','meeting'],
 ['always','sometimes','never'],['later','now','yesterday'],
 ['hello','thank you','goodbye','sorry, excuse me','take care'],
 ['yes','no','maybe'],
 ['yes (respectful)','no (respectful)','thank you (respectful)'],
 ['how are','where are','who are'],
 ['you','I','we (including you)','they'],
 ['my','your','our'],
 ['fine, well','hungry','thirsty','tired'],
 ['morning','evening, night','afternoon'],
 ['good (maganda + linker)','happy','long'],
 ['marks a person’s name','marks the topic','shows respect','softens the reply','marks what is wanted','links “until” to “next time”'],
 ['Ana (name)','a city','a country'],
 ['Manila','Cebu','Davao'],
 ['what','where','when','why'],
 ['name','address','age'],
 ['from','until','near'],
 ['no, none','some','all'],
 ['anything (together, “you’re welcome”)','someone','nowhere'],
 ['want','love','need','meet, see each other'],
 ['water','cooked rice','milk','bread'],
 ['delicious','salty','sweet'],
 ['mother','father','sibling','family'],
 ['this','that','those'],
 ['tomorrow','yesterday','today','again, next time']
]
function quizOptions(entry){
 const {word,meaning}=entry
 let question='Choose the meaning'
 let answer=meaning
 if(meaning==='there is or are'||meaning==='there is no')question='When describing what is in a room, this means…'
 if(meaning==='expensive')question='When describing a price, this means…'
 if(meaning==='love')question='When talking about family, this means…'
 if(meaning==='of after a measure')question='What does this word mean in “baso ng tubig”?'
 if(meaning==='links a number to a noun')question='What does this word do in “apat na itlog”?'
 if(meaning==='at or in a place')question='What does this mean in “sa kusina”?'
 if(word.toLowerCase()==='ko'){
  question=meaning==='my'?'After a noun, ko means…':'When saying what you want or love, ko means…'
  answer=meaning==='my'?'my':'I'
 }
 if(meaning==='you (with gusto)')return {question:'With gusto, mo means…',answer:'you',choices:shuffle(['I','you','they'])}
 if(meaning==='he or she'){
  return {question,answer:'he or she',choices:shuffle(['he or she','we','you'])}
 }
 if(meaning==='how are')question='When asking about someone’s day, this means…'
 const group=choiceGroups.find(group=>group.includes(answer))
 const choices=shuffle([answer,...shuffle(group.filter(option=>option!==answer)).slice(0,2)])
 return {question,answer,choices}
}
function choiceLabel(text){
 return ({
  'good (maganda + linker)':'good',
  'anything (together, “you’re welcome”)':'anything',
  'Ana (name)':'a person’s name'
 })[text]||text
}

function lessonItems(lesson) {
 return lesson.phrases.map(phrase => ({
  ...exercise([phrase.tagalog, phrase.english], phrase.focus),
  unitId: lesson.unitId,
  lessonId: lesson.id,
  concept: lesson.examples.includes(phrase.tagalog) ? lesson.concept : null,
  alternatives: phrase.alternatives
 }))
}
// Return a range in the correct spelling. A zero-width range marks an extra letter.
function singleEdit(typed, expected) {
  if (Math.abs(typed.length - expected.length) > 1) return null
  let at = 0
  while (at < expected.length && typed[at] === expected[at]) at++
  if (typed.length === expected.length) {
    if (typed.slice(at + 1) === expected.slice(at + 1)) return { at, size: 1 }
    if (typed[at] === expected[at + 1] && typed[at + 1] === expected[at] &&
        typed.slice(at + 2) === expected.slice(at + 2)) return { at, size: 2 }
  } else if (typed.length < expected.length) {
    if (typed.slice(at) === expected.slice(at + 1)) return { at, size: 1 }
  } else if (typed.slice(at + 1) === expected.slice(at)) {
    return { at, size: 0 }
  }
  return null
}

// Exact accepted variants win. A different known word is a vocabulary error.
const knownSpellings = new Set(courseWords)
for (const lesson of lessons) {
  for (const phrase of lesson.phrases) {
    for (const variant of phrase.alternatives) {
      normalize(variant).split(' ').forEach(word => knownSpellings.add(word))
    }
  }
}
// Common confusable words that may not yet appear in the course.
const commonWords = [
  'ako ikaw kami tayo sila kayo niya nila natin namin ninyo akin iyo',
  'ang mga may sa na nang ng ba pa nga lang din rin kung ay at o',
  'ito iyan iyon doon dito hindi oo sana naman muna pala bukas kahapon gabi',
  'noon araw ngayon wala isa dalawa bata bahay nasa kasama kaya pero para dahil',
  'pera tala tao aso anak kuya ate ina ama papa mama masama ilan saan sino ano',
  'paano bakit alin kailan gaano magandang maganda tama sama bago basa baka',
  'mahal lahat lagi salita babae lalaki'
]
commonWords.join(' ').split(' ').forEach(word => knownSpellings.add(word))

function matchAnswer(answer, accepted) {
  const input = normalize(answer)
  if (!input) return null
  const typed = input.split(' ')
  let best = null
  for (const text of accepted) {
    const expected = normalize(text).split(' ')
    if (typed.length !== expected.length) continue
    const edits = new Map()
    let valid = true
    for (let i = 0; i < expected.length; i++) {
      if (typed[i] === expected[i]) continue
      if (knownSpellings.has(typed[i])) { valid = false; break }
      const edit = singleEdit(typed[i], expected[i])
      if (!edit) {
        valid = false
        break
      }
      edits.set(i, edit)
    }
    if (valid && (!best || edits.size < best.edits.size)) best = { text, edits }
    if (best?.edits.size === 0) break
  }
  return best
}
