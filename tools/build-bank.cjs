// Run from the project root. Only the reviewed frames and slot lists below
// produce sentences. The browser reads the result without a build or network.
const fs = require('node:fs')
const vm = require('node:vm')
const ctx = vm.createContext({})
for(const [,file] of fs.readFileSync('index.html','utf8').matchAll(/script src="([^"]+)/g)){
  if(file==='app.js' || file==='curriculum/sentences.js')continue
  vm.runInContext(fs.readFileSync(file,'utf8'),ctx)
  if(file==='practice.js')break
}
const {lessons,lexicon,normalize}=vm.runInContext('({lessons,lexicon,normalize})',ctx)
const ids=lessons.map(l=>l.id)
const words=text=>text.toLowerCase().match(/\p{L}+(?:’\p{L}+)*/gu)
const rows=[]
const used=new Set(lessons.flatMap(l=>l.phrases.map(p=>normalize(p.tagalog))))
const translations=new Set(lessons.flatMap(l=>l.phrases.map(p=>normalize(p.english))))
const cap=s=>s[0].toUpperCase()+s.slice(1)
const basic={change:'sukli',and:"naman",many:"maraming",she:"siya",for:"muna",always:"palagi",it:"implied",
 'i':'ako','i’m':'ako','you':'ka','your':'mo','my':'ko','is':'no separate verb','are':'no separate verb',
 'hello':'kumusta','thank':'salamat','thanks':'salamat','goodbye':'paalam','sorry':'paumanhin','yes':'oo','no':'hindi',
 'take':'ingat','care':'ingat','maybe':'siguro','correct':'tama','wrong':'mali','fine':'mabuti','happy':'masaya','tired':'pagod',
 'how':'kumusta','good':'magandang','morning':'umaga','afternoon':'hapon','evening':'gabi','day':'araw','ana':'Ana',
 'name':'pangalan','what':'ano','manila':'Maynila','from':'taga-','respectful':'po','too':'din','again':'ulit',
 'really':'talaga','only':'lang','okay':'sige','hungry':'gutom','thirsty':'uhaw','full':'busog','eating':'kumakain',
 'drinking':'umiinom','water':'tubig','milk':'gatas','bread':'tinapay','rice':'kanin','the':'ang','want':'gusto',
 'an':'no separate article','a':'no separate article','do':'ba','this':'ito','delicious':'masarap','now':'na','leaving':'aalis',
 'later':'mamaya','tomorrow':'bukas','until':'hanggang','where':'nasaan','on':'nasa','in':'nasa','at':'nasa',
 'they':'sila','have':'may','has':'may','their':'nila','ana’s':'ni Ana','these':'ito','there':'may','of':'ng','pesos':'piso'
}
for(const [word,spec] of Object.entries(lexicon)){
  for(const label of Object.keys(spec.senses))if(/^[a-z]+$/.test(label)) basic[label]??=word
}
function add(id,family,tl,en,overrides={},alternatives=[],also=[]){
  tl=cap(tl); en=cap(en)
  if(used.has(normalize(tl))||translations.has(normalize(en)))return
  const tokens=words(tl)
  const owner=ids.indexOf(id)
  if(owner<0)throw Error(id)
  const senses=tokens.map((word,i)=>{
    const entries=Object.entries(lexicon[word]?.senses||{})
    let n=0
    if(word==='kumusta'&&tokens[i+1]==='ka')n=1
    if(['ko','mo'].includes(word)&&tokens[i-1]==='gusto')n=1
    if(word==='sa' && tokens[i+1]!=='biyahe')n=2
    if(word==='ng'&&['bote','baso','kilo','tasa','supot'].includes(tokens[i-1]))n=1
    if(word==='na'&&['apat','anim','siyam'].includes(tokens[i-1]))n=1
    if(word==='mahal')n=1
    if((word==='may'||word==='walang')&&tokens.includes('sa'))n=1
    const [sense,source]=entries[n]||[]
    if(!sense || ids.indexOf(source)>owner)throw Error(tl+' / '+word+' / '+source)
    return sense
  })
  const hints={...basic,...overrides}
  if(tokens.includes('opo'))hints.yes='opo'
  if(tokens.includes('puwede'))hints.okay='puwede'
  if(tl==='Kumusta ka naman?')hints.are='part of kumusta'
  if(tokens.includes('ba')){
    if(en.startsWith('Is '))hints.is='ba (question)'
    if(en.startsWith('Are '))hints.are='ba (question)'
  }
  if(tokens.includes('sa'))Object.assign(hints,{at:'sa',on:'sa',in:'sa',the:'part of the location'})
  if(en.includes('Thank you'))hints.you='part of salamat'
  if(en.startsWith('How are'))hints.are='part of kumusta'
  const eh=words(en).map(w=>{
    if(!hints[w])throw Error(en+' / '+w)
    return hints[w]
  })
  const concepts=[id,...also].map(source=>{
    if(!ids.includes(source)||ids.indexOf(source)>owner)throw Error(source+' in '+id)
    return lessons[ids.indexOf(source)].concept
  })
  used.add(normalize(tl));translations.add(normalize(en))
  rows.push({id,family,tl,en,senses,eh,alternatives,concepts})
}
const pairList=s=>s.split(' ').map(part=>part.split(':'))
const plain=(id,family,lines,also=[])=>{
 for(const line of lines.trim().split('\n')){
  const [tl,en,...variants]=line.split('|')
  add(id,family,tl,en,{},variants,also)
 }
}

