// Study Hub data and quiz rules. No network or DOM dependencies.
export const SCHEMA_VERSION = 2;
export const clone = value => structuredClone(value);
export const uid = (prefix = 'item') => `${prefix}-${globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2)}`;
export function dateKey(date = new Date(), zone = 'Asia/Riyadh') {
  return new Intl.DateTimeFormat('en-CA', {timeZone: zone, year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
}
export function defaultState() {
  return {schemaVersion:2,settings:{name:'',timeZone:'Asia/Riyadh',fontScale:1,reminders:false,reminderStart:16,reminderEnd:22,focusMinutes:25},completedChapters:{},completedSections:{},notes:{},favorites:{},questionStats:{},cards:{},attempts:[],focusSessions:[],taskDone:{},ackDays:{},schedule:[],exams:[],hiddenCourses:[],hiddenChapters:[],lastChapter:null};
}
export function shuffle(items, random = Math.random) {
  const result = items.slice();
  for(let i=result.length-1;i>0;i--) {const j=Math.floor(random()*(i+1));[result[i],result[j]]=[result[j],result[i]];}
  return result;
}
export function allQuestions(courses) {
  return courses.flatMap(course=>course.chapters.flatMap(chapter=>chapter.questions.map(q=>({...q,courseId:course.id,chapterId:chapter.id,chapterTitle:chapter.title,language:course.language}))));
}
export function validateCourse(course) {
  const errors=[];
  const validId=id=>typeof id==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,149}$/.test(id);
  if(!course || typeof course!=='object') return ['بيانات المادة غير صالحة'];
  if(!validId(course.id)) errors.push('معرف المادة يجب أن يتكون من أحرف إنجليزية وأرقام وشرطة أو نقطة');
  if(typeof course.title!=='string'||!course.title.trim()) errors.push('عنوان المادة مطلوب');
  if(!Array.isArray(course.chapters)) return [...errors,'قائمة الفصول مطلوبة'];
  const chapterIds=new Set(),questionIds=new Set();
  for(const chapter of course.chapters) {
    if(!chapter||!validId(chapter.id)||chapterIds.has(chapter.id)) errors.push('معرف فصل مكرر أو غير صالح');
    chapterIds.add(chapter?.id);
    if(typeof chapter?.title!=='string') errors.push('عنوان فصل غير صالح');
    for(const field of ['sections','keyPoints','terms','formulas','examples','comparisons','flashcards','sources'])if(chapter?.[field]!==undefined&&!Array.isArray(chapter[field]))errors.push(`${chapter.id}: ${field} يجب أن تكون قائمة`);
    if(Array.isArray(chapter?.sections))for(const s of chapter.sections)if(!s||!validId(s.id)||typeof s.title!=='string'||typeof s.body!=='string')errors.push(`${chapter.id}: جزء شرح غير صالح`);
    if(Array.isArray(chapter?.flashcards))for(const f of chapter.flashcards)if(!f||!validId(f.id)||typeof f.front!=='string'||typeof f.back!=='string')errors.push(`${chapter.id}: بطاقة غير صالحة`);
    if(!Array.isArray(chapter?.questions)) {errors.push('قائمة أسئلة الفصل مطلوبة');continue;}
    for(const q of chapter.questions) {
      const label=q?.id||'سؤال';
      if(!q||!validId(q.id)||questionIds.has(q.id)) errors.push(`${label}: معرف سؤال مكرر أو غير صالح`);
      questionIds.add(q?.id);
      if(!['mcq','tf'].includes(q?.type)) errors.push(`${label}: نوع السؤال غير صالح`);
      if(typeof q?.prompt!=='string'||!q.prompt.trim()) errors.push(`${label}: نص السؤال مطلوب`);
      if(!Array.isArray(q?.options)||q.options.some(o=>typeof o!=='string'||!o.trim())||q.options.length<2||q.options.length>6||new Set(q.options).size!==q.options.length) errors.push(`${label}: الخيارات غير صالحة أو مكررة`);
      if(!Number.isInteger(q?.answer)||q.answer<0||q.answer>=(q.options?.length||0)) errors.push(`${label}: رقم الإجابة غير صالح`);
      if(q?.type==='tf'&&q.options?.length!==2) errors.push(`${label}: صح وخطأ يتطلب خيارين`);
      if(typeof q?.explanation!=='string'||!q.explanation.trim()) errors.push(`${label}: شرح الإجابة مطلوب`);
    }
  }
  return errors;
}
export function validatePack(pack) {
  if(!pack||!Array.isArray(pack.courses)||!pack.courses.length) return ['الملف لا يحتوي على مواد'];
  const ids=new Set(), chapters=new Set(),questions=new Set(),errors=[];
  for(const c of pack.courses) {
    errors.push(...validateCourse(c));
    if(ids.has(c.id))errors.push(`معرف مادة مكرر: ${c.id}`);ids.add(c.id);
    for(const ch of c.chapters||[]) {if(chapters.has(ch.id))errors.push(`معرف فصل مكرر: ${ch.id}`);chapters.add(ch.id);
      for(const q of ch.questions||[]) {if(questions.has(q.id))errors.push(`معرف سؤال مكرر: ${q.id}`);questions.add(q.id);}}
  }
  return errors;
}
export function mergeCourses(existing, incoming) {
  const merged=clone(existing),byId=new Map(merged.map((c,i)=>[c.id,i]));
  for(const c of incoming) {
    if(!byId.has(c.id)) {byId.set(c.id,merged.length);merged.push(clone(c));continue;}
    const old=merged[byId.get(c.id)];
    const incomingIds=new Set(c.chapters.map(ch=>ch.id));
    const oldChapters=new Map(old.chapters.map(ch=>[ch.id,ch]));
    // A local course title or description does not freeze its chapter updates.
    // Chapter edits are protected separately, in the incoming chapter order.
    const chapters=c.chapters.map(ch=>oldChapters.get(ch.id)?.localEdited?oldChapters.get(ch.id):clone(ch));
    chapters.push(...old.chapters.filter(ch=>!incomingIds.has(ch.id)));
    const metadata=old.localEdited?{...clone(c),...old}:clone(c);
    merged[byId.get(c.id)]={...metadata,chapters};
  }
  return merged;
}
export function migrateV1(old, state=defaultState()) {
  const courses=[];
  if(!old||!Array.isArray(old.subjects)) return {courses,state};
  for(const s of old.subjects) {
    if(!s||typeof s.name!=='string'||!Array.isArray(s.chapters))continue;
    const isBus=/214|Business Ethics/.test(s.name),id=isBus?'bus214':uid('legacy');
    const course={id,code:isBus?'BUS 214':'مادة محفوظة',title:s.name,language:isBus?'en':'ar',description:'محتوى محفوظ من النسخة الأولى',localEdited:!isBus,chapters:[]};
    for(const c of s.chapters) {
      const num=Number((c?.name||'').match(/\d+/)?.[0]),chId=isBus&&num?`bus214-ch${num}`:uid('legacy-ch');
      if(c.done)state.completedChapters[chId]=true;
      if(c.notes)state.notes[chId]=String(c.notes);
      const savedId=isBus?`bus214-legacy-${num||course.chapters.length+1}`:chId;
      if(isBus&&c.questions?.length&&!state.hiddenChapters.includes(savedId))state.hiddenChapters.push(savedId);
      if(c.questions?.length||!isBus)course.chapters.push({id:savedId,number:num||course.chapters.length+1,title:isBus?'أسئلة محفوظة من النسخة السابقة — '+(c.name||'فصل'):(c.name||'فصل'),localEdited:true,sourceStatus:'partial',coverageNote:'محتوى شخصي محفوظ من النسخة السابقة، يحتاج مراجعة نطاقه قبل دمجه في الاختبارات الحالية.',sections:c.notes?[{id:savedId+'-notes',title:'محتوى محفوظ',body:c.notes}]:[],questions:(c.questions||[]).filter(q=>q&&typeof q.q==='string'&&Array.isArray(q.options)&&Number.isInteger(q.answer)&&q.answer>=0&&q.answer<q.options.length).map(q=>({id:uid('legacy-q'),type:q.options.length===2?'tf':'mcq',difficulty:'medium',concept:'سؤال محفوظ',prompt:q.q,options:q.options.map(String),answer:q.answer,explanation:q.explanation||'لم يرفق شرح في النسخة السابقة.',sourceIds:[],origin:'authored'})),keyPoints:[],terms:[],formulas:[],examples:[],comparisons:[],flashcards:[],sources:[]});
    }
    if(course.chapters.length)courses.push(course);
  }
  return {courses,state};
}
function diversePick(items,count,random,groups=new Set()) {
  const result=[],deferred=[];
  for(const q of shuffle(items,random)) {
    const g=q.variantGroup||q.id;
    if(groups.has(g))deferred.push(q);else {result.push(q);groups.add(g);}
    if(result.length===count)return result;
  }
  for(const q of deferred) {if(result.length===count)break;result.push(q);}
  return result;
}
export function makeQuiz(pool,config,random=Math.random) {
  let eligible=pool.filter(q=>(!config.courseId||q.courseId===config.courseId)&&(!config.chapterIds?.length||config.chapterIds.includes(q.chapterId))&&(!config.difficulty||config.difficulty==='all'||q.difficulty===config.difficulty)&&(!config.type||config.type==='mixed'||q.type===config.type));
  let picked=[];
  const groups=new Set();
  if(config.official211) {
    const mcq=eligible.filter(q=>q.type==='mcq'),tf=eligible.filter(q=>q.type==='tf');
    if(mcq.length<20||tf.length<20)throw new Error(`المحاكاة تحتاج ٢٠ اختيارًا و٢٠ صح وخطأ؛ المتاح في التحديد ${mcq.length} اختيار و${tf.length} صح وخطأ.`);
    picked=[...diversePick(mcq,20,random,groups),...diversePick(tf,20,random,groups)];
  } else {
    const count=Math.floor(Number(config.count));
    if(!Number.isFinite(count)||count<1||count>200)throw new Error('اختر عددًا من ١ إلى ٢٠٠ سؤال.');
    if(eligible.length<count)throw new Error(`المتاح وفق اختيارك ${eligible.length} سؤالًا. قلّل العدد أو وسّع اختيار الفصول.`);
    picked=diversePick(eligible,count,random,groups);
  }
  return shuffle(picked,random).map(q=>({id:q.id,question:clone(q),order:shuffle(q.options.map((_,i)=>i),random),answer:null,checked:false}));
}
export function gradeQuiz(session,questionMap) {
  // New attempts retain the question version the learner actually answered.
  // The map fallback keeps older saved sessions usable after this upgrade.
  const rows=session.items.map(item=>{const q=item.question||questionMap?.get(item.id);if(!q)return null;return {questionId:q.id,question:clone(q),courseId:q.courseId,chapterId:q.chapterId,concept:q.concept,answer:item.answer,correct:q.answer,unanswered:item.answer===null,ok:item.answer===q.answer};}).filter(Boolean);
  const correct=rows.filter(r=>r.ok).length,unanswered=rows.filter(r=>r.unanswered).length;
  const chapters={};for(const r of rows) {const c=chapters[r.chapterId]||={total:0,correct:0};c.total++;if(r.ok)c.correct++;}
  return {id:session.id,at:new Date().toISOString(),startedAt:session.startedAt,mode:session.mode,title:session.title,total:rows.length,correct,wrong:rows.length-correct-unanswered,unanswered,score:rows.length?Math.round(correct/rows.length*100):0,rows,chapters,durationSeconds:Math.max(0,Math.floor((Date.now()-Date.parse(session.startedAt))/1000))};
}
export function applyResult(state,result) {
  if(state.attempts.some(a=>a.id===result.id))return state;
  state.attempts.push(result);
  for(const row of result.rows) {
    const old=state.questionStats[row.questionId]||{seen:0,correct:0,wrong:0};
    state.questionStats[row.questionId]={...old,seen:old.seen+1,correct:old.correct+(row.ok?1:0),wrong:old.wrong+(!row.ok?1:0),lastAt:result.at,lastAnswer:row.answer,lastCorrect:row.ok,needsReview:!row.ok};
  }
  return state;
}
export function nextReview(old={},rating,now=Date.now()) {
  const previous=old.interval||0;
  const days=rating==='again'?0:rating==='hard'?Math.max(1,Math.round(previous*1.2)):rating==='good'?Math.max(2,Math.round(previous*2.5)):Math.max(4,Math.round(previous*3.5));
  return {interval:days,reviews:(old.reviews||0)+1,lastAt:new Date(now).toISOString(),dueAt:new Date(now+(days?days*86400000:600000)).toISOString(),lastRating:rating};
}
export function npv(rate,flows) {return flows.reduce((sum,flow,t)=>sum+flow/((1+rate)**t),0);}
export function irr(flows) {
  if(!flows.some(n=>n<0)||!flows.some(n=>n>0))return null;
  // A single result is safe only for a conventional initial outflow followed by nonnegative inflows.
  if(flows[0]>=0||flows.slice(1).some(n=>n<0))return null;
  let lo=-0.9999,hi=1;
  while(npv(hi,flows)>0&&hi<1e6)hi*=2;
  if(npv(lo,flows)*npv(hi,flows)>0)return null;
  for(let i=0;i<180;i++){const mid=(lo+hi)/2;if(npv(mid,flows)>0)lo=mid;else hi=mid;}
  return (lo+hi)/2;
}
export function payback(initial,inflows) {
  let remaining=initial;
  for(let i=0;i<inflows.length;i++){if(inflows[i]>0&&remaining<=inflows[i])return i+remaining/inflows[i];remaining-=inflows[i];}
  return null;
}
