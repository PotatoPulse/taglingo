# Taglingo

Open `index.html` directly or serve this folder from a static host. There is no
build step. Progress belongs to the current browser and origin.

See the [unit blueprint](curriculum/BLUEPRINT.md) for the current progression, a reusable lesson plan and the proposed sequence for Units 5–12.

Use the [exercise design guide](curriculum/EXERCISE-PIPELINE.md) when adding content. Repeat the skill in a new sentence and bring older vocabulary into the current topic.

## Course structure

- `curriculum/roadmap.js` lists twelve units in order, with a communication goal
  and a grammar focus for each one. The Learn screen separates planned units
  from units with playable content.
- `curriculum/units/01-first-steps/unit.js` orders lessons by stable ID and
  assigns one primary concept to each lesson. Each file in its `lessons/`
  directory contains one lesson, its translations, focus words and examples.
- `curriculum/grammar.js` defines objectives, prerequisite concepts and optional
  tips. Initial greetings and short replies are communication objectives. Later
  lessons contrast two examples of a pattern.
- `curriculum/vocabulary.js` assigns each spelling a difficulty and a usage band.
  Core, common, topic-specific and name are editorial categories, not measured
  corpus frequencies. Difficulty 1 means basic, 2 means more demanding and 3
  marks forms introduced as chunks before their underlying grammar is studied.
  A word's senses map contextual meanings to the lesson that introduces each.
- `curriculum/curriculum.js` validates and assembles the course at startup.
  `course.js` and `curriculum/legacy.js` handle saved progress. Preserve the
  historical IDs and prompts in those files.

## Publish a new unit

1. Copy the first unit's folder structure. Use the next roadmap ID. Give each
   lesson a globally unique, permanent ID and add it to the unit manifest.
2. Define its main concept in the grammar registry. List prerequisites using
   earlier concept IDs. Refer back to older patterns in example phrases. Choose
   two representative Tagalog examples from the lesson for tips and assessment.
3. Add vocabulary senses using the exact hints from the phrases. Use 5–10 new
   spellings per lesson. From Unit 2 onward, use familiar vocabulary for at least
   70% of Tagalog word occurrences, aiming for 70–80% on average. Familiar means
   taught in an earlier lesson. A new meaning for an old spelling still gets its
   own quiz. Introduce harder words with familiar grammar.
4. Give each phrase a focus word, a hint per word in each language, and an
   array of accepted alternative translations. Hyphenated words count as two
   parts. Quiz meanings need distractors in `practice.js`. Add special cases to
   `quizOptions` when a meaning depends on context.
5. Link the unit manifest and lesson scripts in `index.html` before `course.js`.
   Order inside the manifest determines the path. Only publish complete units.
6. Set each lesson’s `typingBudget` in the manifest. Add compatible examples in
   `tools/build-bank.cjs`, then run `node tools/build-bank.cjs` and include the
   generated `curriculum/sentences.js` with the site.
7. Run `node --test tests/course.test.cjs` with a current Node.js installation.
   Review the examples with a fluent speaker. The checks validate declared
   dependencies and content structure, not the linguistic accuracy of translations.

## Practice and assessment

Each regular lesson has three parts. **Understand** introduces Tagalog through
English choices and matching. **Practise** uses blanks and sentence building.
**Translate** asks for complete typed Tagalog answers. Progress saves after
each part. A completed lesson opens a replay menu for all three parts.
Existing completed lessons keep their status.

`planner.js` selects distinct sentences and interleaves introductions with practice.
`activities.js` renders interactive exercises. `practice.js` checks spelling. `app.js` handles UI and local storage.

`review.js` inserts a 12-question review after every three regular lessons in
a unit. Earlier units remain eligible. Reviews include nine word prompts and
three full translations. All twelve prompts are distinct. Retries reuse their original slot.

An unlocked unit offers an early check with two distinct typed translations
per lesson and no hints. Passing requires 90% correct on the first attempt
and at least one correct answer per lesson. Passing credits the unit’s lessons
and reviews and makes their vocabulary available for cumulative practice.

After all lessons and reviews, the regular check uses one full translation
per lesson objective. Scores reflect first
attempts. Correct missed answers to finish. Completion unlocks the next
published unit without a minimum score.

When tracking is on, misses and reveals add two weakness points. Successful
independent recall removes one. Words and concepts have separate schedules
of 1, 3, 7, 14, 30 and 60 days. Misses bring the next practice forward to
tomorrow. Immediate retries do not advance the schedule. Disabling tracking
clears recent sentence history, weakness scores and both schedules while preserving unit scores.