// Short, useful combinations for the first two lessons. No hidden grammar.
plain('hello','farewell',`
Salamat, ingat!|Thanks, take care!
Salamat, paalam!|Thanks, goodbye!
Paalam, ingat!|Goodbye, take care!
`)
plain('yes-no','short-reply',`
Oo, salamat.|Yes, thanks.
Hindi, salamat.|No, thanks.
Oo, tama.|Yes, correct.
Hindi, mali.|No, wrong.
Siguro, salamat.|Maybe, thanks.
`,['hello'])
plain('how-are-you','reply',`
Mabuti ako.|I’m fine.
Mabuti naman ako, salamat.|I’m fine, thanks.
Oo, mabuti naman ako.|Yes, I’m fine.
Oo, masaya ako.|Yes, I’m happy.
Oo, pagod ako.|Yes, I’m tired.
Masaya ako, salamat.|I’m happy, thanks.
Kumusta ka naman?|And how are you?
`,['yes-no'])
const times=pairList('umaga:morning gabi:evening hapon:afternoon araw:day')
for(const [time,label] of times){
 const a='Magandang '+time,b='Good '+label
 add('time-of-day','greeting',a+', kumusta ka?',b+', how are you?',{are:'part of kumusta'},[],['how-are-you'])
 add('time-of-day','greeting',a+', salamat!',b+', thanks!',{},[],['hello'])
 add('names','address',a+', Ana!',b+', Ana!',{},[],['time-of-day'])
 add('polite-thanks','polite-greeting',a+' po!',b+' (respectful)!',{},[],['time-of-day'])
}
plain('names','address',`
Kumusta ka, Ana?|How are you, Ana?
Masaya ka ba?|Are you happy?
Pagod ka ba?|Are you tired?
Pagod ka ba, Ana?|Are you tired, Ana?
Masaya ka ba, Ana?|Are you happy, Ana?
Ana ba ang pangalan mo?|Is your name Ana?
Oo, ako si Ana.|Yes, I’m Ana.
Salamat, Ana!|Thanks, Ana!
Paalam, Ana!|Goodbye, Ana!
`,['how-are-you'])
plain('origins','origin',`
Ano ang bansa mo?|What is your country?
Taga-saan ka, Ana?|Where are you from, Ana?|Taga-saan ka ba, Ana?
Taga-Maynila ka ba, Ana?|Are you from Manila, Ana?
Oo, taga-Maynila ako.|Yes, I’m from Manila.
Lungsod ba ang Maynila?|Is Manila a city?
Bansa ba ang Maynila?|Is Manila a country?
`,['names'])
plain('polite-thanks','thanks',`
Maraming salamat po!|Many thanks (respectful)!
Salamat po ulit!|Thanks again (respectful)!
Salamat din po!|Thanks too (respectful)!
Maraming salamat, Ana!|Many thanks, Ana!
Paalam po!|Goodbye (respectful)!
Ingat po!|Take care (respectful)!
Pagod din ako.|I’m tired too.

`,['hello'])
plain('polite-replies','polite-answer',`
Opo, salamat po.|Yes, thanks (respectful).
Hindi po.|No (respectful).
Tama po.|Correct (respectful).
Mali po ba?|Is it wrong (respectful)?
Sige, salamat!|Okay, thanks!
Opo, tama po.|Yes, correct (respectful).
Talaga, Ana?|Really, Ana?
Puwede ba?|Is it okay?
`,['yes-no'])
const feelings=pairList('gutom:hungry uhaw:thirsty busog:full pagod:tired masaya:happy')
for(const [tl,en] of feelings){
 add('hunger','state-question',tl+' ka ba?','Are you '+en+'?',{},[],['how-are-you'])
 if(tl!=='masaya')add('hunger','state-reply',tl+' din ako.','I’m '+en+' too.',{},[tl+' rin ako'],['polite-thanks'])
 add('hunger','state-reply','Oo, '+tl+' ako.','Yes, I’m '+en+'.',{},[],['yes-no'])
 add('parents','state-question',tl+' ba ang nanay mo?','Is your mother '+en+'?',{},[],['hunger'])
 add('groups','group-state',tl+' sila.','They are '+en+'.',{are:'no separate verb'},[],['hunger'])
 add('groups','group-question',tl+' ba kayo?','Are you all '+en+'?',{you:'kayo',all:'kayo'},[],['hunger'])
}
const drinks=pairList('tubig:water gatas:milk')
const staples=pairList('tinapay:bread kanin:rice')
const fruits=pairList('mangga:mango saging:banana mansanas:apple')
function request(id,foods){
 for(const [tl,en] of foods){
  const n=fruits.some(([w])=>w===tl)?(tl==='mansanas'?'an ':'a ')+en:en
  add(id,'request','Gusto ko ng '+tl+'.','I want '+n+'.',{i:'ko'})
  add(id,'request-question','Gusto mo ba ng '+tl+'?','Do you want '+n+'?',{you:'mo'},[],['names'])
  add(id,'taste','Masarap ang '+tl+'.','The '+en+' is delicious.')
  add(id,'taste-question','Masarap ba ang '+tl+'?','Is the '+en+' delicious?',{},[],['names'])
  add(id,'polite-request','Gusto ko po ng '+tl+'.','I want '+n+' (respectful).',{i:'ko'},[],['polite-thanks'])
 }
}
request('at-the-table',[...drinks,...staples])
request('fruit',fruits)
const relatives=pairList('nanay:mother tatay:father lola:grandmother lolo:grandfather anak:child')
const siblings=pairList('kapatid:sibling pinsan:cousin')
for(const [tl,en] of [...relatives,...siblings]){
 const id=relatives.some(([w])=>w===tl)?'parents':'family'
 add(id,'relation',tl+' mo ba siya?','Is that your '+en+'?',{that:'siya'},[],['names'])
 add(id,'state','Pagod ang '+tl+' ko.','My '+en+' is tired.',{},[],['how-are-you'])
 add(id,'state','Masaya ang '+tl+' ko.','My '+en+' is happy.',{},[],['how-are-you'])
 add('family','identify','Ito ang '+tl+' ko.','This is my '+en+'.',{},[],['parents'])
 add('family','identify-question','Ito ba ang '+tl+' mo?','Is this your '+en+'?',{},[],['parents'])
}
plain('goodbye','leaving',`
Aalis ka na ba?|Are you leaving now?
Aalis na siya.|She is leaving now.
Paalam muna, Ana.|Goodbye for now, Ana.
Ingat ka, Ana!|Take care, Ana!
Salamat, ingat ka palagi!|Thanks, always take care!
Aalis na po ako.|I’m leaving now (respectful).
Ligtas ka ba?|Are you safe?
Ligtas ang pamilya ko.|My family is safe.
`,['family'])
for(const [time,label] of pairList('bukas:tomorrow mamaya:later')){
 add('see-you-again','leaving','Aalis ako '+time+'.','I’m leaving '+label+'.',{},[],['goodbye'])
 add('see-you-again','leaving','Aalis ka ba '+time+'?','Are you leaving '+label+'?',{},[],['goodbye'])
 add('see-you-again','meeting','Kita tayo '+time+', Ana!','See you '+label+', Ana!',{see:'kita',you:'tayo'})
 add('see-you-again','meeting','Hanggang '+time+', Ana!','Until '+label+', Ana!')
}

