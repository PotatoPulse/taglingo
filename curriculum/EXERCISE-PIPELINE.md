# Exercise variety and cumulative learning

**Design guide for current and future units**

A learner should meet the same idea in different sentences. After learning *nasa*, they might locate a book, find a pet in a later unit, then locate money during a shopping lesson. Moving a blank through one sentence does little to test whether that knowledge transfers.

## Evidence and limits

Duolingo describes [planning concepts, writing sentences, turning them into exercises and personalizing selection](https://blog.duolingo.com/how-duolingo-experts-work-with-ai/). It mixes material and exercise formats, and brings older words into regular lessons. Its [spacing guidance](https://blog.duolingo.com/spaced-repetition-for-learning/) combines time and accuracy for words and grammar. Its [cognitive load guidance](https://blog.duolingo.com/why-can-learning-feel-overwhelming/) limits unfamiliar material in each sentence.

The uniqueness rule and numerical targets are Taglingo design choices. Duolingo’s public guidance describes variety without guaranteeing unique sentences.

## Implementation across Units 1–4

The 32 lessons have 202 core records and 1,042 additional candidates. Each lesson has three separately saved parts. The manifest’s `typingBudget` sizes the candidate plan. Guided and independent practice each take the core examples plus roughly half of the extra prompts. A partial saved vocabulary can limit the available pool.

### Three parts per lesson

| Part | Learner action | Example |
|---|---|---|
| 1 · Understand | Read Tagalog, choose English meanings and match five pairs. Introduce new senses with quizzes. | Choose the meaning of *Ito ang libro ko.* |
| 2 · Practise | Retrieve one word at a time and assemble sentences from tiles. | Complete *Ito ang ___ ko.* |
| 3 · Translate | Read English and type the complete Tagalog answer. | Translate “This is my book.” |

Each part is one session. Reserve sentences within that session. Core examples can return across parts as support decreases. Rotate extra examples and keep both primary grammar examples in the final part. Standalone vocabulary is appropriate when the learner has too few words for sentences.

On the regular path, the third part marks the lesson complete for prerequisites, scheduled reviews and unit checks. Save partial progress independently of weak-word tracking. Preserve completed lessons from earlier saves and allow any part to be replayed.

Use the [unit blueprint](BLUEPRINT.md) to plan progression. Use this guide to decide how learners practise it. The rules below are design targets. The release checks at the end describe what is enforced today.

## Design rules

### 1. Start with a coverage plan

For each lesson, list its primary objective, 5–10 new forms, meanings, prerequisites, older vocabulary to bring back, and two earlier structures. Mark common words to keep active. Keep the existing 70% familiar occurrence minimum in Units 2 onward. Track distinct content words separately from particles, pronouns and names.

- Introduce at most two new meanings at once. Give each a meaningful use before introducing more. Keep the first two lessons simple, with standalone words and five-pair matching.
- From Unit 2, reserve at least a quarter of regular sentence prompts for a previous structure used with a different noun, person, quantity or context. Carry at least three distinct earlier content words through each lesson, from at least two prior units once available.
- Give priority vocabulary a return in a later lesson and another in a later unit. Record planned future returns for the last published unit. Report gaps without treating planned content as completed practice.

### 2. Author a reusable sentence bank

Keep each approved sentence in one place. Give it a stable ID, both texts, accepted alternatives, word senses, prerequisites, primary and secondary grammar tags, targetable words, allowed formats, difficulty and a sentence family. A family groups near-identical frames such as “My bag is red” and “My book is red.”

Start with hand-authored examples. For productive frames, expand only curated combinations offline. Check marker choice, animacy, pronouns, linkers, word order, natural meaning and accepted translations before publishing. Avoid a blind cross-product. For example, *dalawang itlog* and *apat na itlog* require different linker forms. The browser only selects approved records. No runtime AI, server or paid service is necessary.

### 3. Plan the whole session before showing question one

1. Filter to known senses and structures plus the current teaching targets. Keep future lesson content out. Recheck eligibility at the point each prompt will appear.
2. Reserve slots for the new objective, typed recall, earlier concepts, weak or due vocabulary, and a small random sample. Use the same slot budget for learners with tracking off. Let one sentence fulfil multiple coverage goals.
3. Pick a sentence and one format together. Reserve its ID, normalized Tagalog, normalized English and equivalent-answer group across the session. Changing direction, punctuation, capitalization, blank position or exercise type does not make it new. Reserve full-sentence distractors too, so they cannot reveal a later answer.
4. Prefer different sentence families and formats on adjacent turns. Avoid more than two consecutive uses of one format where practical. Permit one deliberate contrast pair when a single change teaches a distinction. Keep typing the majority.
5. Check the finished plan. When conflicts leave too few examples, expand the bank before publishing. A release must have enough material to fill the plan without duplicates. Do not silently repeat a sentence or introduce an untaught word to reach a quota.

**Exceptions.** A missed or revealed answer repeats immediately via Try again and occupies the same slot. Hints, corrections and optional grammar notes may refer back to the same sentence. Matching always uses five distinct introduced pairs. An isolated word can reappear in matching or as part of a sentence.

### 4. Revisit concepts over time

| Session | Selection rule |
|---|---|
| Regular lesson | Mix older vocabulary and grammar into the new topic. Keep fixed teaching targets, vary the examples. |
| Review after three lessons | Exactly 12 distinct scored prompts. Keep nine word targets and three full translations. Up to six slots prioritize weak or due material. Reserve two full translations from the current unit and one earlier when available. |
| Mixed practice | Prioritize due items, then sample earlier lessons. Use different sentences for blanks and full translations. |
| Early unit check | Two distinct full translations per objective without hints. Require 90% first-try accuracy and at least one correct per objective. Passing credits remaining lessons and reviews. |
| Regular unit assessment | One full translation per objective. Prefer reserved examples using familiar words in a fresh combination. Score the first attempt and keep retries. |

Rank by weakness, time due and time since last exposure. Track word senses separately where needed, such as *mahal* for love versus price. Credit only what was tested. A blank for *libro* does not establish mastery of every word in the sentence. When tracking is off, use curriculum coverage and random selection with session-only history. Exact sentences may return across sessions, especially for review, after other eligible examples have had priority.

### 5. Example progression

| Point on path | Learner sees | Target and reuse |
|---|---|---|
| Unit 2 · Belongings | Translate “This is my book.” | *Ito ang libro ko.* introduces the object with familiar possession. |
| Unit 2 · Around the house | *Nasa mesa ang ___ ko.* | Retrieve *libro* in a location sentence. |
| Unit 3 · Group ownership | Build “Where are their books?” | *Nasaan ang mga libro nila?* reuses the question form and noun. |
| Unit 4 · Counting | Translate “Ana has seven books.” | *Pito ang libro ni Ana.* combines counting and named ownership. |
| Later review | Translate “My cat is on the table.” | Example *Nasa mesa ang pusa ko.* combines a Unit 3 animal with Unit 2 location grammar. |

The reusable asset is the relationship between the words and structures.

## Authoring and release checks

1. Preserve existing lesson IDs. Set a positive integer `typingBudget` in the unit manifest. Write the core teaching examples in the lesson file. Register each sense and grammar prerequisite before using it.
2. Add compatible sentence frames, slots, hints and alternatives in `tools/build-bank.cjs`. Tag the family and earlier concepts. Choose a fresh assessment example in `assessmentPrompts` in `planner.js`. Unit 1 draws from core examples. Units 2–4 reserve one additional example per objective.
3. Run `node tools/build-bank.cjs` from the repository root. Ship `curriculum/sentences.js` with the static site. Run `node tools/build-bank.cjs --check` to detect stale output.
4. Run `node --test tests/course.test.cjs`. Check first visits, replays, weak profiles, mixed practice, five-pair matching, reviews, assessment coverage, known senses and typing budgets. Walk through the path in a browser and verify that an incorrect response retries the same slot.
5. Inspect the examples with a fluent speaker. Check alternate translations and word hints, especially when an identical spelling has several meanings. Review which older words return and flag useful words that still need a later context.

### What the planner guarantees and what to inspect

`planner.js` derives IDs from normalized Tagalog and reserves both languages and declared alternatives. It selects core examples first, then scores eligible extras for variety and carryover. It interleaves introductions before first use. Family spacing is a preference. Related frames can occur together when the eligible pool is small. Tracking stores up to 100 recent sentence IDs on this device. Turning it off clears them.

`review.js` reserves distinct prompts and can retry selection with full translations first. For older saves with too few recorded senses, reviews fall back to material from completed lessons. Regular lessons restrict extra examples to recorded senses and the current core vocabulary.

The tests measure carryover on generated lessons. Human review still matters for semantic equivalence, the quality of grammar tags, long-term coverage of individual words and natural phrasing. Use these checks when planning the next unit.
