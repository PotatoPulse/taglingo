initializeCurriculum()

// Version 2 saved positions. Preserve this historical order when editing the course.
const legacyIds = ["hello","yes-no","how-are-you","time-of-day","names","origins","polite-thanks","polite-replies","hunger","at-the-table","parents","family","goodbye","see-you-again"]
function loadProgress(previous = {}) {
  const progress = { parts: {}, tracking: true, recent: [], schedule: {}, weakness: {}, mastery: {}, concepts: {}, reviews: [], done: [], studied: [], xp: 0, days: [], ...previous }
  if (!progress.courseVersion) {
    progress.done = progress.done.flatMap(i => [2 + i * 2, 3 + i * 2])
  }
  for (const key of ['done', 'studied']) {
    const ids = progress[key].map(value => typeof value === 'number' ? legacyIds[value] : value)
    progress[key] = [...new Set(ids.filter(id => lessons.some(lesson => lesson.id === id)))]
  }
  // Version 3 tracked whole lessons. Only their original two phrases were taught.
  if (!progress.learned) {
    const original = lessons.filter(l => progress.studied.includes(l.id))
      .flatMap(l => lessonItems(l).filter(item=>originalPrompts[l.id]?.includes(item.pair[0])))
    progress.learned = [...vocabulary(original).keys()].filter(key => key !== 'palagi|always')
  }
  delete progress.studied
  if (!progress.tracking) { progress.recent = []; progress.weakness = {}; progress.schedule = {}; progress.concepts = {} }
  progress.courseVersion = 5
  return progress
}

const partNames = ['Understand', 'Practise', 'Translate']
function completedParts(progress,id){
  if(progress.done.includes(id))return 3
  const count=progress.parts[id]
  return count===1||count===2 ? count : 0
}
function finishPart(progress,lesson,part){
  if(part!==completedParts(progress,lesson.id)||part>=3)return
  if(part===2){
    progress.done.push(lesson.id)
    delete progress.parts[lesson.id]
  }else progress.parts[lesson.id]=part+1
}