const things=pairList('bag:bag libro:book susi:key telepono:phone lapis:pencil')
const utensils=pairList('plato:plate baso:glass kutsara:spoon tinidor:fork')
const pets=pairList('aso:dog pusa:cat ibon:bird isda:fish')
const farm=pairList('manok:chicken kabayo:horse kuneho:rabbit baboy:pig')
const people=pairList('guro:teacher kaibigan:friend doktor:doctor kapitbahay:neighbour')
const possessives=pairList('ko:my mo:your')
function identify(id,objects){
 for(const [tl,en] of objects){
  for(const [pronoun,owner] of possessives){
   add(id,'identify','Ito ang '+tl+' '+pronoun+'.','This is '+owner+' '+en+'.',{},[],['family'])
   add(id,'identify-question','Ito ba ang '+tl+' '+pronoun+'?','Is this '+owner+' '+en+'?',{},[],['names'])
  }
  add(id,'identify','Ito ang '+tl+'.','This is the '+en+'.',{},[],['family'])
 }
}
identify('belongings',things)
identify('pointing',pairList('mesa:table upuan:chair pinto:door'))
identify('finding-things',utensils)
identify('animals',pets)
identify('people',people)
identify('keeping-pets',farm)
for(const [tl,en] of things){
 for(const [w,where] of [['Iyan','near you'],['Iyon','over there']]){
  add('pointing','distance',w+' ang '+tl+' mo.','That is your '+en+' '+where+'.',{that:w,near:w,you:w,over:w,there:w})
  add('pointing','distance-question',w+' ba ang '+tl+' mo?','Is that your '+en+' '+where+'?',{that:w,near:w,you:w,over:w,there:w},[],['names'])
 }
}
const places=pairList('bahay:house kusina:kitchen kuwarto:room paaralan:school')
function locate(id,objects,locations){
 for(const [tl,en] of objects){
  for(const [where,place] of locations){
   const prep=where==='mesa'?'on':where==='paaralan'||where==='bahay'?'at':'in'
   const room=prep+(where==='paaralan'?' ':' the ')+place
   add(id,'location','Nasa '+where+' ang '+tl+' ko.','My '+en+' is '+room+'.',{},[],['names'])
   add(id,'location-question','Nasa '+where+' ba ang '+tl+' mo?','Is your '+en+' '+room+'?',{},[],['names'])
  }
 }
}
locate('around-home',things,[['mesa','table'],...places.slice(0,3)])
locate('around-home',[...relatives,...siblings],places.slice(0,3))
locate('finding-things',utensils,[['mesa','table'],['kusina','kitchen']])
locate('animals',pets.slice(0,2),places.slice(0,3))
locate('people',people,places.slice(0,1))
locate('keeping-pets',farm.slice(2,3),places.slice(0,1))
function find(id,objects){
 for(const [tl,en] of objects){
  for(const [pronoun,owner] of possessives){
   add(id,'where','Nasaan ang '+tl+' '+pronoun+'?','Where is '+owner+' '+en+'?',{is:'part of nasaan'},[],['names'])
  }
 }
}
find('finding-things',[...things,...utensils,...relatives,...siblings])
find('fruit',fruits)
find('animals',pets)
find('people',people)
find('keeping-pets',farm)
find('paying',pairList('pera:money sukli:change resibo:receipt'))
for(const [tl,en] of pairList('pula:red asul:blue berde:green itim:black puti:white')){
 for(const [obj,label] of [...things,utensils[0],['pinto','door']]){
  add('colours','colour',tl+' ang '+obj+' mo.','Your '+label+' is '+en+'.',{},[],['belongings'])
  add('colours','colour-question',tl+' ba ang '+obj+' ko?','Is my '+label+' '+en+'?',{},[],['names'])
 }
}
for(const [food,label] of fruits){
 add('fruit','taste','Matamis ang '+food+'.','The '+label+' is sweet.',{},[],['at-the-table'])
 add('fruit','taste-question','Matamis ba ang '+food+'?','Is the '+label+' sweet?',{},[],['names'])
 add('fruit','location','Nasa mesa ang '+food+' ko.','My '+label+' is on the table.',{},[],['around-home'])
}
const plurals=pairList('aso:dogs pusa:cats ibon:birds libro:books lapis:pencils susi:keys plato:plates baso:glasses')
for(const [tl,en] of plurals){
 const hint={[en]:'mga '+tl,these:'ito',are:'no separate verb'}
 add('animals','plural','Ito ang mga '+tl+' mo.','These are your '+en+'.',hint,[],['family'])
 add('animals','where','Nasaan ang mga '+tl+' ko?','Where are my '+en+'?',{...hint,are:'part of nasaan'},[],['finding-things'])
 add('animals','location','Nasa bahay ang mga '+tl+' ko.','My '+en+' are at the house.',hint,[],['around-home'])
 add('shared','plural','Ito ang mga '+tl+' nila.','These are their '+en+'.',hint,[],['animals'])
 add('shared','where','Nasaan ang mga '+tl+' nila?','Where are their '+en+'?',{...hint,are:'part of nasaan'},[],['finding-things'])
}
for(const [tl,en] of [...things,...pets,...people]){
 add('people','named-owner','Ito ang '+tl+' ni Ana.','This is Ana’s '+en+'.',{},[],['family'])
 add('people','where','Nasaan ang '+tl+' ni Ana?','Where is Ana’s '+en+'?',{is:'part of nasaan'},[],['finding-things'])
 add('shared','group-owner','Ito ang '+tl+' nila.','This is their '+en+'.',{},[],['family'])
}
for(const [tl,en] of places){
 for(const [pronoun,person,note] of [['kami','we','excluding'],['tayo','we','including'],['sila','they','']]){
  const place=tl==='bahay'?'at home':tl==='paaralan'?'at school':'in the '+en
  add('groups','group-place','Nasa '+tl+' '+pronoun+'.',person+' are '+place+(note?' ('+note+' you)':'')+'.',{we:pronoun,including:pronoun,excluding:pronoun,you:pronoun,home:'bahay'},[],['around-home'])
 }
}
for(const [tl,en] of pairList('bahay:house kuwarto:room guro:teacher sasakyan:vehicle laruan:toy')){
 for(const [w,note] of [['natin','including'],['namin','excluding']]){
  add('shared','group-owner','Ito ang '+tl+' '+w+'.','This is our '+en+' ('+note+' you).',{our:w,[note]:w,you:w},[],['family'])
 }
}
for(const [tl,en] of [...pets,...farm,...things]){
 const article=/^[aeiou]/.test(en)?'an':'a'
 add('keeping-pets','possession','May '+tl+' ako.','I have '+article+' '+en+'.',{i:'ako'},[],['how-are-you'])
 add('keeping-pets','possession-question','May '+tl+' ka ba?','Do you have '+article+' '+en+'?',{},[],['names'])
 add('keeping-pets','possession','May '+tl+' sila.','They have '+article+' '+en+'.',{},[],['groups'])
}
const groceries=pairList('keso:cheese asin:salt asukal:sugar mantikilya:butter tubig:water gatas:milk tinapay:bread kanin:rice')
for(const [tl,en] of groceries){
 for(const [w,where] of [['kusina','in the kitchen'],['mesa','on the table']]){
  add('pantry','presence','May '+tl+' sa '+w+'.','There is '+en+' '+where+'.',{is:'may'},[],['around-home'])
  add('pantry','absence','Walang '+tl+' sa '+w+'.','There is no '+en+' '+where+'.',{there:'walang',is:'walang',no:'walang'},[],['around-home'])
  add('pantry','presence-question','May '+tl+' ba sa '+w+'?','Is there '+en+' '+where+'?',{},[],['names'])
 }
}
const numbers=pairList('isa:one dalawa:two tatlo:three apat:four lima:five anim:six pito:seven walo:eight siyam:nine sampu:ten')
for(const [w,en] of [...plurals,...pairList('kapatid:siblings pinsan:cousins kuneho:rabbits kabayo:horses itlog:eggs')]){
 add('how-many','how-many','Ilan ang '+w+' mo?','How many '+en+' do you have?',{how:'ilan',many:'ilan',[en]:w,do:'implied',you:'mo',have:'implied'},[],['names'])
}
for(const [i,[num,n]] of numbers.entries()){
 const id=i<5?'how-many':'six-ten'
 for(const [w,label] of pairList('aso:dogs pusa:cats libro:books lapis:pencils itlog:eggs')){
  const en=i?label:({aso:'dog',pusa:'cat',libro:'book',lapis:'pencil',itlog:'egg'})[w]
  const hints={i:'ko',has:'implied',have:'implied',[en]:w}
  add(id,'count-owner',num+' ang '+w+' ko.','I have '+n+' '+en+'.',hints,[],['names'])
  add(id,'count-ana',num+' ang '+w+' ni Ana.','Ana has '+n+' '+en+'.',hints,[],['people'])
 }
 if(i>0)for(const [tl,en] of pairList('plato:plates baso:glasses saging:bananas itlog:eggs')){
  add(id,'count-location',num+' ang '+tl+' sa mesa.','There are '+n+' '+en+' on the table.',{there:'implied',[en]:tl},[],['pantry'])
  add(id,'check-count',num+' ba ang '+tl+' sa mesa?','Are there '+n+' '+en+' on the table?',{there:'implied',[en]:tl},[],['names'])
 }
}
for(const [i,[tl,en]] of pairList('isang:one dalawang:two tatlong:three apat:four limang:five anim:six').entries()){
 const number=tl+([3,5].includes(i)?' na':'')
 for(const [w,singular] of [...fruits,...pairList('kamatis:tomato itlog:egg')]){
  const noun=i?singular+(['mango','tomato'].includes(singular)?'es':'s'):singular
  const hints={i:'ko',you:'mo',[en]:number,[noun]:w}
  add('counting-food','request','Gusto ko ng '+number+' '+w+'.','I want '+en+' '+noun+'.',hints,[],['at-the-table'])
  add('counting-food','request-question','Gusto mo ba ng '+number+' '+w+'?','Do you want '+en+' '+noun+'?',hints,[],['at-the-table'])
  add('counting-food','presence','May '+number+' '+w+' sa mesa.','There '+(i?'are':'is')+' '+en+' '+noun+' on the table.',{...hints,are:'may',is:'may'},[],['pantry'])
 }
}
for(const [unit,label,food,english] of [
 ['baso','glass','tubig','water'],['tasa','cup','gatas','milk'],['bote','bottle','tubig','water'],
 ['kilo','kilogram','bigas','uncooked rice'],['kilo','kilogram','mangga','mangoes'],
 ['kilo','kilogram','kamatis','tomatoes'],['supot','bag','tinapay','bread']
]){
 for(const [num,n] of pairList('isang:one dalawang:two tatlong:three')){
  const count=n==='one'?label:label+(label==='glass'?'es':'s')
  const hints={i:'ko',you:'mo',[n]:num,[count]:unit,of:'ng',mangoes:'mangga',tomatoes:'kamatis',uncooked:'bigas',rice:'bigas'}
  const tl=num+' '+unit+' ng '+food, en=n+' '+count+' of '+english
  add('measures','measure','Gusto ko ng '+tl+'.','I want '+en+'.',hints,[],['counting-food','at-the-table'])
  add('measures','measure-question','Gusto mo ba ng '+tl+'?','Do you want '+en+'?',hints,[],['counting-food','at-the-table'])
  add('prices','price','Magkano ang '+tl+'?','How much '+(n==='one'?'is':'are')+' '+en+'?',{...hints,how:'magkano',much:'magkano'},[],['measures'])
 }
}
for(const [tl,en] of [...fruits,...pairList('kamatis:tomato itlog:egg')]){
 const hints={one:'isang',how:'magkano',much:'magkano'}
 add('prices','price','Magkano ang isang '+tl+'?','How much is one '+en+'?',hints,[],['counting-food'])
 add('prices','cost','Sampung piso ang isang '+tl+'.','One '+en+' costs ten pesos.',{...hints,costs:'implied',ten:'sampung'},[],['counting-food'])
 add('paying','polite-price','Magkano po ang isang '+tl+'?','How much is one '+en+' (respectful)?',hints,[],['prices','polite-thanks'])
}
for(const [tl,en] of pairList('pera:money sukli:change bayad:payment resibo:receipt barya:coins')){
 const verb=tl==='barya'?'are':'is'
 add('paying','location','Nasa bag ko ang '+tl+'.','The '+en+' '+verb+' in my bag.',{},[],['around-home'])
 add('paying','where','Nasaan po ang '+tl+' ko?','Where '+verb+' my '+en+' (respectful)?',{[verb]:'part of nasaan'},[],['finding-things','polite-thanks'])
 add('paying','polite-give','Ito po ang '+tl+' mo.',(verb==='is'?'Here is':'Here are')+' your '+en+' (respectful).',{here:'ito'},[],['belongings','polite-thanks'])
}
const output='// Generated by node tools/build-bank.cjs. Edit the reviewed frames there.\nconst sentenceBank = [\n'+rows.map(row=>'  '+JSON.stringify(row)).join(',\n')+'\n]\n'
if(process.argv.includes('--check')){
 if(fs.readFileSync('curriculum/sentences.js','utf8')!==output)throw Error('Regenerate curriculum/sentences.js')
}else fs.writeFileSync('curriculum/sentences.js',output)
console.log(rows.length+' additional sentences')
