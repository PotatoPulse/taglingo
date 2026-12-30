// Order, communicative goal, and grammar focus for each planned unit.
// Only units with registered content appear in the playable course.
const roadmap = [
  ['first-steps', 'First steps', 'Exchange greetings and introduce yourself', 'Short replies, pronouns and simple statements'],
  ['objects', 'Everyday objects', 'Find belongings and describe objects and fruit', 'Ito, iyan, iyon and possession'],
  ['relationships', 'People and relationships', 'Talk about people, animals and food at home', 'Mga, group pronouns, may and walang'],
  ['shopping', 'Numbers and shopping', 'Ask for quantities, check prices and pay', 'Numbers, counters and linkers'],
  ['routines', 'Daily routines', 'Talk about actions in progress', 'Actor voice and ongoing aspect'],
  ['food', 'Eating out', 'Order a meal and decline an offer', 'Requests, hindi and wala'],
  ['directions', 'Getting around', 'Ask for directions and describe a route', 'Location and direction with sa'],
  ['plans', 'Making plans', 'Arrange a day and time to meet', 'Contemplated aspect'],
  ['memories', 'Yesterday and memories', 'Describe a past event', 'Completed aspect'],
  ['descriptions', 'Describing the world', 'Compare places and preferences', 'Mas, kaysa and adjective linkers'],
  ['conversations', 'Longer conversations', 'Connect ideas and give reasons', 'Conjunctions and linked clauses'],
  ['voice', 'Beyond the basics', 'Describe the same event from different perspectives', 'Contrasting actor and object voice']
].map(([id,title,goal,focus],i)=>({
  id, title, goal, focus, number:i+1,
  level:i<4?'Beginner':i<9?'Elementary':'Intermediate'
}))
