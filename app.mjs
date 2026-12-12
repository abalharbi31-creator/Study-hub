import {clone,uid,dateKey,defaultState,shuffle,allQuestions,validatePack,validateCourse,mergeCourses,migrateV1,makeQuiz,gradeQuiz,applyResult,nextReview,npv,irr,payback} from './core.mjs';
import * as db from './storage.mjs';

const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const attr=esc;
const fmt=n=>new Intl.NumberFormat('ar-SA').format(n);
const fmtNum=(n,d=2)=>{if(!Number.isFinite(n))throw new Error('الأرقام المدخلة تتجاوز نطاق الحساب.');return new Intl.NumberFormat('en-US',{maximumFractionDigits:d}).format(n);};
const iconPaths={home:'M3 10l9-7 9 7M5 9v12h5v-7h4v7h5V9',book:'M12 6c-3-3-7-3-10-2v15c4-1 7-1 10 2 3-3 6-3 10-2V4c-3-1-7-1-10 2zm0 0v15',calendar:'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4M8 14h2M14 14h2M8 17h2',quiz:'M5 3h14v18H5zM9 7h6M9 11h6M9 15h3M8 18h1',cards:'M6 6h14v15H6zM3 17V3h14M9 11h8M9 15h5',mistakes:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v6M12 17h.01',chart:'M4 20V4M4 20h17M8 17v-5M13 17V8M18 17V4',timer:'M9 2h6M12 5a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 9v4l3 2M18 5l2-2',formula:'M4 5h16M8 5l7 7-7 7h12M4 19h2',settings:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM10 2h4l1 3 3 1 3-1 2 4-2 2v3l2 2-2 4-3-1-3 1-1 3h-4l-1-3-3-1-3 1-2-4 2-2v-3L1 9l2-4 3 1 3-1z',folder:'M3 6h7l2 3h9v12H3z',check:'M5 12l4 4L20 5',arrow:'M17 12H5M10 7l-5 5 5 5',star:'M12 3l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z'};
const icon=(name,cls='')=>`<svg class="nav-icon ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${iconPaths[name]||iconPaths.book}"/></svg>`;
const btn=(label,action,extra='',cls='')=>`<button class="btn ${cls}" data-action="${action}" ${extra}>${label}</button>`;
const badge=(s,cls='')=>`<span class="badge ${cls}">${esc(s)}</span>`;
const accent=id=>({bus214:'#b8a0ef',econ211:'#7fc4b3',econ421:'#e2b17d',salm105:'#c79ed6',soc200:'#9aa6c7'}[id]||'#b6a2ff');
const progress=p=>`<div class="progress-bar"><span style="width:${Math.max(0,Math.min(100,p))}%"></span></div>`;
const empty=(title,body,action='')=>`<div class="empty"><h2>${esc(title)}</h2><p>${esc(body)}</p>${action}</div>`;
const field=(label,control,hint='')=>`<div class="field"><label>${label}${control}</label>${hint?`<span class="form-hint">${hint}</span>`:''}</div>`;
const select=(name,opts,value='',extra='')=>`<select name="${name}" ${extra}>${opts.map(([v,l])=>`<option value="${attr(v)}" ${String(v)===String(value)?'selected':''}>${esc(l)}</option>`).join('')}</select>`;
let state=defaultState(),courses=[],packMeta={},quiz=null,timer=null,questionMap=new Map(),chapterMap=new Map(),courseMap=new Map(),searchIndex=[],saveTail=Promise.resolve(),storageOK=true,route=['home'],selectedDay=dateKey(),calendarMonth='2026-12',reviewQueue=[],reviewIndex=0,reviewRevealed=false,reviewCourse='',lastResult=null,customQuizPool=null,notificationSlot='',busChannel;

function safeObject(o){return o&&typeof o==='object'&&!Array.isArray(o);}
function applyState(value){const defaults=defaultState();if(!safeObject(value))return defaults;const merged={...defaults};for(const k of Object.keys(defaults)){if(k==='settings'){merged.settings={...defaults.settings,...(safeObject(value.settings)?value.settings:{})};continue;}if(k in value&&Array.isArray(defaults[k])&&Array.isArray(value[k]))merged[k]=value[k];else if(k in value&&safeObject(defaults[k])&&safeObject(value[k]))merged[k]=value[k];else if(k in value&&defaults[k]===null)merged[k]=value[k];}return merged;}
function visibleCourses(){return courses.filter(c=>!state.hiddenCourses.includes(c.id));}
function visibleChapters(c){return c.chapters.filter(ch=>!state.hiddenChapters.includes(ch.id));}
function today(){return dateKey(new Date(),state.settings.timeZone);}
function longDate(d,week=true){return new Intl.DateTimeFormat('ar-SA-u-ca-gregory',{weekday:week?'long':undefined,day:'numeric',month:'long',timeZone:state.settings.timeZone}).format(new Date(`${d}T12:00:00+03:00`));}
function shortTime(t){if(!t)return'';const [h,m]=t.split(':').map(Number);return `${fmt(h%12||12)}:${String(m).padStart(2,'0')} ${h>=12?'م':'ص'}`;}
function mins(n){return `${fmt(n)} دقيقة`;}
function chapterOf(id){return chapterMap.get(id);}
function questionFor(item){return item?.question||questionMap.get(item?.id);}
function courseOf(id){return courseMap.get(id);}
function rebuild(){courseMap=new Map(courses.map(c=>[c.id,c]));chapterMap=new Map(courses.flatMap(c=>c.chapters.map(ch=>[ch.id,{...ch,courseId:c.id}])));questionMap=new Map(allQuestions(courses).map(q=>[q.id,q]));searchIndex=[];for(const c of courses)for(const ch of c.chapters){searchIndex.push({type:'فصل',title:ch.title,body:ch.description||'',courseId:c.id,chapterId:ch.id,tab:'learn'});for(const section of ch.sections||[])searchIndex.push({type:'شرح',title:section.title,body:section.body,courseId:c.id,chapterId:ch.id,tab:'learn',sectionId:section.id});for(const t of ch.terms||[])searchIndex.push({type:'مصطلح',title:t.term,body:t.definition,courseId:c.id,chapterId:ch.id,tab:'terms'});for(const f of ch.formulas||[])searchIndex.push({type:'قانون',title:f.name,body:f.expression+' '+f.when,courseId:c.id,chapterId:ch.id,tab:'formulas'});for(const q of ch.questions)searchIndex.push({type:'سؤال',title:q.prompt,body:q.concept,courseId:c.id,chapterId:ch.id,questionId:q.id,tab:'questions'});}}
function save(){const snapshot=clone(state);saveTail=db.put('state',snapshot).then(()=>{storageOK=true;$('#connection').textContent='محفوظ محليًا';busChannel?.postMessage({type:'saved'});}).catch(err=>{storageOK=false;$('#connection').textContent='تعذر الحفظ';toast('تعذر حفظ التقدم. نزّل نسخة احتياطية قبل إغلاق الصفحة.',true);console.error(err);});return saveTail;}
async function saveContent(){rebuild();await db.put('courses',clone(courses));await save();}
function toast(message,error=false){const el=document.createElement('div');el.className='toast'+(error?' error':'');el.textContent=message;$('#toasts').append(el);setTimeout(()=>el.remove(),error?10000:4200);}
function openDialog(title,body,footer=''){const d=$('#dialog');$('#dialog-content').innerHTML=`<div class="dialog-header"><h2 id="dialog-title">${title}</h2><button class="icon-button" data-action="close-dialog" aria-label="إغلاق">×</button></div><div class="dialog-body">${body}</div>${footer?`<div class="dialog-footer">${footer}</div>`:''}`;if(!d.open)d.showModal();setTimeout(()=>d.querySelector('input:not([type=hidden]),select,textarea,button')?.focus(),30);}
function closeDialog(){$('#dialog').close();}
function markdown(text){
 let source=String(text||'').replace(/\r/g,'');const blocks=[];
 source=source.replace(/```[^\n]*\n([\s\S]*?)```/g,(_,s)=>{const i=blocks.push(`<pre><code>${esc(s.trim())}</code></pre>`)-1;return `\n@@BLOCK${i}@@\n`;});
 const inline=t=>esc(t).replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/`([^`]+)`/g,'<code>$1</code>');
 let html='',list='',paragraph=[];
 function flush(){if(paragraph.length){html+=`<p dir="auto">${paragraph.map(inline).join('<br>')}</p>`;paragraph=[];}if(list){html+=`</${list}>`;list='';}}
 for(const line of source.split('\n')){const block=line.match(/^@@BLOCK(\d+)@@$/);if(block){flush();html+=blocks[Number(block[1])];continue;}if(!line.trim()){flush();continue;}const heading=line.match(/^#{1,4}\s+(.+)$/);if(heading){flush();html+=`<h3 dir="auto">${inline(heading[1])}</h3>`;continue;}const li=line.match(/^\s*([-*•]|\d+[.)])\s+(.+)$/);if(li){if(paragraph.length){html+=`<p dir="auto">${paragraph.map(inline).join('<br>')}</p>`;paragraph=[];}const tag=/\d/.test(li[1])?'ol':'ul';if(list!==tag){if(list)html+=`</${list}>`;html+=`<${tag}>`;list=tag;}html+=`<li dir="auto">${inline(li[2])}</li>`;continue;}if(list){html+=`</${list}>`;list='';}paragraph.push(line);}
 flush();return html;
}
function sourcesFor(ch,ids=[]){return (ch?.sources||[]).filter(s=>!ids.length||ids.includes(s.id));}
function sourceLinks(ch,ids=[]){const list=sourcesFor(ch,ids);return list.length?`<div class="source-links">${list.map(s=>`<button class="source-link" data-action="source" data-chapter="${attr(ch.id)}" data-id="${attr(s.id)}">${esc(s.objective?'LO '+s.objective:s.printedPage?'ص '+s.printedPage:s.page?'PDF '+s.page:s.title||'المصدر')}</button>`).join('')}</div>`:'';}
function pageHeader(title,description='',actions=''){return `<div class="page-header"><div><div class="eyebrow">YOUR STUDY SPACE</div><h1>${esc(title)}</h1>${description?`<p>${esc(description)}</p>`:''}</div>${actions||`<span class="date-chip">${longDate(today())}</span>`}</div>`;}
function refreshNav(){const items=[['home','home','الرئيسية'],['courses','book','المواد الدراسية'],['calendar','calendar','جدول المذاكرة'],['quiz','quiz','الاختبارات'],['flashcards','cards','بطاقات المراجعة'],['mistakes','mistakes','دفتر الأخطاء'],['formulas','formula','القوانين والحاسبات'],['focus','timer','جلسة تركيز'],['stats','chart','تقدمي'],['manage','folder','إدارة المحتوى']];const count=Object.values(state.questionStats).filter(q=>q.needsReview).length;$('#nav').innerHTML=items.map(([id,ic,label])=>`<a href="#${id}" class="nav-link ${(route[0]===id||(id==='courses'&&['course','chapter'].includes(route[0])))?'active':''}" ${route[0]===id?'aria-current="page"':''}>${icon(ic)}<span>${label}</span>${id==='mistakes'&&count?`<b class="nav-pill">${fmt(count)}</b>`:''}</a>`).join('');const name=state.settings.name||'مساحتي';$('#profile').innerHTML=`<span class="avatar">${esc(name[0])}</span><div><b class="small">${esc(name)}</b><small>خطوة كل يوم</small></div>`;$('#avatar').textContent=name[0];$('#footer-version').textContent=packMeta.version?'المحتوى '+packMeta.version:'الإصدار ٢';document.documentElement.style.setProperty('--font-scale',String(Math.max(.85,Math.min(1.35,Number(state.settings.fontScale)||1))));}
// The mobile toggle sits behind the drawer once it has opened.
const sidebar=$('#sidebar'),menuToggle=$('[data-action="toggle-menu"]');
const mobileMenu=window.matchMedia('(max-width:760px)');
const menuClose=document.createElement('button');
menuClose.type='button';
menuClose.className='icon-button menu-toggle';
menuClose.dataset.action='close-menu';
menuClose.setAttribute('aria-label','إغلاق قائمة التنقل');
menuClose.textContent='×';
menuClose.style.alignSelf='flex-end';
sidebar.prepend(menuClose);
menuToggle.setAttribute('aria-controls',sidebar.id);
function setMenuOpen(open,restoreFocus=false){
 const wasOpen=sidebar.classList.contains('open');
 const expanded=mobileMenu.matches&&open;
 sidebar.classList.toggle('open',expanded);
 sidebar.inert=mobileMenu.matches&&!expanded;
 menuToggle.setAttribute('aria-expanded',String(expanded));
 if(expanded&&!wasOpen)menuClose.focus();
 if(!expanded&&wasOpen&&restoreFocus&&mobileMenu.matches)menuToggle.focus();
}
setMenuOpen(false);
mobileMenu.addEventListener('change',()=>setMenuOpen(false));
function go(target){setMenuOpen(false,true);if(location.hash==='#'+target)render();else location.hash=target;}
function availableCount(){return visibleCourses().reduce((sum,c)=>sum+visibleChapters(c).reduce((n,ch)=>n+ch.questions.length,0),0);}
function chapterProgress(c){const chapters=visibleChapters(c);return {done:chapters.filter(ch=>state.completedChapters[ch.id]).length,total:chapters.length};}
function taskRows(tasks,compact=false){return tasks.map(t=>{const done=!!state.taskDone[t.id],c=courseOf(t.courseId);return `<div class="task ${done?'done':''}"><input class="task-check" type="checkbox" data-task="${attr(t.id)}" ${done?'checked':''} aria-label="إنجاز ${attr(t.title)}"><div class="task-content"><div class="task-title">${esc(t.title)}</div><div class="task-meta"><span style="color:${accent(t.courseId)}">${esc(c?.code||t.courseLabel||'مراجعة')}</span><span>${mins(t.minutes||0)}</span>${t.kind==='exam'?badge('اختبار','amber'):t.optional?badge('اختيارية','amber'):''}</div>${!compact&&t.description?`<p class="task-desc">${esc(t.description)}</p>`:''}${!compact?`<div class="row wrap">${t.chapterId&&chapterOf(t.chapterId)?`<button class="text-button" data-action="go" data-route="chapter/${attr(t.chapterId)}/learn">افتح المحتوى ←</button>`:c&&t.kind!=='exam'?`<button class="text-button" data-action="go" data-route="course/${attr(c.id)}">افتح المادة ←</button>`:''}<button class="text-button" data-action="edit-task" data-id="${attr(t.id)}">تعديل</button></div>`:''}</div><span class="task-time">${shortTime(t.time||'16:00')}</span></div>`;}).join('');}
function courseCard(c){const p=chapterProgress(c),q=visibleChapters(c).reduce((n,ch)=>n+ch.questions.length,0),ex=state.exams.find(e=>e.courseId===c.id)||c.exam;return `<article class="card course-card" style="--accent:${accent(c.id)}"><div class="row between"><div class="course-icon">${icon(c.id==='econ421'?'chart':c.id==='salm105'?'star':'book')}</div>${badge(c.language==='en'?'English + شرح عربي':'محتوى عربي','outline')}</div><h3>${esc(c.title)}</h3><div class="course-code">${esc(c.code)}</div><p class="description">${fmt(p.total)} فصل / وحدة · ${fmt(q)} سؤال تدريبي</p>${c.chapters.some(ch=>ch.sourceStatus==='partial')?'<p class="small amber" style="margin-bottom:12px">توجد صفحات تحتاج استكمالًا؛ راجع تنبيه المصدر داخل المادة.</p>':''}<div class="progress-label"><span>الفصول المنجزة</span><span>${fmt(p.done)} / ${fmt(p.total)}</span></div>${progress(p.total?p.done/p.total*100:0)}<div class="course-footer"><span class="small muted">${ex?.date?longDate(ex.date,false):'موعد الاختبار قابل للإضافة'}</span>${btn('افتح المادة ←','go',`data-route="course/${attr(c.id)}"`,'small secondary')}</div></article>`;}
function homeView(){const td=today(),tasks=state.schedule.filter(t=>t.date===td).sort((a,b)=>a.time.localeCompare(b.time)),done=tasks.filter(t=>state.taskDone[t.id]).length,chapters=visibleCourses().flatMap(visibleChapters),allDone=chapters.filter(ch=>state.completedChapters[ch.id]).length,study=state.focusSessions.filter(s=>s.date===td).reduce((n,s)=>n+s.minutes,0),nearest=state.exams.filter(e=>e.date>=td).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time))[0],last=state.lastChapter&&chapterOf(state.lastChapter);const hasTasks=tasks.length>0, sessionCount=tasks.filter(t=>t.kind!=='exam').length;
 return `${pageHeader('أهلًا '+(state.settings.name||'بك')+'، جاهز لخطوة جديدة؟','كل موادك، وخطتك، وتقدمك… في مكان واحد.')}<section class="hero"><div>${badge('مساحة للفهم، ثم التدريب')}<h2>${hasTasks?`خطة اليوم واضحة. ابدأ بمهمة واحدة.`:'وقت مناسب لترتيب خطوتك القادمة.'}</h2><p>${hasTasks?`${sessionCount===1?'عندك جلسة مذاكرة واحدة اليوم.':sessionCount===0?'لا توجد جلسات مذاكرة اليوم.':`عندك ${fmt(sessionCount)} جلسات اليوم.`} افتح الشرح، اختبر فهمك، ثم راجع أخطاءك.`:'اختر مادة لتتابع مذاكرتك، أو أضف مهمة جديدة إلى جدولك.'}</p><div class="row wrap">${btn(tasks.some(t=>t.kind!=='exam'&&!t.optional&&!state.taskDone[t.id])?'ابدأ مذاكرة اليوم':tasks.some(t=>t.kind!=='exam')?'عرض مهام اليوم':last?'أكمل من حيث توقفت':'ابدأ المذاكرة','start-today')}${btn('عرض الجدول','go','data-route="calendar"','ghost')}</div></div><div class="hero-art" aria-hidden="true"><svg viewBox="0 0 130 130"><path d="M17 32h39c8 0 13 5 13 12v65c-7-9-17-13-30-13H17z" fill="#9e83ca"/><path d="M113 32H80c-7 0-11 5-11 12v65c7-9 17-13 30-13h14z" fill="#d2beef"/><path d="M30 50h22M30 63h22M30 76h15M82 50h18M82 63h18M82 76h12" stroke="#53436e" stroke-width="4" stroke-linecap="round"/></svg></div></section><div class="grid four"><div class="stat"><div class="stat-icon">${icon('book')}</div><div><div class="number">${fmt(visibleCourses().length)}</div><div class="label">مواد جاهزة للمذاكرة</div></div></div><div class="stat"><div class="stat-icon">${icon('quiz')}</div><div><div class="number">${fmt(availableCount())}</div><div class="label">أسئلة بشرح الإجابة</div></div></div><div class="stat"><div class="stat-icon">${icon('check')}</div><div><div class="number">${fmt(allDone)}<small> / ${fmt(chapters.length)}</small></div><div class="label">فصل أنجزته</div></div></div><div class="stat"><div class="stat-icon">${icon('timer')}</div><div><div class="number">${fmt(study)}</div><div class="label">دقائق تركيز اليوم</div></div></div></div><div class="dashboard-columns"><section><div class="section-heading"><h2>موادك الدراسية</h2><a href="#courses" class="small">كل المواد ←</a></div><div class="grid two">${visibleCourses().map(courseCard).join('')}</div>${courseOf('soc200')?'':`<div class="empty-course">${icon('folder')}<div><h3>النظرية الاجتماعية · جمع ٢٠٠</h3><p>مكانها في الجدول محفوظ. أضف ملفاتها ومحتواها عند توفرها.</p></div></div>`}</section><aside class="dashboard-side"><section class="card day-card"><div class="row between"><h2>مذاكرة اليوم</h2>${badge(`${fmt(done)} / ${fmt(tasks.length)}`)}</div><p class="small muted">${longDate(td)}</p><div class="mini-days">${Array.from({length:7},(_,i)=>{const d=new Date(td+'T12:00:00+03:00');d.setUTCDate(d.getUTCDate()+i-1);const k=dateKey(d,state.settings.timeZone);return `<button class="mini-day ${k===td?'selected':''}" data-action="calendar-day" data-date="${k}"><span>${new Intl.DateTimeFormat('ar-SA',{weekday:'short',timeZone:state.settings.timeZone}).format(d)}</span><b>${fmt(Number(k.slice(-2)))}</b></button>`;}).join('')}</div>${hasTasks?taskRows(tasks,true):'<p class="muted small">لا توجد مهام محددة لهذا اليوم.</p>'}<div class="day-footer">${progress(tasks.length?done/tasks.length*100:0)}<div class="row between" style="margin-top:15px"><span class="small muted">${state.ackDays[td]?'بدأت مذاكرتك اليوم ✓':'التذكير يبدأ من ٤ مساءً'}</span>${btn(state.ackDays[td]?'تم التأكيد':'بدأت المذاكرة','ack-today','',state.ackDays[td]?'small ghost':'small secondary')}</div></div></section>${nearest?`<section class="card exam-card"><p class="small muted" style="margin-bottom:14px">أقرب اختبار</p><div class="row"><div class="exam-date"><strong>${fmt(Number(nearest.date.slice(-2)))}</strong><span>${new Intl.DateTimeFormat('ar-SA-u-ca-gregory',{month:'short'}).format(new Date(nearest.date))}</span></div><div class="exam-detail"><h3>${esc(nearest.title||courseOf(nearest.courseId)?.title||'اختبار')}</h3><p>${longDate(nearest.date)} · ${shortTime(nearest.time)}</p></div></div></section>`:''}<section class="card exam-card"><div class="row">${icon('cards')}<h3>مراجعة قصيرة، أثر يبقى</h3></div><p class="small muted" style="margin:12px 0">${fmt(dueCards().length)} بطاقة تنتظر مراجعتك. قيّم تذكّرك لتعود البطاقة في وقت مناسب.</p>${btn('راجع البطاقات','go','data-route="flashcards"','small ghost')}</section></aside></div>`;
}
function coursesView(){return `${pageHeader('المواد الدراسية','المحتوى والأسئلة مرتبطة بمصادرك، ويمكنك إضافة مواد وفصول جديدة.')}<div class="grid two">${visibleCourses().map(courseCard).join('')}</div><div class="empty-course">${icon('folder')}<div><h3>أضف مادة في أي وقت</h3><p>الملاحظات والاختبارات والتقدم تبقى محفوظة عند توسعة المحتوى.</p></div>${btn('إضافة مادة','add-course','','small secondary')}</div>`;}
function courseView(id){const c=courseOf(id);if(!c)return empty('المادة غير موجودة','اختر مادة من قائمة المواد.');const p=chapterProgress(c),exam=state.exams.find(e=>e.courseId===id)||c.exam;return `<div class="breadcrumbs"><a href="#courses">المواد</a><span>←</span><span>${esc(c.code)}</span></div><div class="course-hero" style="--accent:${accent(c.id)}"><div class="course-code">${esc(c.code)}</div><h1>${esc(c.title)}</h1><p class="muted">${esc(c.description||'')}</p><div class="row wrap" style="margin-top:17px">${badge(`${fmt(p.total)} فصول / وحدات`)}${badge(`${fmt(c.chapters.reduce((n,ch)=>n+ch.questions.length,0))} سؤال`)}${badge(c.id==='econ211'?'محاكاة: ٢٠ اختيار + ٢٠ صح وخطأ':c.exam?.pattern==='mcq'?'تدريب اختيار من متعدد':'نمط مرن','outline')}${exam?.date?badge(`الاختبار ${longDate(exam.date,false)} · ${shortTime(exam.time)}`,'outline'):''}</div><div class="row wrap" style="margin-top:18px">${btn('اختبر فهمك','quiz-course',`data-id="${id}"`)}${btn('بطاقات المادة','flash-course',`data-id="${id}"`,'secondary')}${btn('تعديل بيانات المادة','edit-course',`data-id="${id}"`,'ghost')}</div></div>${c.scopeNote?`<div class="notice info" style="margin-bottom:22px">${esc(c.scopeNote)}</div>`:''}<div class="section-heading"><h2>الفصول والوحدات</h2><span>${fmt(p.done)} من ${fmt(p.total)} منجزة</span></div><div class="chapter-list">${visibleChapters(c).map(ch=>`<article class="chapter-card"><div class="chapter-number">${state.completedChapters[ch.id]?icon('check'):fmt(ch.number)}</div><div class="chapter-info"><h3>${esc(ch.title)}</h3><p>${esc(ch.description||'')}<br>${fmt(ch.questions.length)} سؤال · ${fmt((ch.flashcards||[]).length)} بطاقة ${ch.sourceStatus==='partial'?'· توجد ملاحظة على تغطية المصدر':''}</p></div><div class="chapter-actions">${btn('افتح الفصل','go',`data-route="chapter/${attr(ch.id)}/learn"`,'small secondary')}${btn('تدريب','quiz-chapter',`data-id="${attr(ch.id)}"`,'small ghost')}</div></article>`).join('')}</div>`;}
function readerView(id,tab='learn'){const ch=chapterOf(id);if(!ch)return empty('الفصل غير موجود','اختر فصلًا من موادك.');const c=courseOf(ch.courseId);state.lastChapter=id;save();const options=[['learn','الشرح'],['summary','الخلاصة'],['terms','المصطلحات'],['formulas','القوانين'],['examples','الأمثلة'],['compare','المقارنات'],['questions','تدريب الفصل'],['notes','ملاحظاتي'],['sources','المصادر']];let content='';
 if(tab==='learn')content=(ch.sections||[]).map((s,i)=>`<article class="reader-section" id="section-${attr(s.id||i)}"><div class="row between" style="align-items:flex-start"><h2>${esc(s.title)}</h2><button class="icon-button ${state.favorites[s.id||id+'-'+i]?'lavender':''}" data-action="favorite" data-id="${attr(s.id||id+'-'+i)}" aria-label="${state.favorites[s.id]?'إزالة من المفضلة':'حفظ في المفضلة'}">${state.favorites[s.id||id+'-'+i]?'★':'☆'}</button></div><div class="prose" dir="auto">${markdown(s.body)}</div>${sourceLinks(ch,s.sourceIds||[])}<label class="field-inline" style="margin-top:18px"><input type="checkbox" data-section="${attr(s.id||id+'-'+i)}" ${state.completedSections[s.id||id+'-'+i]?'checked':''}> فهمت هذا الجزء</label></article>`).join('')||empty('ابدأ كتابة شرح الفصل','أضف المحتوى من إدارة المحتوى.');
 if(tab==='summary')content=`<section class="reader-section"><h2>الخلاصة التي ترجع لها سريعًا</h2><div class="key-points">${(ch.keyPoints||[]).map(k=>`<div class="key-point">${esc(k)}</div>`).join('')||'<p class="muted">لا يوجد ملخص مستقل لهذا الفصل.</p>'}</div></section>`;
 if(tab==='terms')content=`<section class="reader-section"><h2>المصطلح ومعناه</h2><dl>${(ch.terms||[]).map(t=>`<div class="term"><dt dir="auto">${esc(t.term)}</dt><dd>${esc(t.definition)}${sourceLinks(ch,t.sourceIds||[])}</dd></div>`).join('')||'<p class="muted">لا توجد مصطلحات مستقلة مضافة.</p>'}</dl></section>`;
 if(tab==='formulas')content=(ch.formulas||[]).map(formula=>formulaCard(formula,ch)).join('')||empty('هذا الفصل مفاهيمي','انتقل إلى الشرح أو المقارنات لتثبيت العلاقات الأساسية.');
 if(tab==='examples')content=(ch.examples||[]).map(ex=>`<section class="reader-section"><h2>${esc(ex.title)}</h2><p class="prose" dir="auto">${esc(ex.problem)}</p><ol class="example-steps">${(ex.steps||[]).map(s=>`<li dir="auto">${esc(s)}</li>`).join('')}</ol><div class="answer-box" dir="auto">${esc(ex.answer)}</div>${sourceLinks(ch,ex.sourceIds||[])}</section>`).join('')||empty('التطبيق داخل أسئلة الفصل','افتح تدريب الفصل للحصول على مواقف وأسئلة مع تفسير الإجابة.',btn('ابدأ التدريب','quiz-chapter',`data-id="${id}"`));
 if(tab==='compare')content=(ch.comparisons||[]).map(t=>`<section class="reader-section"><h2>${esc(t.title)}</h2><div class="table-wrap"><table><thead><tr>${t.headers.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${t.rows.map(row=>`<tr>${row.map(x=>`<td dir="auto">${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>`).join('')||empty('المقارنات ضمن الشرح','راجع التعريفات والعلاقات في قسم الشرح.');
 if(tab==='questions')content=`<section class="reader-section"><h2>${fmt(ch.questions.length)} سؤالًا لتثبيت الفصل</h2><p class="muted">تدرّب مع شرح فوري، أو اختر اختبارًا تظهر نتيجته عند التسليم.</p><div class="row wrap" style="margin-top:20px">${btn('تدريب سريع · ١٠ أسئلة','quick-practice',`data-id="${id}"`)}${btn('تخصيص الاختبار','quiz-chapter',`data-id="${id}"`,'secondary')}${btn('بطاقات الفصل','flash-chapter',`data-id="${id}"`,'ghost')}</div><div class="bar-chart">${['easy','medium','hard'].map(d=>{const count=ch.questions.filter(q=>q.difficulty===d).length;return `<div class="bar-row"><span>${{easy:'أساسي',medium:'تطبيق',hard:'تحدٍّ'}[d]}</span>${progress(ch.questions.length?count/ch.questions.length*100:0)}<b>${fmt(count)}</b></div>`;}).join('')}</div></section>`;
 if(tab==='notes')content=`<section class="reader-section"><h2>ملاحظاتك على هذا الفصل</h2><p class="small muted" style="margin-bottom:14px">تُحفظ تلقائيًا وتبقى مستقلة عن تحديثات المنهج.</p><textarea id="chapter-notes" data-chapter="${id}" style="min-height:330px" placeholder="اكتب الفكرة بكلماتك، أو دوّن نقطة تحتاج ترجع لها…">${esc(state.notes[id]||'')}</textarea></section>`;
 if(tab==='sources')content=`<section class="reader-section"><h2>مصادر هذا الفصل</h2><p class="small muted" style="margin-bottom:18px">أرقام PDF تشير إلى ترتيب الصفحات في الملف، والأرقام المطبوعة إلى ترقيم الكتاب. الأسئلة المؤلفة للتدريب مرتبطة بهذه المصادر.</p><div class="source-list">${(ch.sources||[]).map(s=>`<div class="source-card"><h3>${esc(s.title||s.fileName)}</h3><p>${esc(s.fileName||'')}${s.page?' · PDF '+esc(s.page):''}${s.printedPage?' · المطبوعة '+esc(s.printedPage):''}${s.objective?' · LO '+esc(s.objective):''}</p>${s.note?`<p>${esc(s.note)}</p>`:''}${s.libraryFileId?`<a class="source-link" href="${libraryURL(s.libraryFileId)}" target="_blank" rel="noopener noreferrer">فتح الملف الأصلي ↗</a>`:''}</div>`).join('')}</div></section>`;
 return `<div class="breadcrumbs"><a href="#courses">المواد</a><span>←</span><a href="#course/${c.id}">${esc(c.code)}</a><span>←</span><span>الفصل ${fmt(ch.number)}</span></div><div class="page-header"><div><h1>${esc(ch.title)}</h1><p>${esc(c.title)}</p></div><div class="row wrap">${btn(state.completedChapters[id]?'مكتمل ✓':'أنهيت الفصل','complete-chapter',`data-id="${id}"`,state.completedChapters[id]?'small success':'small secondary')}<button class="icon-button" data-action="print" aria-label="طباعة الفصل">⎙</button></div></div>${ch.coverageNote?`<div class="notice ${ch.sourceStatus==='partial'?'':'info'}" style="margin-bottom:17px">${esc(ch.coverageNote)}</div>`:''}<nav class="tabs" aria-label="أقسام الفصل">${options.map(([v,label])=>`<button class="tab ${v===tab?'active':''}" data-action="go" data-route="chapter/${id}/${v}" ${v===tab?'aria-current="page"':''}>${label}</button>`).join('')}</nav><div class="reader-layout"><div class="reader">${content}</div><aside class="reader-toc"><h3>في هذا الفصل</h3>${tab==='learn'?(ch.sections||[]).map((s,i)=>`<a href="#chapter/${id}/learn" data-action="scroll-section" data-id="${attr(s.id||i)}">${esc(s.title)}</a>`).join(''):`<p class="small muted" style="margin:15px 0">يمكنك التنقل بين أقسام الفصل من الشريط أعلاه.</p>`}<div style="margin-top:20px">${btn('اختبر فهمك','quiz-chapter',`data-id="${id}"`,'small secondary')}</div><p class="small muted" style="margin-top:14px">إكمال الفصل يتطلب تأكيدك؛ فتحه وحده لا يرفع الإنجاز.</p></aside></div>`;
}
function libraryURL(id){return `https://chatgpt.com/library?file_id=${encodeURIComponent(id)}&account_id=d2372dc8-4ba4-4959-a308-5142979fd5af`;}
function formulaCard(f,ch){return `<article class="formula"><div class="row between"><h3>${esc(f.name)}</h3>${badge(courseOf(ch.courseId)?.code||'')}</div><div class="expression">${esc(f.expression)}</div>${f.variables?`<p><strong>الرموز:</strong> ${esc(typeof f.variables==='object'?Object.entries(f.variables).map(([k,v])=>k+': '+v).join(' · '):f.variables)}</p>`:''}${f.when?`<p style="margin-top:10px"><strong>متى تستخدمه؟</strong> ${esc(f.when)}</p>`:''}${f.example?`<p style="margin-top:10px"><strong>مثال:</strong> ${esc(f.example)}</p>`:''}${sourceLinks(ch,f.sourceIds||[])}</article>`;}

function quizSetupView(courseId='',chapterId=''){if(quiz)return activeQuizView();const c=courseOf(courseId)||visibleCourses()[0];if(!c)return empty('أضف مادة أولًا','تحتاج أسئلة لبدء التدريب.');return `${pageHeader('اختبر فهمك','اختيار عشوائي للأسئلة والخيارات، مع شرح مرجعي لكل إجابة.')}<div class="quiz-layout"><form class="card" id="quiz-form" data-submit="start-quiz"><div class="form-row">${field('المادة',select('courseId',visibleCourses().map(c=>[c.id,c.code+' — '+c.title]),c.id,'id="quiz-course"'))}${field('طريقة الحل',select('mode',[['practice','تدريب — شرح بعد كل إجابة'],['exam','اختبار — التصحيح بعد التسليم']],'practice'))}</div><div id="quiz-course-fields">${quizCourseFields(c,chapterId)}</div><div class="form-row">${field('عدد الأسئلة','<input name="count" type="number" min="1" max="200" value="20" required>')}${field('المستوى',select('difficulty',[['all','كل المستويات'],['easy','أساسي'],['medium','تطبيق'],['hard','تحدٍّ']]))}</div><div class="form-row">${field('الوقت بالدقائق (٠ = دون مؤقت)','<input name="minutes" type="number" min="0" max="240" value="0" required>')}${field('أنواع الأسئلة',select('type',c.id==='econ211'||c.exam?.pattern==='flexible'?[['mixed','اختيار + صح وخطأ'],['mcq','اختيار فقط'],['tf','صح وخطأ فقط']]:[['mcq','اختيار من متعدد']],c.exam?.pattern==='mcq'?'mcq':'mixed','id="quiz-type"'))}</div><p class="form-hint" style="margin-bottom:18px">تُحفظ المحاولة عند كل إجابة ويمكنك متابعة الاختبار بعد إعادة فتح الصفحة. الوقت يستمر إذا اخترت مؤقتًا.</p><button class="btn" type="submit">ابدأ الاختبار ${icon('arrow')}</button></form><aside><section class="card"><h2>تدرّب بهدف واضح</h2><div class="stack" style="margin-top:17px"><p class="small muted">ابدأ بالشرح، ثم اختبر فكرة محددة. ارجع للمصدر عند الخطأ، وبعدها جرّب سؤالًا مرتبطًا بالفكرة.</p><div class="notice info">محاكاة قصد ٢١١ تلتزم بتركيبة ٢٠ اختيارًا و٢٠ صح وخطأ.</div><p class="small muted">الأعداد والأنماط لبقية المواد أدوات تدريب قابلة للتعديل؛ نمط سلم النهائي لم يُؤكد.</p>${btn('راجع أخطائي','go','data-route="mistakes"','small secondary')}</div></section>${state.attempts.length?`<section class="card" style="margin-top:18px"><h3>آخر محاولة</h3><p class="metric-big">${fmt(state.attempts.at(-1).score)}%</p><p class="small muted">${esc(state.attempts.at(-1).title)}</p>${btn('عرض النتيجة','result',`data-id="${attr(state.attempts.at(-1).id)}"`,'small ghost')}</section>`:''}</aside></div>`;}
function quizCourseFields(c,chapterId=''){return `${c.id==='econ211'?`<label class="field-inline"><input name="official211" id="official211" type="checkbox"> محاكاة قصد ٢١١: ٢٠ اختيار + ٢٠ صح وخطأ</label>`:''}<div class="field"><label>الفصول المشمولة <span class="small muted">(تركها فارغة يشمل المادة كاملة)</span></label><div class="filter-chips">${visibleChapters(c).map(ch=>`<label class="chip"><input type="checkbox" name="chapterIds" value="${attr(ch.id)}" ${ch.id===chapterId?'checked':''}> ${esc(ch.number)} · ${esc(ch.title)}</label>`).join('')}</div></div>`;}
function activeQuizView(){if(!quiz)return quizSetupView();const item=quiz.items[quiz.index],q=questionFor(item);if(!q)return empty('تغير مصدر هذا السؤال','سلّم المحاولة لحفظ ما أنجزته.',btn('إنهاء المحاولة','finish-quiz'));const ch=chapterOf(q.chapterId),isEnglish=q.language==='en',feedback=item.checked&&quiz.mode==='practice';return `${pageHeader(quiz.title,quiz.mode==='practice'?'وضع التدريب: تظهر لك الفكرة بعد التحقق من إجابتك.':'وضع الاختبار: تظهر الإجابات بعد التسليم.',btn('حفظ والخروج','leave-quiz','','small ghost'))}<div class="quiz-layout"><section class="quiz-panel"><div class="row between"><div class="row wrap">${badge(`السؤال ${fmt(quiz.index+1)} من ${fmt(quiz.items.length)}`)}${badge({easy:'أساسي',medium:'تطبيق',hard:'تحدٍّ'}[q.difficulty]||'تطبيق','outline')}</div><button class="icon-button ${item.flagged?'amber':''}" data-action="flag-question" aria-label="تعليم السؤال للمراجعة">⚑</button></div><p class="small muted" style="margin-top:17px">${esc(courseOf(q.courseId)?.code)} · ${esc(ch?.title)} · ${esc(q.concept||'')}</p><div dir="${isEnglish?'ltr':'rtl'}"><h2 class="quiz-heading">${esc(q.prompt)}</h2>${item.order.map((oi,i)=>`<button class="question-option ${item.answer===oi?'selected':''} ${feedback&&(oi===q.answer)?'correct':''} ${feedback&&item.answer===oi&&oi!==q.answer?'incorrect':''}" data-action="answer" data-index="${oi}" ${feedback?'disabled':''}><span class="option-letter">${isEnglish?'ABCDЕF'[i]:['أ','ب','ج','د','هـ','و'][i]}</span><span>${esc(q.options[oi])}</span></button>`).join('')}</div>${feedback?questionFeedback(q,item.answer):''}<div class="quiz-controls">${btn('السابق','quiz-prev',quiz.index===0?'disabled':'','secondary')}<div class="row wrap">${quiz.mode==='practice'&&!feedback?btn('تحقق من الإجابة','check-answer',item.answer===null?'disabled':''):''}${quiz.index<quiz.items.length-1?btn('التالي ←','quiz-next','','secondary'):btn('عرض النتيجة','confirm-finish')}</div></div></section><aside class="quiz-sidebar"><section class="card"><div class="row between"><h3>${quiz.deadline?'الوقت المتبقي':'محاولتك الحالية'}</h3>${quiz.deadline?'<span class="quiz-timer" id="quiz-clock">--:--</span>':''}</div><p class="small muted" style="margin-top:8px">${fmt(quiz.items.filter(i=>i.answer!==null).length)} إجابة من ${fmt(quiz.items.length)}</p><div class="quiz-grid">${quiz.items.map((it,i)=>`<button class="${it.answer!==null?'answered':''} ${i===quiz.index?'current':''} ${it.flagged?'flagged':''}" data-action="quiz-jump" data-index="${i}" aria-label="السؤال ${i+1}${it.answer!==null?'، تمت الإجابة':''}">${fmt(i+1)}</button>`).join('')}</div><p class="small muted">الإطار الذهبي يعني سؤالًا علّمته للمراجعة.</p><div style="margin-top:18px">${btn('تسليم المحاولة','confirm-finish','','small ghost')}</div></section></aside></div>`;}
function questionFeedback(q,answer){const ok=answer===q.answer,ch=chapterOf(q.chapterId);return `<div class="feedback ${ok?'':'wrong'}"><h3>${ok?'إجابة صحيحة ✓':'راجع الفكرة'}</h3><p dir="auto"><strong>${esc(q.options[q.answer])}</strong></p><p>${esc(q.explanation)}</p>${!ok&&answer!==null&&q.optionExplanations?.[answer]?`<p style="margin-top:10px"><strong>لماذا اختيارك غير دقيق؟</strong> ${esc(q.optionExplanations[answer])}</p>`:''}${sourceLinks(ch,q.sourceIds||[])}</div>`;}
function resultView(result){if(!result)return empty('لا توجد نتيجة','ابدأ اختبارًا لتحصل على تحليل إجاباتك.');return `${pageHeader('نتيجة محاولتك',result.title)}<section class="result-hero"><div class="score-ring" style="--progress:${result.score}%"><b>${fmt(result.score)}%</b><small>نسبة الإجابات الصحيحة</small></div><h2>${result.score>=85?'فهم جيد، ثبّت نقاط القوة':result.score>=60?'تقدم واضح، وهذه فرصتك للتحسين':'حددت نقاط البداية؛ راجعها خطوة خطوة'}</h2><div class="result-summary"><span class="green"><strong>${fmt(result.correct)}</strong>صحيحة</span><span class="red"><strong>${fmt(result.wrong)}</strong>خاطئة</span><span class="amber"><strong>${fmt(result.unanswered)}</strong>دون إجابة</span></div><div class="row wrap" style="justify-content:center">${btn('تدريب على أخطاء المحاولة','retry-result',`data-id="${attr(result.id)}"`)}${btn('أسئلة مرتبطة بالأخطاء','related-result',`data-id="${attr(result.id)}"`,'secondary')}${btn('اختبار جديد','go','data-route="quiz"','ghost')}</div></section><section class="card"><h2>الفهم بحسب الفصل</h2><div class="bar-chart">${Object.entries(result.chapters).map(([id,s])=>`<div class="bar-row"><span>${esc(chapterOf(id)?.title||id)}</span>${progress(s.correct/s.total*100)}<b>${fmt(Math.round(s.correct/s.total*100))}%</b></div>`).join('')}</div></section><div class="section-heading"><h2>مراجعة الإجابات</h2><span>افتح السؤال لقراءة السبب والمصدر</span></div>${result.rows.map((r,i)=>{const q=r.question||questionMap.get(r.questionId);if(!q)return'';return `<details class="review-item" ${!r.ok?'open':''}><summary><span class="${r.ok?'green':r.unanswered?'amber':'red'}">${r.ok?'✓':r.unanswered?'○':'×'}</span> ${fmt(i+1)} · <span dir="auto">${esc(q.prompt)}</span></summary><div class="review-body"><div class="answer-line" dir="auto"><strong>إجابتك: </strong>${r.answer===null?'لم تُجب':esc(q.options[r.answer])}</div>${questionFeedback(q,r.answer)}<div class="row wrap" style="margin-top:12px">${btn('افتح الشرح','go',`data-route="chapter/${attr(q.chapterId)}/learn"`,'small ghost')}<button class="text-button" data-action="favorite" data-id="${attr(q.id)}">${state.favorites[q.id]?'★ محفوظ':'☆ حفظ السؤال'}</button></div></div></details>`;}).join('')}`;}

function calendarView(){const [year,month]=calendarMonth.split('-').map(Number),first=new Date(Date.UTC(year,month-1,1)),days=new Date(Date.UTC(year,month,0)).getUTCDate(),offset=first.getUTCDay(),tasks=state.schedule.filter(t=>t.date===selectedDay).sort((a,b)=>a.time.localeCompare(b.time)),done=tasks.filter(t=>state.taskDone[t.id]).length,total=tasks.filter(t=>t.kind!=='exam'&&!t.optional).reduce((n,t)=>n+(t.minutes||0),0);return `${pageHeader('جدول المذاكرة','الخطة اليومية موزعة على جلسات واضحة، ويمكن تعديلها حسب تقدمك.',btn('أضف جلسة','add-task','','small secondary'))}<div class="calendar-layout"><aside><section class="card calendar-month"><div class="row between"><button class="icon-button" data-action="month-prev" aria-label="الشهر السابق">‹</button><h3>${new Intl.DateTimeFormat('ar-SA-u-ca-gregory',{month:'long',year:'numeric',timeZone:'UTC'}).format(first)}</h3><button class="icon-button" data-action="month-next" aria-label="الشهر التالي">›</button></div><div class="month-grid">${['ح','ن','ث','ر','خ','ج','س'].map(x=>`<span class="weekday">${x}</span>`).join('')}${'<span></span>'.repeat(offset)}${Array.from({length:days},(_,i)=>{const d=`${calendarMonth}-${String(i+1).padStart(2,'0')}`,scheduled=state.schedule.some(t=>t.date===d);return `<button class="${d===selectedDay?'selected':''} ${d===today()?'today':''} ${scheduled?'scheduled':''}" data-action="select-day" data-date="${d}">${fmt(i+1)}</button>`;}).join('')}</div><div class="row between" style="margin-top:20px"><span class="small muted">● يوم فيه مهام</span><button class="text-button" data-action="calendar-today">اليوم</button></div></section><section class="card" style="margin-top:18px"><h3>مواعيد الاختبارات</h3>${state.exams.slice().sort((a,b)=>a.date.localeCompare(b.date)).map(ex=>`<div style="padding:14px 0;border-bottom:1px solid var(--line)"><div class="small">${esc(ex.title||courseOf(ex.courseId)?.title||ex.courseId)}</div><p class="small muted">${longDate(ex.date,false)} · ${shortTime(ex.time)}</p></div>`).join('')}<button class="text-button" data-action="go" data-route="settings">تعديل المواعيد ←</button></section></aside><section><div class="schedule-toolbar"><div><h2>${longDate(selectedDay)}</h2><p class="small muted">${fmt(tasks.length)} مهام · ${fmt(total/60)} ساعة دراسة أساسية</p></div><div class="row">${btn('نقل غير المنجز','reschedule','','small ghost')}${btn('بدأت اليوم','ack-today','','small secondary')}</div></div><div class="card">${tasks.length?taskRows(tasks):empty('مساحة ليومك','لا توجد جلسات في هذا اليوم. أضف جلسة أو انقل إليه مهامًا من يوم آخر.',btn('إضافة جلسة','add-task','','small secondary'))}</div><div class="day-progress"><div class="progress-label"><span>إنجاز اليوم</span><b>${fmt(done)} / ${fmt(tasks.length)}</b></div>${progress(tasks.length?done/tasks.length*100:0)}</div><div class="notice info" style="margin-top:20px">ابدأ بالجلسات الأساسية. المراجعات المعلّمة «اختيارية» حسب وقتك. لجلسات جمع ٢٠٠، استخدم مواد شعبتك.</div></section></div>`;}
function allCards(courseId='',chapterId=''){return visibleCourses().filter(c=>!courseId||c.id===courseId).flatMap(c=>visibleChapters(c).filter(ch=>!chapterId||ch.id===chapterId).flatMap(ch=>(ch.flashcards||[]).map(card=>({...card,courseId:c.id,chapterId:ch.id}))));}
function dueCards(courseId='',chapterId=''){const now=Date.now();return allCards(courseId,chapterId).filter(c=>!state.cards[c.id]||Date.parse(state.cards[c.id].dueAt)<=now);}
function flashcardsView(){if(reviewQueue.length)return flashcardSessionView();const all=allCards(),due=dueCards();return `${pageHeader('بطاقات المراجعة','اقرأ الوجه، استرجع الإجابة من ذاكرتك، ثم قيّم تذكّرك.')}<section class="hero"><div>${badge('مراجعة متباعدة')}<h2>${fmt(due.length)} بطاقة مستحقة للمراجعة</h2><p>تتغير مواعيد المراجعة بناءً على تقييمك. البطاقة الصعبة تعود أسرع، والتي أتقنتها تنتظر مدة أطول.</p>${btn('ابدأ بالمستحق','start-cards')}</div><div class="hero-art">${icon('cards')}</div></section><div class="grid two">${visibleCourses().map(c=>{const cards=allCards(c.id),d=dueCards(c.id);return `<div class="card"><div class="course-code" style="color:${accent(c.id)}">${esc(c.code)}</div><h2>${esc(c.title)}</h2><p class="muted small" style="margin:12px 0">${fmt(cards.length)} بطاقة · ${fmt(d.length)} مستحقة</p><div class="row wrap">${btn('مراجعة المستحق','start-cards',`data-course="${c.id}"`,'small secondary')}${btn('تصفح جميع البطاقات','start-cards',`data-course="${c.id}" data-all="1"`,'small ghost')}</div></div>`;}).join('')}</div>`;}
function flashcardSessionView(){const card=reviewQueue[reviewIndex];if(!card){reviewQueue=[];return flashcardsView();}const ch=chapterOf(card.chapterId);return `${pageHeader('جلسة مراجعة البطاقات',`${courseOf(card.courseId)?.code} · ${ch?.title}`,btn('إنهاء الجلسة','end-cards','','small ghost'))}<div class="review-queue"><div class="progress-label"><span>البطاقة ${fmt(reviewIndex+1)} من ${fmt(reviewQueue.length)}</span><span>اضغط البطاقة أو مفتاح المسافة</span></div>${progress(reviewIndex/reviewQueue.length*100)}<button class="flashcard" style="margin-top:23px" data-action="flip-card" aria-label="قلب البطاقة"><span class="card-side">${reviewRevealed?'الإجابة':'استرجع من ذاكرتك'}</span><div class="${reviewRevealed?'flashcard-answer':''}" dir="auto">${esc(reviewRevealed?card.back:card.front)}</div><small>${reviewRevealed?'كيف كان تذكّرك؟':'فكّر بالإجابة قبل إظهارها'}</small></button>${reviewRevealed?`<div class="flash-controls">${[['again','لم أتذكر','بعد ١٠ دقائق'],['hard','بصعوبة','موعد قريب'],['good','تذكرت','بعد يومين أو أكثر'],['easy','بسهولة','بعد ٤ أيام أو أكثر']].map(([v,l,h])=>`<button class="rating-button" data-action="rate-card" data-rating="${v}">${l}<small>${h}</small></button>`).join('')}</div>${sourceLinks(ch,card.sourceIds||[])}`:btn('أظهر الإجابة','flip-card','','secondary')}<div class="row between" style="margin-top:20px">${btn('افتح الفصل','go',`data-route="chapter/${attr(card.chapterId)}/learn"`,'small ghost')}${btn('تخطّ البطاقة','skip-card','','small ghost')}</div></div>`;}
function mistakesView(){const wrong=[...questionMap.values()].filter(q=>state.questionStats[q.id]?.needsReview);const fav=[...questionMap.values()].filter(q=>state.favorites[q.id]);return `${pageHeader('دفتر الأخطاء والمفضلة','إجابتك الصحيحة في محاولة جديدة تُخرج السؤال من قائمة المراجعة.',btn('تدريب على الأخطاء','practice-mistakes','','small secondary'))}<div class="grid three"><div class="stat"><div class="stat-icon">${icon('mistakes')}</div><div><b class="number">${fmt(wrong.length)}</b><div class="label">أسئلة تحتاج مراجعة</div></div></div><div class="stat"><div class="stat-icon">${icon('star')}</div><div><b class="number">${fmt(fav.length)}</b><div class="label">أسئلة محفوظة</div></div></div><div class="stat"><div class="stat-icon">${icon('check')}</div><div><b class="number">${fmt(Object.values(state.questionStats).filter(q=>q.wrong>(q.dismissedWrong||0)&&!q.needsReview).length)}</b><div class="label">أخطاء صححتها</div></div></div></div><div class="section-heading"><h2>أفكار تحتاج تثبيتًا</h2></div>${wrong.length?wrong.map(q=>`<details class="review-item"><summary><span class="red">↺</span> <span dir="auto">${esc(q.prompt)}</span></summary><div class="review-body"><p class="small muted">${esc(courseOf(q.courseId)?.code)} · ${esc(q.concept)}</p>${questionFeedback(q,state.questionStats[q.id].lastAnswer)}<div class="row wrap" style="margin-top:14px">${btn('سؤال مرتبط بالفكرة','related-question',`data-id="${q.id}"`,'small secondary')}${btn('افتح الفصل','go',`data-route="chapter/${q.chapterId}/learn"`,'small ghost')}</div></div></details>`).join(''):empty('لا توجد أخطاء معلقة','نتائج اختباراتك ستجمع هنا الأفكار التي تحتاج مراجعة.',btn('ابدأ اختبارًا','go','data-route="quiz"','small secondary'))}<div class="section-heading"><h2>الأسئلة المحفوظة</h2></div>${fav.map(q=>`<div class="review-item"><p dir="auto">${esc(q.prompt)}</p><div class="row between" style="margin-top:10px"><span class="small muted">${esc(q.concept)}</span>${btn('افتح السؤال','show-question',`data-id="${q.id}"`,'small ghost')}</div></div>`).join('')||'<p class="muted">احفظ سؤالًا بالنجمة أثناء مراجعة النتيجة ليظهر هنا.</p>'}<div class="section-heading"><h2>أجزاء شرح محفوظة</h2></div>${visibleCourses().flatMap(c=>c.chapters.flatMap(ch=>(ch.sections||[]).filter(s=>state.favorites[s.id]).map(s=>`<div class="review-item"><div class="row between"><div><h3>${esc(s.title)}</h3><p class="small muted">${esc(c.code)} · ${esc(ch.title)}</p></div>${btn('فتح','open-section',`data-chapter="${ch.id}" data-id="${attr(s.id)}"`,'small ghost')}</div></div>`))).join('')||'<p class="muted">استخدم النجمة بجانب عنوان أي جزء من الشرح.</p>'}`;}

function formulasView(){return `${pageHeader('القوانين والحاسبات','القانون، وقت استخدامه، وخطوات تطبيقه في مكان واحد.')}<nav class="tabs"><button class="tab active" data-action="calc-tab" data-tab="formulas">مكتبة القوانين</button><button class="tab" data-action="calc-tab" data-tab="calculators">حاسبات تعليمية</button></nav><div id="formula-content">${formulaLibrary()}</div>`;}
function formulaLibrary(){const items=visibleCourses().flatMap(c=>visibleChapters(c).flatMap(ch=>(ch.formulas||[]).map(f=>({f,ch:{...ch,courseId:c.id}}))));return `<div class="filters">${field('تصفية حسب المادة',select('formula-course',[['','كل المواد'],...visibleCourses().map(c=>[c.id,c.title])],'','id="formula-course"'))}</div><div id="formula-list">${items.map(({f,ch})=>`<div data-formula-course="${ch.courseId}">${formulaCard(f,ch)}</div>`).join('')||empty('لا توجد قوانين مستقلة','يمكن إضافة القوانين داخل أي فصل من إدارة المحتوى.')}</div>`;}
function calculatorView(){return `<div class="grid two"><form class="card" data-submit="calculate" id="calculator-form"><h2 style="margin-bottom:17px">حاسبة مع خطوات الحل</h2>${field('نوع المسألة',select('kind',[['npv','صافي القيمة الحالية NPV ومعدل العائد IRR'],['time','القيمة الحالية والمستقبلية'],['payback','فترة الاسترداد البسيطة'],['breakeven','كمية التعادل'],['multiplier','مضاعف النقود وعرض النقود']],'npv','id="calc-kind"'))}<div id="calc-inputs">${calculatorInputs('npv')}</div><button class="btn" type="submit">احسب واشرح</button><div id="calc-output"></div></form><section class="card"><h2>قبل التعويض</h2><div class="key-points" style="margin-top:18px"><div class="key-point">وحّد الفترة الزمنية: المعدل السنوي يقابله تدفق سنوي.</div><div class="key-point">أدخل المعدلات كنسب مئوية؛ ١٠ يعني ١٠٪.</div><div class="key-point">في NPV يبدأ التسلسل بتكلفة الاستثمار سالبة عند الزمن صفر، ثم صافي تدفقات السنوات.</div><div class="key-point">IRR هنا للتدفقات التقليدية: تكلفة أولى سالبة ثم تدفقات غير سالبة. الحالات الأخرى قد تعطي أكثر من حل.</div><div class="key-point">فترة الاسترداد البسيطة تفترض توزيع تدفق السنة الأخيرة بانتظام، ولا تخصم التدفقات.</div></div></section></div>`;}
function numInput(name,value,step='any'){return `<input name="${name}" type="number" step="${step}" value="${value}" required>`;}
function calculatorInputs(kind){if(kind==='npv')return field('معدل الخصم ٪',numInput('rate',10))+field('التدفقات من السنة صفر — كل تدفق في سطر','<textarea name="flows" dir="ltr" required>-10000\n4000\n4000\n4000</textarea>','يمكن فصلها بفاصلة منقوطة. لا تستخدم فاصلة واحدة للفصل بين التدفقات.');if(kind==='time')return field('المبلغ',numInput('amount',10000))+field('معدل الفترة ٪',numInput('rate',10))+field('عدد الفترات',numInput('periods',3));if(kind==='payback')return field('تكلفة الاستثمار الأولية (موجبة)',numInput('initial',10000))+field('صافي تدفقات السنوات — كل تدفق في سطر','<textarea name="flows" dir="ltr" required>3000\n4000\n5000</textarea>','يمكن فصل التدفقات بفاصلة منقوطة؛ تُقبل فواصل الآلاف داخل كل رقم.');if(kind==='breakeven')return field('التكاليف الثابتة',numInput('fixed',50000))+field('سعر بيع الوحدة',numInput('price',100))+field('التكلفة المتغيرة للوحدة',numInput('variable',60));return field('الاحتياطي الإلزامي r ٪',numInput('reserve',10))+field('نسبة النقد إلى الودائع c ٪',numInput('currency',20))+field('نسبة الاحتياطي الفائض إلى الودائع e ٪',numInput('excess',0))+field('القاعدة النقدية MB',numInput('base',100000));}
function focusView(){const remaining=timer?timerRemaining():state.settings.focusMinutes*60;return `${pageHeader('جلسة تركيز','جلسة واحدة، هدف محدد. سجّل الوقت الفعلي الذي قضيته في المذاكرة.')}<div class="focus-layout"><section class="card"><div class="focus-presets">${[25,45,60].map(m=>btn(fmt(m)+' دقيقة','focus-preset',`data-minutes="${m}" ${timer?'disabled':''}`,'small secondary '+(state.settings.focusMinutes===m?'active':''))).join('')}</div><div class="focus-face"><span class="small muted" id="focus-label">${timer?timer.paused?'متوقفة مؤقتًا':'جلسة جارية':'جاهز للبدء'}</span><b class="focus-clock" id="focus-clock">${clockText(remaining)}</b><small>${timer?.courseId?esc(courseOf(timer.courseId)?.title||'جلسة عامة'):'اختر المادة وابدأ'}</small></div><div class="form-row">${field('المادة',select('focus-course',[['','جلسة عامة'],...visibleCourses().map(c=>[c.id,c.title])],timer?.courseId||'','id="focus-course" '+(timer?'disabled':'')))}${field('هدف الجلسة',`<input id="focus-goal" placeholder="مثلًا: أفهم مضاعف النقود" value="${attr(timer?.goal||'')}" ${timer?'disabled':''}>`)}</div><div class="focus-actions">${!timer?btn('ابدأ التركيز','focus-start'):btn(timer.paused?'استئناف':'إيقاف مؤقت','focus-toggle')}${timer?btn('إنهاء وحفظ الوقت الفعلي','focus-stop','','secondary'):''}</div><p class="small muted" style="text-align:center">يمكنك التنقل بين الفصول أثناء عمل المؤقت. يظل ظاهرًا أسفل الشاشة.</p></section><div class="section-heading"><h2>جلساتك الأخيرة</h2></div><div class="card">${state.focusSessions.slice(-10).reverse().map(s=>`<div class="focus-log">${icon('timer')}<div><h3 class="small">${esc(s.goal||courseOf(s.courseId)?.title||'جلسة تركيز')}</h3><p class="small muted">${longDate(s.date,false)} · ${mins(s.minutes)}</p></div>${badge(s.completed?'مكتملة':'وقت فعلي',s.completed?'green':'outline')}</div>`).join('')||'<p class="muted">لا توجد جلسات مسجلة بعد.</p>'}</div></div>`;}
function statsView(){const attempts=state.attempts,rows=attempts.flatMap(a=>a.rows),accuracy=rows.length?Math.round(rows.filter(r=>r.ok).length/rows.length*100):0,totalMinutes=state.focusSessions.reduce((n,s)=>n+s.minutes,0),days=Array.from({length:7},(_,i)=>{const d=new Date(today()+'T12:00:00+03:00');d.setUTCDate(d.getUTCDate()-6+i);const key=dateKey(d,state.settings.timeZone);return {key,minutes:state.focusSessions.filter(s=>s.date===key).reduce((n,s)=>n+s.minutes,0)};});return `${pageHeader('تقدمك في المذاكرة','أرقام من جلساتك ومحاولاتك الفعلية.')}<div class="grid four">${[[attempts.length,'محاولة مكتملة'],[Object.keys(state.questionStats).length,'أسئلة أجبت عنها'],[accuracy+'%','دقة جميع المحاولات'],[totalMinutes,'دقائق تركيز مسجلة']].map(([n,l])=>`<div class="stat"><div><div class="number">${typeof n==='number'?fmt(n):fmt(accuracy)+'%'}</div><div class="label">${l}</div></div></div>`).join('')}</div><div class="grid two" style="margin-top:22px"><section class="card"><h2>إنجاز المواد</h2><div class="bar-chart">${visibleCourses().map(c=>{const p=chapterProgress(c);return `<div class="bar-row" style="--accent:${accent(c.id)}"><span>${esc(c.code)}</span>${progress(p.total?p.done/p.total*100:0)}<b>${fmt(p.done)}/${fmt(p.total)}</b></div>`;}).join('')}</div><p class="small muted" style="margin-top:18px">الإنجاز يُحسب من الفصول التي أكدت إنهاءها.</p></section><section class="card"><h2>التركيز في آخر ٧ أيام</h2><div class="heatmap">${days.map(d=>`<div class="heatmap-day"><span class="heat-cell ${d.minutes>=90?'strong':d.minutes?'active':''}" title="${mins(d.minutes)}"></span>${fmt(Number(d.key.slice(-2)))}<small style="display:block">${fmt(d.minutes)} د</small></div>`).join('')}</div></section></div><section class="card" style="margin-top:22px"><h2>نقاط تحتاج مراجعة</h2><div class="bar-chart">${weakConcepts().slice(0,10).map(([key,data])=>`<div class="bar-row"><span>${esc(data.concept)}</span>${progress(data.wrong/data.total*100)}<b>${fmt(data.wrong)}</b></div>`).join('')||'<p class="muted">ستظهر الأفكار التي أخطأت بها بعد حل اختبارات.</p>'}</div></section><div class="section-heading"><h2>سجل المحاولات</h2><span>${fmt(attempts.length)} محاولة</span></div>${attempts.length?`<div class="table-wrap"><table><thead><tr><th>المحاولة</th><th>التاريخ</th><th>الصحيح / الإجمالي</th><th>النتيجة</th><th></th></tr></thead><tbody>${attempts.slice().reverse().map(a=>`<tr><td>${esc(a.title)}</td><td>${longDate(dateKey(new Date(a.at),state.settings.timeZone),false)}</td><td>${fmt(a.correct)} / ${fmt(a.total)}</td><td>${fmt(a.score)}%</td><td>${btn('التفاصيل','result',`data-id="${attr(a.id)}"`,'small ghost')}</td></tr>`).join('')}</tbody></table></div>`:empty('ابدأ أول محاولة','ستظهر نتائجك هنا بعد تسليم الاختبار.',btn('ابدأ','go','data-route="quiz"','small secondary'))}`;}
function weakConcepts(){const result=new Map();for(const [id,s]of Object.entries(state.questionStats)){const q=questionMap.get(id);if(!q||!s.needsReview)continue;const key=q.courseId+'-'+q.concept;const old=result.get(key)||{concept:q.concept,total:0,wrong:0};old.total+=s.seen;old.wrong+=s.wrong;result.set(key,old);}return [...result.entries()].sort((a,b)=>b[1].wrong-a[1].wrong);}

function manageView(){return `${pageHeader('إدارة المحتوى','أضف مادة أو فصلًا أو سؤالًا، واستورد تحديثاتك مع الاحتفاظ بتقدمك.',btn('إضافة مادة','add-course','','small secondary'))}<div class="row wrap" style="margin-bottom:22px">${btn('استيراد محتوى أو نسخة احتياطية','import','','secondary')}${btn('تصدير المحتوى','export-content','','ghost')}${btn('تنزيل قالب مادة','template','','ghost')}</div><div class="notice info" style="margin-bottom:22px">تعديلاتك محفوظة على هذا المتصفح. احفظ نسخة احتياطية لنقل المحتوى والتقدم إلى جهاز آخر. تحديث المحتوى لا يمس سجل الإجابات أو الملاحظات.</div>${courses.map(c=>`<section class="card" style="margin-bottom:18px"><div class="row between wrap"><div><div class="course-code" style="color:${accent(c.id)}">${esc(c.code)}</div><h2>${esc(c.title)}</h2></div><div class="row wrap">${btn('تعديل','edit-course',`data-id="${c.id}"`,'small ghost')}${btn('إضافة فصل','add-chapter',`data-id="${c.id}"`,'small secondary')}${btn(state.hiddenCourses.includes(c.id)?'إظهار المادة':'إخفاء المادة','hide-course',`data-id="${c.id}"`,'small ghost')}</div></div>${c.chapters.map(ch=>`<div class="admin-item"><div><h3>${esc(ch.number)} · ${esc(ch.title)}</h3><p class="small muted">${fmt(ch.questions.length)} سؤال · ${fmt((ch.sections||[]).length)} أجزاء شرح ${state.hiddenChapters.includes(ch.id)?'· مخفي':''}</p></div><div class="row wrap">${btn('تعديل الفصل','edit-chapter',`data-id="${attr(ch.id)}"`,'small ghost')}${btn('إضافة سؤال','add-question',`data-id="${attr(ch.id)}"`,'small secondary')}${btn('تحرير كامل','edit-json',`data-id="${attr(ch.id)}"`,'small ghost')}${btn(state.hiddenChapters.includes(ch.id)?'إظهار':'إخفاء','hide-chapter',`data-id="${attr(ch.id)}"`,'small ghost')}</div></div>`).join('')}</section>`).join('')}`;}
function settingsView(){return `${pageHeader('إعدادات مساحتك','المواعيد والتذكيرات ونسخ البيانات.')}<form class="card settings-section" data-submit="save-settings"><h2>تفضيلات الدراسة</h2><div class="form-row">${field('اسمك',`<input name="name" value="${attr(state.settings.name)}" maxlength="60">`)}${field('حجم الخط',select('fontScale',[[.9,'أصغر قليلًا'],[1,'الافتراضي'],[1.1,'كبير'],[1.2,'أكبر']],state.settings.fontScale))}</div><div class="form-row">${field('المنطقة الزمنية',select('timeZone',[['Asia/Riyadh','توقيت السعودية'],['Asia/Dubai','توقيت الإمارات'],['Africa/Cairo','توقيت القاهرة'],['Etc/UTC','UTC']],state.settings.timeZone))}${field('مدة جلسة التركيز الافتراضية',numInput('focusMinutes',state.settings.focusMinutes,1))}</div><button class="btn" type="submit">حفظ التفضيلات</button></form><section class="card settings-section"><h2>التذكير بالمذاكرة</h2><p class="muted">يبدأ من الساعة ٤ عصرًا، ويعود كل ساعة حتى ١٠ مساءً. زر «بدأت المذاكرة» يوقف تذكير المنصة لليوم.</p><div class="row wrap" style="margin-top:18px">${btn(state.settings.reminders?'إيقاف تذكير المتصفح':'تفعيل تذكير المتصفح','toggle-reminders','','secondary')}${btn('بدأت المذاكرة اليوم','ack-today','','ghost')}</div><div class="notice info">إشعارات هذه المنصة تحتاج بقاء صفحة مفتوحة والسماح بالإشعارات. تذكير ChatGPT مستقل؛ تأكيد البدء هنا لا يرسل ردًا إليه تلقائيًا.</div></section><section class="card settings-section"><h2>مواعيد الاختبارات والدرجات</h2><p class="form-hint" style="margin-bottom:17px">يمكن تعديل الموعد أو الدرجة السابقة عند ورود تحديد جديد.</p>${state.exams.map(ex=>`<form data-submit="save-exam" class="admin-item" style="display:block"><input type="hidden" name="id" value="${attr(ex.id)}"><h3 style="margin-bottom:12px">${esc(ex.title)}</h3><div class="form-row">${field('التاريخ',`<input name="date" type="date" required value="${attr(ex.date)}">`)}${field('الوقت',`<input name="time" type="time" required value="${attr(ex.time)}">`)}</div><div class="form-row">${field('درجة أعمال السنة (من ٦٠)',`<input name="grade" type="number" min="0" max="60" step="0.1" value="${ex.grade??''}" placeholder="غير محددة">`)}<div class="field" style="align-content:end"><button class="btn secondary" type="submit">حفظ الموعد</button></div></div></form>`).join('')}</section><section class="card settings-section"><h2>نسخ البيانات واستعادتها</h2><p class="muted">المحتوى والتقدم محفوظان على متصفحك. النسخة الاحتياطية تشمل المواد، الملاحظات، الجدول، وسجل الاختبارات.</p><div class="row wrap" style="margin-top:18px">${btn('تنزيل نسخة كاملة','backup')}${btn('استيراد ملف','import','','secondary')}${btn('نسخ رابط المحتوى الخاص','copy-access','','ghost')}${btn('فحص تحديث المحتوى','refresh-content','','ghost')}</div><p class="form-hint" style="margin-top:15px">شارك الرابط الخاص فقط مع من تريد أن يتمكن من فتح محتواك. لا يتضمن الرابط تقدمك أو إجاباتك.</p></section><section class="card settings-section"><h2>عن المحتوى</h2><p class="muted">الأسئلة المضافة للتدريب ليست توقعًا لأسئلة الاختبار. الشرح والمصطلحات يستندان إلى الملفات المحددة لكل فصل. ملاحظات نقص المصادر أو تعارضها تظهر داخل الفصل نفسه.</p><p class="small muted" style="margin-top:12px">إصدار المحتوى: ${esc(packMeta.version||'غير محدد')} · ${fmt(availableCount())} سؤال متاح</p></section>`;}
function welcomeView(message=''){return `${pageHeader('مرحبًا في Study Hub','مساحة مستقلة لموادك، ومراجعتك، وخطة مذاكرتك.')}<div class="card" style="max-width:700px;margin:35px auto;padding:36px">${icon('book')}<h2 style="margin:17px 0">افتح رابط المحتوى الخاص لبدء المذاكرة</h2><p class="muted">رابط التسليم يحمّل المواد الأربع تلقائيًا ويحفظها في متصفحك. إذا كانت لديك نسخة احتياطية، يمكنك استيرادها هنا.</p>${message?`<div class="notice error" style="margin:19px 0">${esc(message)}</div>`:''}<div class="row wrap" style="margin-top:23px">${btn('استيراد ملف','import','','secondary')}${btn('إدخال رابط المحتوى','enter-access','','ghost')}</div></div>`;}
function render(){route=decodeURIComponent(location.hash.slice(1)||'home').split('/');if(route[0].startsWith('access='))route=['home'];refreshNav();let view='';if(!courses.length)view=welcomeView();else switch(route[0]){case'home':view=homeView();break;case'courses':view=coursesView();break;case'course':view=courseView(route[1]);break;case'chapter':view=readerView(route[1],route[2]);break;case'quiz':view=quizSetupView(route[1],route[2]);break;case'result':view=resultView(state.attempts.find(a=>a.id===route[1])||lastResult);break;case'calendar':view=calendarView();break;case'flashcards':view=flashcardsView();break;case'mistakes':view=mistakesView();break;case'formulas':view=formulasView();break;case'focus':view=focusView();break;case'stats':view=statsView();break;case'manage':view=manageView();break;case'settings':view=settingsView();break;default:view=homeView();}$('#main').innerHTML=view;document.title=(route[0]==='chapter'?(chapterOf(route[1])?.title||'المذاكرة'):'Study Hub')+' | مساحة المذاكرة';updateClocks();}

async function saveQuiz(){await db.put('quiz',clone(quiz));}
async function startQuiz(config,pool){const list=pool||[...questionMap.values()].filter(q=>!state.hiddenCourses.includes(q.courseId)&&!state.hiddenChapters.includes(q.chapterId));const items=makeQuiz(list,config);const minutes=Number(config.minutes)||0;quiz={id:uid('attempt'),items,index:0,mode:config.mode||'practice',startedAt:new Date().toISOString(),deadline:minutes?Date.now()+minutes*60000:null,title:config.title||`${courseOf(config.courseId)?.code||'تدريب مختلط'} · ${config.official211?'محاكاة ٢٠ + ٢٠':fmt(items.length)+' سؤال'}`,config};await saveQuiz();go('quiz');render();}
async function startTargeted(ids,title){if(quiz){toast('لديك محاولة محفوظة. أنهها أولًا أو تابعها.',true);go('quiz');return;}const pool=ids.map(id=>questionMap.get(id)).filter(Boolean);if(!pool.length){toast('لا توجد أسئلة في هذه القائمة.');return;}await startQuiz({count:Math.min(pool.length,60),mode:'practice',title,minutes:0,type:'mixed'},pool);}
async function finishQuiz(){if(!quiz)return;const result=gradeQuiz(quiz,questionMap);applyResult(state,result);lastResult=result;quiz=null;await db.putMany([['state',clone(state)],['quiz',null]]);closeDialog();go('result/'+result.id);render();}
function confirmFinish(){if(!quiz)return;const unanswered=quiz.items.filter(i=>i.answer===null).length;openDialog('تسليم المحاولة',`<p>أجبت عن ${fmt(quiz.items.length-unanswered)} من ${fmt(quiz.items.length)} سؤال.</p>${unanswered?`<p class="amber" style="margin-top:10px">تبقى ${fmt(unanswered)} أسئلة دون إجابة، وستظهر منفصلة في النتيجة.</p>`:''}`,btn('العودة للحل','close-dialog','','secondary')+btn('تسليم وعرض النتيجة','finish-quiz'));}
function relatedIds(rows){const missed=rows.filter(r=>!r.ok),seen=new Set(rows.map(r=>r.questionId)),concepts=new Set(missed.map(r=>r.chapterId+'|'+r.concept)),chs=new Set(missed.map(r=>r.chapterId));let list=[...questionMap.values()].filter(q=>!seen.has(q.id)&&concepts.has(q.chapterId+'|'+q.concept));if(!list.length)list=[...questionMap.values()].filter(q=>!seen.has(q.id)&&chs.has(q.chapterId));return list.map(q=>q.id);}
function clockText(s){s=Math.max(0,Math.ceil(s));return `${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;}
function timerRemaining(){return timer?timer.paused?timer.remaining:Math.max(0,(timer.endAt-Date.now())/1000):0;}
function timerElapsed(){return timer?Math.min(timer.totalSeconds,timer.elapsedSeconds+(timer.paused?0:(Date.now()-timer.runStarted)/1000)):0;}
async function stopFocus(completed=false){if(!timer)return;const elapsed=completed?timer.totalSeconds:Math.max(0,timerElapsed()),minutes=Math.floor(elapsed/60);if(minutes>0)state.focusSessions.push({id:timer.id,courseId:timer.courseId,goal:timer.goal,date:today(),startedAt:timer.startedAt,endedAt:new Date().toISOString(),minutes,completed});timer=null;await db.putMany([['timer',null],['state',clone(state)]]);$('#timer-dock').hidden=true;if(route[0]==='focus')render();toast(completed?'اكتملت جلسة التركيز. خذ استراحة قصيرة.':minutes?`حُفظت ${mins(minutes)} من التركيز الفعلي.`:'أُوقفت الجلسة؛ لم تبلغ دقيقة كاملة.');if(completed&&state.settings.reminders&&globalThis.Notification?.permission==='granted')new Notification('اكتملت جلسة التركيز',{body:'خذ استراحة قصيرة ثم تابع خطتك.',tag:'study-hub-focus'});}
function updateClocks(){if(quiz?.deadline){const left=(quiz.deadline-Date.now())/1000;if($('#quiz-clock'))$('#quiz-clock').textContent=clockText(left);if(left<=0){quiz.deadline=null;finishQuiz().then(()=>toast('انتهى الوقت وحُفظت إجاباتك.'));}}if(timer){const left=timerRemaining();if($('#focus-clock'))$('#focus-clock').textContent=clockText(left);if($('#focus-label'))$('#focus-label').textContent=timer.paused?'متوقفة مؤقتًا':'جلسة جارية';const dock=$('#timer-dock');dock.hidden=route[0]==='focus';dock.innerHTML=`${icon('timer')}<span>${timer.paused?'متوقف':'جلسة تركيز'}</span><b>${clockText(left)}</b><button class="text-button" data-action="go" data-route="focus">فتح</button>`;if(left<=0&&!timer.paused)stopFocus(true);}else $('#timer-dock').hidden=true;}
async function checkReminder(){if(!state.settings.reminders||state.ackDays[today()]||!courses.length)return;const parts=new Intl.DateTimeFormat('en-GB',{timeZone:state.settings.timeZone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date());const hour=Number(parts.find(p=>p.type==='hour').value);if(hour<16||hour>22)return;const slot=today()+'-'+hour;if(slot===notificationSlot||slot===state.settings.lastReminderSlot)return;const tasks=state.schedule.filter(t=>t.date===today()&&!state.taskDone[t.id]&&t.kind!=='exam'&&!t.optional).sort((a,b)=>a.time.localeCompare(b.time));if(!tasks.length)return;notificationSlot=slot;state.settings.lastReminderSlot=slot;save();const body=tasks.map(t=>t.title).join('، ');toast('مذاكرة اليوم: '+body);if(globalThis.Notification?.permission==='granted'){const n=new Notification('وقت المذاكرة — Study Hub',{body,tag:'study-hub-'+slot,icon:'./assets/icon.svg'});n.onclick=()=>{window.focus();go('calendar');n.close();};}}

function showCourseEditor(id){const c=courseOf(id);openDialog(c?'تعديل المادة':'إضافة مادة',`<form id="course-editor" data-submit="save-course"><input name="id" type="hidden" value="${attr(id||'')}">${field('اسم المادة',`<input name="title" required value="${attr(c?.title||'')}">`)}<div class="form-row">${field('رمز المادة',`<input name="code" required value="${attr(c?.code||'')}">`)}${field('لغة أسئلة المادة',select('language',[['ar','العربية'],['en','الإنجليزية']],c?.language||'ar'))}</div>${field('وصف المادة',`<textarea name="description">${esc(c?.description||'')}</textarea>`)}<button class="btn" type="submit">حفظ المادة</button></form>`);}
function showChapterEditor(id,courseId){const ch=chapterOf(id),c=courseOf(courseId||ch?.courseId);if(!c)return;openDialog(ch?'تعديل بيانات الفصل':'إضافة فصل',`<form data-submit="save-chapter"><input name="courseId" type="hidden" value="${c.id}"><input name="id" type="hidden" value="${attr(id||'')}"><div class="form-row">${field('عنوان الفصل',`<input name="title" required value="${attr(ch?.title||'')}">`)}${field('رقم الفصل',numInput('number',ch?.number||c.chapters.length+1,1))}</div>${field('وصف مختصر',`<input name="description" value="${attr(ch?.description||'')}">`)}${!ch?field('شرح الفصل','<textarea name="body" placeholder="يمكنك إضافة ملخص ومصطلحات وأسئلة لاحقًا."></textarea>'):'<p class="form-hint" style="margin-bottom:18px">لتعديل أجزاء الشرح والأسئلة والقوانين اختر «تحرير كامل» بعد الحفظ.</p>'}<button class="btn" type="submit">حفظ الفصل</button></form>`);}
function showQuestionEditor(chId){const ch=chapterOf(chId);if(!ch)return;openDialog('إضافة سؤال',`<form data-submit="save-question"><input name="chapterId" type="hidden" value="${chId}"><div class="form-row">${field('نوع السؤال',select('type',[['mcq','اختيار من متعدد'],['tf','صح وخطأ']],'mcq','id="question-type"'))}${field('المستوى',select('difficulty',[['easy','أساسي'],['medium','تطبيق'],['hard','تحدٍّ']],'medium'))}</div>${field('الفكرة',`<input name="concept" required placeholder="الفكرة التي يختبرها السؤال">`)}${field('نص السؤال','<textarea name="prompt" required dir="auto"></textarea>')}<div id="question-options">${questionOptionFields('mcq')}</div>${field('شرح الإجابة','<textarea name="explanation" required placeholder="سبب صحة الإجابة والخطأ الشائع"></textarea>')}<button class="btn" type="submit">حفظ السؤال</button></form>`);}
function questionOptionFields(type){const opts=type==='tf'?['صح','خطأ']:['','','',''];return `<div class="field"><label>الخيارات — حدد الدائرة بجانب الإجابة الصحيحة</label><div class="question-editor-options">${opts.map((o,i)=>`<label class="question-editor-option"><input type="radio" name="answer" value="${i}" ${i===0?'checked':''}><input name="option${i}" value="${esc(o)}" required placeholder="الخيار ${i+1}" dir="auto"></label>`).join('')}</div></div>`;}
function showJsonEditor(id){const ch=chapterOf(id);if(!ch)return;const obj=clone(ch);delete obj.courseId;openDialog('تحرير الفصل كاملًا',`<form data-submit="save-json"><input name="id" type="hidden" value="${attr(id)}"><p class="form-hint" style="margin-bottom:15px">يمكنك تحرير أجزاء الشرح والمصطلحات والأسئلة. حافظ على المعرفات لربط تقدمك. يُفحص الملف قبل الحفظ.</p><textarea name="json" required dir="ltr" style="min-height:400px;font:12px/1.6 monospace">${esc(JSON.stringify(obj,null,2))}</textarea><button class="btn" type="submit" style="margin-top:15px">فحص وحفظ</button></form>`);}
function showTaskEditor(id){const t=state.schedule.find(t=>t.id===id);openDialog(t?'تعديل جلسة':'إضافة جلسة',`<form data-submit="save-task"><input name="id" type="hidden" value="${attr(id||'')}">${field('عنوان الجلسة',`<input name="title" required value="${attr(t?.title||'')}">`)}<div class="form-row">${field('اليوم',`<input name="date" type="date" required value="${attr(t?.date||selectedDay)}">`)}${field('وقت البداية',`<input name="time" type="time" required value="${attr(t?.time||'16:00')}">`)}</div><div class="form-row">${field('المادة',select('courseId',[['','مراجعة عامة'],...visibleCourses().map(c=>[c.id,c.code+' — '+c.title]),['soc200','جمع ٢٠٠ — النظرية الاجتماعية']],t?.courseId||''))}${field('المدة بالدقائق',`<input name="minutes" type="number" min="5" max="600" required value="${t?.minutes||60}">`)}</div>${field('وصف ما ستذاكره',`<textarea name="description">${esc(t?.description||'')}</textarea>`)}<div class="row wrap"><button class="btn" type="submit">حفظ الجلسة</button>${t?btn('حذف الجلسة','delete-task',`data-id="${attr(t.id)}"`,'danger'):''}</div></form>`);}
function showSource(chId,id){const ch=chapterOf(chId),s=ch?.sources?.find(s=>s.id===id);if(!s)return;openDialog('مرجع الفكرة',`<h3>${esc(s.title||s.fileName)}</h3><p class="muted" style="margin:12px 0">${esc(s.fileName||'')}</p><p>${s.page?'صفحة PDF: '+esc(s.page)+'<br>':''}${s.printedPage?'الصفحة المطبوعة: '+esc(s.printedPage)+'<br>':''}${s.objective?'الهدف: '+esc(s.objective):''}</p>${s.note?`<div class="notice info" style="margin-top:17px">${esc(s.note)}</div>`:''}${s.libraryFileId?`<a class="btn secondary" style="margin-top:22px" href="${libraryURL(s.libraryFileId)}" target="_blank" rel="noopener noreferrer">فتح الملف الأصلي ↗</a>`:''}`);}
function openSearch(){openDialog('ابحث في مساحتك','<label class="field"><span class="small muted">الفكرة، المصطلح، القانون أو نص السؤال</span><input id="global-search" type="search" autocomplete="off" placeholder="مثلًا: مضاعف النقود، RADAR، فترة الاسترداد…"></label><div id="search-results" class="search-results"><p class="muted small">اكتب كلمتين أو أكثر لتصل إلى الموضوع بسرعة.</p></div>');}
function normalized(s){return String(s||'').toLowerCase().normalize('NFKC').replace(/[\u064b-\u065f\u0670]/g,'').replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').replace(/ـ/g,'');}
function search(query){const terms=normalized(query).trim().split(/\s+/).filter(Boolean);if(!terms.length)return[];return searchIndex.filter(i=>!state.hiddenCourses.includes(i.courseId)&&!state.hiddenChapters.includes(i.chapterId)).map(i=>({...i,score:terms.reduce((n,t)=>n+(normalized(i.title).includes(t)?4:normalized(i.body).includes(t)?1:0),0)})).filter(i=>i.score>=terms.length).sort((a,b)=>b.score-a.score).slice(0,35);}
function downloadJSON(data,name){const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);}
async function backup(){await db.flush();downloadJSON({format:'studyhub-backup',schemaVersion:2,exportedAt:new Date().toISOString(),courses,state,packMeta,quiz,timer},'Study-Hub-Backup-'+today()+'.json');toast('تم تجهيز النسخة الاحتياطية للتنزيل.');}
function template(){const id='my-course',ch='my-course-ch1';downloadJSON({format:'studyhub-content',schemaVersion:2,courses:[{id,code:'رمز المادة',title:'اسم المادة',language:'ar',description:'وصف المادة',chapters:[{id:ch,number:1,title:'عنوان الفصل',sections:[{id:ch+'-s1',title:'الفكرة الأولى',body:'شرح الفكرة بالتفصيل.'}],keyPoints:['الخلاصة الأولى'],terms:[{term:'المصطلح',definition:'معناه'}],formulas:[],examples:[],comparisons:[],flashcards:[{id:ch+'-f1',front:'سؤال البطاقة',back:'الجواب'}],questions:[{id:ch+'-q1',type:'mcq',difficulty:'easy',concept:'الفكرة الأولى',prompt:'اختر الإجابة الصحيحة',options:['الخيار الصحيح','الخيار الثاني','الخيار الثالث','الخيار الرابع'],answer:0,explanation:'سبب صحة الاختيار الأول.',origin:'authored',sourceIds:[]}],sources:[]}]}]},'Study-Hub-Course-Template.json');}
function stateMerge(current,incoming){const result=clone(current);for(const key of ['completedChapters','completedSections','notes','favorites','questionStats','cards','taskDone','ackDays'])result[key]={...current[key],...(incoming[key]||{})};for(const key of ['attempts','focusSessions','schedule','exams']){const by=new Map((current[key]||[]).map(x=>[x.id,x]));for(const x of incoming[key]||[])if(x&&x.id)by.set(x.id,x);result[key]=[...by.values()];}result.settings={...current.settings,...incoming.settings};result.hiddenCourses=[...new Set([...current.hiddenCourses,...(incoming.hiddenCourses||[])])];result.hiddenChapters=[...new Set([...current.hiddenChapters,...(incoming.hiddenChapters||[])])];return result;}
let pendingImport=null;
async function importFile(file){if(!file)return;if(file.size>60*1024*1024)throw new Error('الملف أكبر من الحد المسموح (٦٠ ميغابايت).');const data=JSON.parse(await file.text());let incoming=data;if(Array.isArray(data.subjects)){const converted=migrateV1(data);incoming={format:'studyhub-backup',courses:converted.courses,state:converted.state};}if(!incoming.courses&&incoming.chapters)incoming={format:'studyhub-content',courses:[incoming]};const errors=validatePack(incoming);if(errors.length)throw new Error(errors.slice(0,5).join('\n'));pendingImport=incoming;openDialog('مراجعة الاستيراد',`<p>الملف يتضمن ${fmt(incoming.courses.length)} مواد و${fmt(allQuestions(incoming.courses).length)} سؤال.</p><p class="muted" style="margin-top:12px">سيُدمج المحتوى بالمعرفات. الفصول التي عدلتها بنفسك تُحفظ، ولن يُحذف تقدمك الحالي.</p>${incoming.state?'<label class="field-inline" style="margin-top:18px"><input id="import-progress" type="checkbox" checked> دمج التقدم والجدول والملاحظات من النسخة</label>':''}`,btn('إلغاء','cancel-import','','ghost')+btn('دمج الملف','confirm-import'));}
async function importPack(pack,initial=false){const errors=validatePack(pack);if(errors.length)throw new Error('تعذر اعتماد المحتوى: '+errors.slice(0,3).join(' '));courses=mergeCourses(courses,pack.courses);if(initial||!state.schedule.length){if(pack.schedule)state.schedule=clone(pack.schedule);if(pack.exams)state.exams=clone(pack.exams);if(pack.profile)state.settings={...state.settings,...pack.profile};}packMeta={version:pack.version||packMeta.version||'',loadedAt:new Date().toISOString(),coverage:pack.coverage||[],questionCount:allQuestions(courses).length};rebuild();await db.putMany([['courses',clone(courses)],['state',clone(state)],['packMeta',clone(packMeta)]]);}
async function loadRemote(secret,force=false){const res=await fetch('./bundle-manifest.json',{cache:'no-store'});if(!res.ok)throw new Error('تعذر الوصول إلى ملف المحتوى. حاول عند عودة الاتصال.');const manifest=await res.json();if(!force&&manifest.version===packMeta.version&&courses.length)return false;const bundleResponse=await fetch('./'+manifest.file,{cache:'no-store'});if(!bundleResponse.ok)throw new Error('تعذر تنزيل المواد.');const payload=await bundleResponse.json();let pack;try{pack=await db.decryptBundle(payload,secret);}catch{throw new Error('تعذر فتح المحتوى بهذا الرابط. افتح رابط التسليم الكامل أو استورد النسخة الاحتياطية.');}await importPack(pack,!courses.length);await db.put('access',secret);return true;}

document.addEventListener('click',async event=>{
 if(sidebar.classList.contains('open')){
  if(!sidebar.contains(event.target)){event.preventDefault();setMenuOpen(false,true);return;}
  if(event.target.closest('a[href^="#"]')){setMenuOpen(false,true);return;}
 }
 const target=event.target.closest('[data-action]');if(!target)return;event.preventDefault();const d=target.dataset;try{switch(d.action){
 case'go':closeDialog();go(d.route);break;
 case'toggle-menu':setMenuOpen(!sidebar.classList.contains('open'),true);break;
 case'close-menu':setMenuOpen(false,true);break;
 case'close-dialog':closeDialog();break;
 case'backup':await backup();break;
 case'export-content':downloadJSON({format:'studyhub-content',schemaVersion:2,version:packMeta.version,courses},'Study-Hub-Content.json');break;
 case'template':template();break;
 case'import':$('#import-input').click();break;
 case'cancel-import':pendingImport=null;closeDialog();break;
 case'confirm-import':{if(!pendingImport)break;const inc=pendingImport;courses=mergeCourses(courses,inc.courses);if(inc.state&&$('#import-progress')?.checked)state=stateMerge(state,applyState(inc.state));if(!quiz&&inc.quiz)quiz=inc.quiz;await saveContent();await saveQuiz();pendingImport=null;closeDialog();render();toast('تم دمج المحتوى وحفظ التقدم.');break;}
 case'search':openSearch();break;
 case'open-search-result':{const result=search($('#global-search')?.value||'')[Number(d.index)];if(result){closeDialog();if(result.questionId)showQuestion(result.questionId);else{go('chapter/'+result.chapterId+'/'+result.tab);if(result.sectionId)setTimeout(()=>document.getElementById('section-'+result.sectionId)?.scrollIntoView({behavior:'smooth'}),80);}}break;}
 case'open-section':closeDialog();go('chapter/'+d.chapter+'/learn');setTimeout(()=>document.getElementById('section-'+d.id)?.scrollIntoView({behavior:'smooth'}),80);break;
 case'scroll-section':document.getElementById('section-'+d.id)?.scrollIntoView({behavior:'smooth'});break;
 case'source':showSource(d.chapter,d.id);break;
 case'favorite':state.favorites[d.id]=!state.favorites[d.id];await save();target.textContent=state.favorites[d.id]?'★ محفوظ':'☆ حفظ';toast(state.favorites[d.id]?'حُفظ في المفضلة.':'أُزيل من المفضلة.');break;
 case'complete-chapter':state.completedChapters[d.id]=!state.completedChapters[d.id];await save();render();break;
 case'print':window.print();break;
 case'start-today':{const daily=state.schedule.filter(t=>t.date===today()&&t.kind!=='exam');const next=daily.filter(t=>!t.optional&&!state.taskDone[t.id]&&courseOf(t.courseId)).sort((a,b)=>a.time.localeCompare(b.time))[0];if(next){const ch=next.chapterId&&chapterOf(next.chapterId);if(ch)go('chapter/'+ch.id+'/learn');else go('course/'+next.courseId);}else if(daily.length)go('calendar');else if(state.lastChapter&&chapterOf(state.lastChapter))go('chapter/'+state.lastChapter+'/learn');else go('courses');break;}
 case'quiz-course':go('quiz/'+d.id);break;
 case'quiz-chapter':{const ch=chapterOf(d.id);go('quiz/'+ch.courseId+'/'+ch.id);break;}
 case'quick-practice':{if(quiz){go('quiz');break;}const ch=chapterOf(d.id);await startQuiz({courseId:ch.courseId,chapterIds:[ch.id],count:Math.min(10,ch.questions.length),type:'mixed',mode:'practice',title:courseOf(ch.courseId).code+' · '+ch.title});break;}
 case'answer':{if(!quiz)break;const item=quiz.items[quiz.index];if(item.checked)break;const q=questionFor(item),index=Number(d.index);if(!q||!Number.isInteger(index)||index<0||index>=q.options.length)break;item.answer=index;await saveQuiz();render();break;}
 case'check-answer':if(quiz&&quiz.items[quiz.index].answer!==null){quiz.items[quiz.index].checked=true;await saveQuiz();render();}break;
 case'quiz-prev':if(quiz&&quiz.index>0){quiz.index--;await saveQuiz();render();}break;
 case'quiz-next':if(quiz&&quiz.index<quiz.items.length-1){quiz.index++;await saveQuiz();render();}break;
 case'quiz-jump':if(quiz){const i=Number(d.index);if(i>=0&&i<quiz.items.length){quiz.index=i;await saveQuiz();render();}}break;
 case'flag-question':if(quiz){quiz.items[quiz.index].flagged=!quiz.items[quiz.index].flagged;await saveQuiz();render();}break;
 case'confirm-finish':confirmFinish();break;
 case'finish-quiz':await finishQuiz();break;
 case'leave-quiz':await saveQuiz();go('home');toast('حُفظت المحاولة؛ تابعها من الاختبارات.');break;
 case'result':go('result/'+d.id);break;
 case'retry-result':{const r=state.attempts.find(a=>a.id===d.id);if(r)await startTargeted(r.rows.filter(row=>!row.ok).map(row=>row.questionId),'مراجعة أخطاء المحاولة');break;}
 case'related-result':{const r=state.attempts.find(a=>a.id===d.id);if(r)await startTargeted(relatedIds(r.rows),'تطبيق جديد على أفكار الأخطاء');break;}
 case'practice-mistakes':await startTargeted([...questionMap.keys()].filter(id=>state.questionStats[id]?.needsReview),'تدريب دفتر الأخطاء');break;
 case'related-question':{const q=questionMap.get(d.id);if(q)await startTargeted(relatedIds([{questionId:q.id,chapterId:q.chapterId,concept:q.concept,ok:false}]),'تطبيق مرتبط: '+q.concept);break;}
 case'show-question':showQuestion(d.id);break;
 case'practice-single':closeDialog();await startTargeted([d.id],'تدريب على سؤال محفوظ');break;
 case'calendar-day':selectedDay=d.date;calendarMonth=d.date.slice(0,7);go('calendar');break;
 case'select-day':selectedDay=d.date;render();break;
 case'calendar-today':selectedDay=today();calendarMonth=selectedDay.slice(0,7);render();break;
 case'month-prev':case'month-next':{const dt=new Date(calendarMonth+'-15T12:00:00Z');dt.setUTCMonth(dt.getUTCMonth()+(d.action==='month-next'?1:-1));calendarMonth=dt.toISOString().slice(0,7);render();break;}
 case'ack-today':state.ackDays[today()]=new Date().toISOString();await save();render();toast('تم. أوقفت تذكير المنصة لبقية اليوم.');break;
 case'add-task':showTaskEditor();break;
 case'edit-task':showTaskEditor(d.id);break;
 case'delete-task':{const task=state.schedule.find(t=>t.id===d.id);openDialog('حذف الجلسة',`<p>${esc(task?.title)}</p><p class="muted">حذف الجلسة لا يحذف محتوى المادة أو تقدمك فيها.</p>`,btn('إلغاء','close-dialog','','ghost')+btn('حذف الجلسة','confirm-delete-task',`data-id="${attr(d.id)}"`,'danger'));break;}
 case'confirm-delete-task':state.schedule=state.schedule.filter(t=>t.id!==d.id);await save();closeDialog();render();break;
 case'reschedule':{const pending=state.schedule.filter(t=>t.date===selectedDay&&!state.taskDone[t.id]&&t.kind!=='exam');if(!pending.length){toast('لا توجد جلسات غير منجزة في هذا اليوم.');break;}openDialog('نقل الجلسات غير المنجزة',`<form data-submit="reschedule"><p style="margin-bottom:15px">سيُنقل ${fmt(pending.length)} جلسات. مواعيد الاختبارات تبقى كما هي.</p>${field('اليوم الجديد',`<input name="date" type="date" required value="${selectedDay}">`)}<input type="hidden" name="from" value="${selectedDay}"><button class="btn" type="submit">نقل الجلسات</button></form>`);break;}
 case'flash-course':reviewQueue=[];reviewCourse=d.id;startCards(d.id,'',false);break;
 case'flash-chapter':{const ch=chapterOf(d.id);startCards(ch.courseId,ch.id,true);break;}
 case'start-cards':startCards(d.course||'','',d.all==='1');break;
 case'flip-card':reviewRevealed=!reviewRevealed;render();break;
 case'rate-card':{const card=reviewQueue[reviewIndex];if(!card||!reviewRevealed)break;state.cards[card.id]=nextReview(state.cards[card.id],d.rating);await save();nextCard();break;}
 case'skip-card':nextCard();break;
 case'end-cards':reviewQueue=[];render();break;
 case'calc-tab':$$('.tabs .tab').forEach(t=>t.classList.toggle('active',t===target));$('#formula-content').innerHTML=d.tab==='calculators'?calculatorView():formulaLibrary();break;
 case'focus-preset':if(!timer){state.settings.focusMinutes=Number(d.minutes);await save();render();}break;
 case'focus-start':if(!timer){const total=state.settings.focusMinutes*60;timer={id:uid('focus'),totalSeconds:total,remaining:total,paused:false,endAt:Date.now()+total*1000,runStarted:Date.now(),elapsedSeconds:0,startedAt:new Date().toISOString(),courseId:$('#focus-course')?.value||'',goal:$('#focus-goal')?.value||''};await db.put('timer',clone(timer));render();}break;
 case'focus-toggle':if(timer){if(timer.paused){timer.paused=false;timer.runStarted=Date.now();timer.endAt=Date.now()+timer.remaining*1000;}else{timer.elapsedSeconds=timerElapsed();timer.remaining=timerRemaining();timer.paused=true;}await db.put('timer',clone(timer));render();}break;
 case'focus-stop':await stopFocus(false);break;
 case'add-course':showCourseEditor();break;
 case'edit-course':showCourseEditor(d.id);break;
 case'add-chapter':showChapterEditor('',d.id);break;
 case'edit-chapter':showChapterEditor(d.id);break;
 case'add-question':showQuestionEditor(d.id);break;
 case'edit-json':showJsonEditor(d.id);break;
 case'hide-course':state.hiddenCourses=state.hiddenCourses.includes(d.id)?state.hiddenCourses.filter(x=>x!==d.id):[...state.hiddenCourses,d.id];await save();render();break;
 case'hide-chapter':state.hiddenChapters=state.hiddenChapters.includes(d.id)?state.hiddenChapters.filter(x=>x!==d.id):[...state.hiddenChapters,d.id];await save();render();break;
 case'toggle-reminders':if(state.settings.reminders){state.settings.reminders=false;}else{if(!('Notification'in window)){toast('هذا المتصفح لا يدعم الإشعارات. يمكنك متابعة الجدول داخل المنصة.',true);break;}const permission=await Notification.requestPermission();if(permission!=='granted'){toast('لم يُمنح إذن الإشعارات. يمكنك السماح به من إعدادات المتصفح.',true);break;}state.settings.reminders=true;}await save();render();checkReminder();break;
 case'copy-access':{const key=await db.get('access');if(!key)throw new Error('افتح رابط التسليم الخاص أولًا.');const url=location.origin+location.pathname+'#access='+key;try{await navigator.clipboard.writeText(url);toast('نُسخ رابط محتواك الخاص.');}catch{openDialog('رابط المحتوى الخاص',`<textarea readonly dir="ltr">${esc(url)}</textarea>`);}break;}
 case'enter-access':openDialog('افتح المحتوى الخاص',`<form data-submit="access">${field('رابط التسليم','<input name="url" type="url" required dir="ltr" placeholder="https://…#access=…">')}<button class="btn" type="submit">فتح المواد</button></form>`);break;
 case'refresh-content':{const key=await db.get('access');if(!key)throw new Error('افتح رابط المحتوى الخاص لتلقي تحديثاته.');toast('جارٍ فحص تحديثات المحتوى…');const changed=await loadRemote(key,true);render();toast(changed?'تم تحميل الإصدار المتاح مع حفظ تقدمك.':'لديك أحدث محتوى.');break;}
 }}catch(error){console.error(error);toast(error.message||'تعذرت العملية. حاول مجددًا.',true);}});

function showQuestion(id){const q=questionMap.get(id);if(!q)return;openDialog('سؤال للمراجعة',`<h3 dir="auto">${esc(q.prompt)}</h3><div style="margin-top:16px">${q.options.map((o,i)=>`<div class="answer-line" dir="auto">${esc(o)}</div>`).join('')}</div><details style="margin-top:16px"><summary>إظهار الإجابة والشرح</summary>${questionFeedback(q,null)}</details>`,btn('حلّ السؤال','practice-single',`data-id="${attr(id)}"`)+btn(state.favorites[id]?'★ محفوظ':'☆ حفظ','favorite',`data-id="${attr(id)}"`,'ghost'));}
function startCards(courseId,chapterId,all){reviewQueue=shuffle(all?allCards(courseId,chapterId):dueCards(courseId,chapterId));if(!reviewQueue.length){toast('لا توجد بطاقات مستحقة الآن. يمكنك تصفح جميع البطاقات.');return;}reviewIndex=0;reviewRevealed=false;go('flashcards');render();}
function nextCard(){reviewIndex++;reviewRevealed=false;if(reviewIndex>=reviewQueue.length){reviewQueue=[];toast('أنهيت البطاقات المحددة. تم حفظ مواعيد المراجعة.');}render();}

document.addEventListener('change',async event=>{const el=event.target;try{if(el.dataset.task){state.taskDone[el.dataset.task]=el.checked;await save();render();}if(el.dataset.section){state.completedSections[el.dataset.section]=el.checked;await save();}if(el.id==='quiz-course'){const c=courseOf(el.value);$('#quiz-course-fields').innerHTML=quizCourseFields(c);$('#quiz-type').innerHTML=(c.exam?.pattern==='mcq'?[['mcq','اختيار من متعدد']]:[['mixed','اختيار + صح وخطأ'],['mcq','اختيار فقط'],['tf','صح وخطأ فقط']]).map(([v,l])=>`<option value="${v}">${l}</option>`).join('');$('#quiz-form [name=count]').disabled=false;$('#quiz-type').disabled=false;}if(el.id==='official211'){$('#quiz-form [name=count]').disabled=el.checked;$('#quiz-form [name=count]').value=el.checked?40:20;$('#quiz-type').disabled=el.checked;}if(el.id==='calc-kind'){$('#calc-inputs').innerHTML=calculatorInputs(el.value);$('#calc-output').innerHTML='';}if(el.id==='formula-course')$$('[data-formula-course]').forEach(x=>x.hidden=!!el.value&&x.dataset.formulaCourse!==el.value);if(el.id==='question-type')$('#question-options').innerHTML=questionOptionFields(el.value);if(el.id==='import-input'){await importFile(el.files[0]);el.value='';}}catch(error){toast(error.message,true);if(el.id==='import-input')el.value='';}});
let notesTimeout,searchTimeout;
document.addEventListener('input',event=>{const el=event.target;if(el.id==='chapter-notes'){state.notes[el.dataset.chapter]=el.value;clearTimeout(notesTimeout);notesTimeout=setTimeout(save,300);}if(el.id==='global-search'){clearTimeout(searchTimeout);searchTimeout=setTimeout(()=>{const results=search(el.value);$('#search-results').innerHTML=results.length?results.map((r,i)=>`<button class="search-result" data-action="open-search-result" data-index="${i}"><small>${esc(r.type)} · ${esc(courseOf(r.courseId)?.code)} · ${esc(chapterOf(r.chapterId)?.title)}</small><strong dir="auto">${esc(r.title)}</strong><p dir="auto">${esc(String(r.body||'').slice(0,160))}${String(r.body||'').length>160?'…':''}</p></button>`).join(''):'<p class="muted small">لم أعثر على تطابق. جرّب مصطلحًا أقصر أو مرادفًا.</p>';},160);}});
document.addEventListener('submit',async event=>{const form=event.target;if(!form.dataset.submit)return;event.preventDefault();const f=new FormData(form),value=n=>String(f.get(n)||'');try{switch(form.dataset.submit){
 case'start-quiz':{const official=!!f.get('official211');await startQuiz({courseId:value('courseId'),chapterIds:f.getAll('chapterIds'),mode:value('mode'),count:official?40:Number(value('count')),difficulty:value('difficulty'),minutes:Number(value('minutes')),type:official?'mixed':value('type'),official211:official});break;}
 case'save-settings':{const zone=value('timeZone');new Intl.DateTimeFormat('en',{timeZone:zone});const m=Number(value('focusMinutes'));if(!Number.isFinite(m)||m<1||m>180)throw new Error('مدة التركيز يجب أن تكون بين دقيقة و١٨٠ دقيقة.');state.settings={...state.settings,name:value('name').trim(),timeZone:zone,fontScale:Number(value('fontScale')),focusMinutes:m};await save();render();toast('حُفظت التفضيلات.');break;}
 case'save-exam':{const ex=state.exams.find(e=>e.id===value('id'));if(!ex)break;ex.date=value('date');ex.time=value('time');ex.grade=value('grade')===''?null:Number(value('grade'));for(const task of state.schedule.filter(t=>t.kind==='exam'&&t.courseId===ex.courseId)){task.date=ex.date;task.time=ex.time;}await save();toast('حُفظ الموعد والدرجة.');break;}
 case'save-course':{let c=courseOf(value('id'));if(c){c.title=value('title').trim();c.code=value('code').trim();c.language=value('language');c.description=value('description');c.localEdited=true;}else courses.push({id:uid('course'),title:value('title').trim(),code:value('code').trim(),language:value('language'),description:value('description'),localEdited:true,chapters:[]});await saveContent();closeDialog();go('manage');render();toast('حُفظت المادة.');break;}
 case'save-chapter':{const c=courseOf(value('courseId'));if(!c)break;const ch=c.chapters.find(ch=>ch.id===value('id'));if(ch){ch.title=value('title').trim();ch.number=Number(value('number'));ch.description=value('description');ch.localEdited=true;}else{const id=uid(c.id+'-ch');c.chapters.push({id,number:Number(value('number')),title:value('title').trim(),description:value('description'),localEdited:true,sections:[{id:id+'-s1',title:'شرح الفصل',body:value('body')}],keyPoints:[],terms:[],formulas:[],examples:[],comparisons:[],flashcards:[],questions:[],sources:[]});}await saveContent();closeDialog();render();toast('حُفظ الفصل.');break;}
 case'save-question':{const ref=chapterOf(value('chapterId')),ch=courseOf(ref.courseId).chapters.find(ch=>ch.id===ref.id);const type=value('type'),options=Array.from({length:type==='tf'?2:4},(_,i)=>value('option'+i).trim());const q={id:uid(ch.id+'-q'),type,difficulty:value('difficulty'),concept:value('concept').trim(),prompt:value('prompt').trim(),options,answer:Number(value('answer')),explanation:value('explanation').trim(),origin:'authored',sourceIds:[]};const check=validateCourse({id:'test',title:'test',chapters:[{id:'test-ch',title:'test',questions:[q]}]});if(check.length)throw new Error(check.join(' '));ch.questions.push(q);ch.localEdited=true;await saveContent();closeDialog();render();toast('أُضيف السؤال.');break;}
 case'save-json':{const old=chapterOf(value('id'));const obj=JSON.parse(value('json'));if(obj.id!==old.id)throw new Error('حافظ على معرف الفصل لربط تقدمك.');const c=courseOf(old.courseId),next={...c,chapters:c.chapters.map(ch=>ch.id===old.id?obj:ch)},errors=validateCourse(next);if(errors.length)throw new Error(errors.slice(0,4).join(' '));obj.localEdited=true;c.chapters=next.chapters;await saveContent();closeDialog();render();toast('فُحص الفصل وحُفظ.');break;}
 case'save-task':{let t=state.schedule.find(t=>t.id===value('id'));const details={title:value('title').trim(),date:value('date'),time:value('time'),courseId:value('courseId'),minutes:Number(value('minutes')),description:value('description')};if(!t)state.schedule.push({id:uid('task'),kind:'study',...details});else {if(details.courseId!==t.courseId)delete t.chapterId;Object.assign(t,details);}await save();closeDialog();render();toast('حُفظت الجلسة.');break;}
 case'reschedule':{const dest=value('date');if(dest===value('from'))throw new Error('اختر يومًا مختلفًا لنقل الجلسات.');for(const t of state.schedule.filter(t=>t.date===value('from')&&!state.taskDone[t.id]&&t.kind!=='exam'))t.date=dest;await save();selectedDay=dest;calendarMonth=dest.slice(0,7);closeDialog();render();toast('نُقلت الجلسات. راجع الأوقات لتجنب التعارض.');break;}
 case'calculate':calculate(f);break;
 case'access':{const u=new URL(value('url')),key=new URLSearchParams(u.hash.slice(1)).get('access');if(!key)throw new Error('الرابط لا يحتوي على مفتاح المحتوى. انسخ رابط التسليم كاملًا.');closeDialog();$('#main').innerHTML='<div class="loading"><span class="spinner"></span><h1>جارٍ تحميل موادك</h1></div>';await loadRemote(key,true);go('home');render();break;}
 }}catch(error){console.error(error);toast(error.message||'راجع البيانات المدخلة.',true);}});

function parseNumber(v){const map='٠١٢٣٤٥٦٧٨٩';const n=Number(String(v).replace(/[٠-٩]/g,c=>map.indexOf(c)).replace(/٫/g,'.').replace(/٬/g,''));if(!Number.isFinite(n))throw new Error('أدخل أرقامًا صالحة.');return n;}
function calculate(form){const n=k=>parseNumber(form.get(k)),kind=form.get('kind');let title='',answer='',steps=[];const getFlows=()=>{const text=String(form.get('flows')||'').trim();if(!text)throw new Error('أدخل التدفقات النقدية.');return text.split(/[;؛\n]+/).map(s=>{const part=s.trim();if(!part)throw new Error('احذف السطور أو الفواصل المنقوطة الفارغة بين التدفقات.');const normalized=part.replace(/[٠-٩]/g,c=>'٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/٫/g,'.').replace(/٬/g,',');if(normalized.includes(',')&&!/^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(normalized))throw new Error('ضع كل تدفق في سطر أو افصل بفاصلة منقوطة؛ الفاصلة العادية تستخدم للآلاف داخل رقم واحد فقط.');if(normalized.includes('،'))throw new Error('افصل التدفقات بسطر جديد أو فاصلة منقوطة.');return parseNumber(normalized.replace(/,/g,''));});};
 if(kind==='npv'){const r=n('rate')/100,flows=getFlows();if(r<=-1||flows.length<2)throw new Error('يلزم معدل أكبر من -١٠٠٪ وتدفقان على الأقل.');const rawValue=npv(r,flows),tolerance=Math.max(1e-9,Math.max(...flows.map(Math.abs))*1e-12),value=Math.abs(rawValue)<tolerance?0:rawValue;title='صافي القيمة الحالية';answer=fmtNum(value);steps=flows.map((flow,t)=>`الفترة ${t}: ${fmtNum(flow)} ÷ (1 + ${fmtNum(r,4)})^${t} = ${fmtNum(flow/((1+r)**t))}`);steps.push('اجمع القيم الحالية، بما فيها تكلفة السنة صفر: '+fmtNum(value));steps.push(value>0?'المشروع مقبول وفق معيار NPV وحده عند معدل الخصم المدخل.':value<0?'المشروع غير مقبول وفق معيار NPV عند هذا المعدل.':'المشروع عند حد التعادل وفق NPV.');const ir=irr(flows);steps.push(ir===null?'IRR: لا تُعطى نتيجة واحدة لهذه التدفقات؛ يلزم تحليل إشارات التدفقات.':'معدل العائد الداخلي IRR ≈ '+fmtNum(ir*100,4)+'٪.');}
 else if(kind==='time'){const a=n('amount'),r=n('rate')/100,t=n('periods');if(a<0||r<=-1||t<0)throw new Error('المبلغ والفترات غير سالبة، والمعدل أكبر من -١٠٠٪.');const fv=a*(1+r)**t,pv=a/(1+r)**t;title='القيمة المستقبلية / الحالية';answer=fmtNum(fv)+' / '+fmtNum(pv);steps=[`إذا كان ${fmtNum(a)} مبلغًا اليوم: FV = ${fmtNum(a)} × (1 + ${r})^${t} = ${fmtNum(fv)}`,`إذا كان المبلغ نفسه مستحقًا بعد ${t} فترات: PV = ${fmtNum(a)} ÷ (1 + ${r})^${t} = ${fmtNum(pv)}`];}
 else if(kind==='payback'){const initial=n('initial'),flows=getFlows();if(initial<=0||flows.some(f=>f<0))throw new Error('يلزم استثمار أولي موجب وتدفقات لاحقة غير سالبة لهذه الحاسبة.');const p=payback(initial,flows);title='فترة الاسترداد البسيطة';answer=p===null?'لم يُسترد خلال الفترات المدخلة':fmtNum(p)+' سنة';let sum=0;steps=flows.map((f,i)=>{sum+=f;return `نهاية السنة ${i+1}: التدفق التراكمي = ${fmtNum(sum)}`;});if(p!==null){const years=Math.floor(p);steps.push(`سنوات كاملة ${years} + جزء السنة الأخيرة ${fmtNum(p-years,4)} = ${fmtNum(p)} سنة.`);}steps.push('النتيجة تفترض انتظام التدفق خلال السنة الأخيرة، ولا تراعي القيمة الزمنية للنقود.');}
 else if(kind==='breakeven'){const fixed=n('fixed'),price=n('price'),variable=n('variable');if(fixed<0||variable<0||price<=variable)throw new Error('يلزم سعر بيع أكبر من التكلفة المتغيرة، وتكاليف غير سالبة.');const margin=price-variable,q=fixed/margin;title='كمية التعادل';answer=fmtNum(q)+' وحدة';steps=[`هامش مساهمة الوحدة = ${fmtNum(price)} − ${fmtNum(variable)} = ${fmtNum(margin)}`,`كمية التعادل = ${fmtNum(fixed)} ÷ ${fmtNum(margin)} = ${fmtNum(q)}`,`عند بيع وحدات غير قابلة للتجزئة: تحتاج ${Math.ceil(q)} وحدة على الأقل لتغطية التكلفة.`];}
 else if(kind==='multiplier'){const r=n('reserve')/100,c=n('currency')/100,e=n('excess')/100,base=n('base');if(r<0||r>1||c<0||e<0||base<0||r+c+e<=0)throw new Error('راجع النسب: r بين ٠ و١٠٠٪، والباقي غير سالب، والمقام موجب.');const m=(1+c)/(r+e+c);title='مضاعف النقود وعرض النقود';answer=fmtNum(m,4)+' × '+fmtNum(base)+' = '+fmtNum(m*base);steps=[`c = ${c} ، r = ${r} ، e = ${e}`,`m = (1 + c) / (r + e + c) = ${fmtNum(m,4)}`,`M = m × MB = ${fmtNum(m*base)}`,`عند غياب النقد لدى الجمهور والاحتياطي الفائض فقط يصبح المضاعف البسيط 1/r.`];}
 if(!Number.isFinite(steps.length)||String(answer).includes('Infinity')||String(answer).includes('NaN'))throw new Error('الأرقام المدخلة تتجاوز نطاق الحساب.');$('#calc-output').innerHTML=`<div class="calc-output"><h3>${esc(title)}</h3><div class="calc-value" dir="auto">${esc(answer)}</div><ol>${steps.map(s=>`<li dir="auto">${esc(s)}</li>`).join('')}</ol></div>`;
}

window.addEventListener('hashchange',()=>{setMenuOpen(false,true);render();window.scrollTo({top:0,behavior:'instant'});});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&sidebar.classList.contains('open')&&!$('#dialog').open){event.preventDefault();setMenuOpen(false,true);return;}if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){event.preventDefault();openSearch();}if(route[0]==='flashcards'&&reviewQueue.length&&!$('#dialog').open&&!['INPUT','TEXTAREA','SELECT'].includes(event.target.tagName)&&event.code==='Space'){event.preventDefault();reviewRevealed=!reviewRevealed;render();}});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'){save();if(quiz)saveQuiz();}else updateClocks();});
window.addEventListener('online',()=>{$('#connection').textContent=storageOK?'محفوظ محليًا':'تعذر الحفظ';});
window.addEventListener('offline',()=>{$('#connection').textContent='دون اتصال · محفوظ';});
// Repair the December study plan for both original and previously adjusted copies.
const decStudyPlan2026=[
 ["dec-06-01",6,7,2264152720,8,"16:00",65,0],
 ["dec-06-02",6,8,2901906701,8,"17:20",60,0],
 ["dec-08-09",8,8,1968407319,8,"18:35",60,0],
 ["dec-08-10",8,8,114724927,8,"19:50",60,0],
 ["dec-06-04",6,8,2775755685,8,"21:05",20,1],
 ["dec-08-12",8,8,2428936704,8,"21:35",20,1],
 ["dec-07-05",7,9,31603391,9,"16:00",70,0],
 ["dec-06-03",6,13,3409689318,9,"17:25",45,0],
 ["dec-07-07",7,14,1393007801,9,"18:20",45,0],
 ["dec-08-11",8,15,2635760975,9,"19:15",45,0],
 ["dec-07-08",7,14,642736103,9,"20:10",20,1],
 ["dec-10-17",10,10,2690393030,10,"16:00",65,0],
 ["dec-10-18",10,10,1537828830,10,"17:20",65,0],
 ["dec-09-13",9,9,515379378,10,"18:40",65,0],
 ["dec-09-15",9,16,1929591287,10,"20:00",45,0],
 ["dec-09-16",9,16,2007571851,10,"20:55",25,1],
 ["dec-10-20",10,10,2476751918,10,"21:30",20,1],
 ["dec-11-21",11,11,3203596007,11,"16:00",75,0],
 ["dec-11-22",11,11,1674610519,11,"17:30",75,0],
 ["dec-10-19",10,17,2693889688,11,"19:00",45,0],
 ["dec-13-30",13,13,1594945809,11,"19:55",45,0],
 ["dec-11-23",11,11,661008332,11,"20:50",30,1],
 ["dec-12-24",12,12,2480682237,12,"16:00",75,0],
 ["dec-12-25",12,12,1119161164,12,"17:30",65,0],
 ["dec-12-26",12,12,37299233,12,"18:50",40,0],
 ["dec-07-06",7,9,3749799337,12,"19:45",30,0],
 ["dec-12-27",12,12,4119786735,12,"20:25",20,1],
 ["dec-13-28",13,13,3014450638,13,"16:00",80,0],
 ["dec-13-29",13,13,1465504973,13,"17:35",45,0],
 ["dec-09-14",9,9,1736855029,13,"18:30",30,1],
 ["dec-15-34",15,15,3415510984,13,"19:10",85,0],
 ["dec-14-31",14,14,2489353803,14,"16:00",65,0],
 ["dec-14-32",14,14,67372528,14,"17:20",65,0],
 ["dec-15-35",15,15,3016320230,14,"18:40",90,0],
 ["dec-14-33",14,14,259280966,14,"20:20",30,1],
 ["dec-16-37",16,16,4270913334,15,"16:00",65,0],
 ["dec-16-38",16,16,169216957,15,"17:20",65,0],
 ["dec-17-41",17,17,2441831127,15,"18:40",90,0],
 ["dec-15-36",15,15,169106692,15,"20:20",30,1],
 ["dec-16-39",16,16,1397317453,16,"16:00",65,0],
 ["dec-18-44",18,18,2780598352,16,"17:20",65,0],
 ["dec-17-42",17,17,1796373995,16,"18:40",90,0],
 ["dec-16-40",16,16,586051215,16,"20:20",25,1],
 ["dec-17-43",17,17,3627145415,17,"16:00",50,0],
 ["dec-18-46",18,18,814052768,17,"17:05",75,0],
 ["dec-18-45",18,18,1619788393,18,"16:00",85,0],
 ["dec-18-47",18,18,1058246407,18,"17:45",85,0],
 ["dec-19-48",19,19,1671721745,19,"16:30",65,0],
 ["dec-19-49",19,19,2117132638,19,"17:50",45,0],
 ["dec-19-50",19,19,2275196483,19,"18:50",25,1]
];
function decStudySignature(t){
 const v=JSON.stringify([t.time,t.minutes,t.courseId,t.chapterId??null,t.kind,t.title,t.description??null]);let h=2166136261;
 for(let i=0;i<v.length;i++)h=Math.imul(h^v.charCodeAt(i),16777619);
 return h>>>0;
}
function applyDecStudyPlan2026(s){
 if(!s.schedule.length||s.settings.dec8StudyPlan2026)return false;
 const date=n=>'2026-12-'+String(n).padStart(2,'0');
 const minutes=time=>{const [h,m]=String(time).split(':').map(Number);return 60*h+m;};
 const time=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
 const changes=decStudyPlan2026.flatMap(([id,original,prior,signature,day,start,len,optional])=>{
  const t=s.schedule.find(t=>t.id===id);
  return t&&!s.taskDone[id]&&[date(original),date(prior)].includes(t.date)&&decStudySignature(t)===signature
   ?[{t,day:date(day),start:minutes(start),len,optional}]:[];
 });
 if(!changes.length)return false;
 const reserved=new Map(), targets=new Set(changes.map(({t})=>t));
 const reserve=(day,start,len)=>{if(!Number.isFinite(start))return;if(!reserved.has(day))reserved.set(day,[]);reserved.get(day).push([start,start+len]);};
 for(const t of s.schedule)if(!targets.has(t)&&!s.taskDone[t.id])reserve(t.date,minutes(t.time),t.kind==='exam'?120:Number(t.minutes)||1);
 for(const e of s.exams)reserve(e.date,minutes(e.time),120);
 for(const {t,day,start,len,optional} of changes){
  const available=x=>!(reserved.get(day)||[]).some(([a,b])=>x<b&&a<x+len);
  let slot=start;
  while(slot+len<=1410&&!available(slot))slot+=5;
  if(slot+len>1410){slot=start-5;while(slot>=840&&!available(slot))slot-=5;if(slot<840){reserve(t.date,minutes(t.time),t.minutes);continue;}}
  t.date=day;t.time=time(slot);t.minutes=len;
  if(optional)t.optional=true;
  reserve(day,slot,len);
 }
 s.settings.dec8StudyPlan2026=true;
 return true;
}
// Approved Dec 8 final revision: keep task IDs, exam dates, and all completion data.
function applyApprovedDecPlan2026(s){
 if(!s.schedule.length||!courses.length||s.settings.approvedDecPlan2026)return false;
 const date=n=>'2026-12-'+String(n).padStart(2,'0');
 const original=new Map(decStudyPlan2026.map(row=>[row[0],row[1]]));
 const plan={econ211:{6:8,7:8,13:14,14:14,15:15,16:15,17:15,18:16,19:16,21:16},bus214:{4:8,6:8,7:9,8:9,9:10,10:10},econ421:{1:17,2:17,4:17,6:17,7:18,8:18}};
 const chapters=new Map(courses.flatMap(c=>c.chapters.map(ch=>[ch.id,Number(ch.number)])));
 const clock=v=>{const [h,m]=String(v).split(':').map(Number);return h*60+m;};
 const display=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
 const changes=[];
 for(const t of s.schedule){
  const old=original.get(t.id);
  if(!old||t.kind==='exam'||s.taskDone[t.id])continue;
  const n=chapters.get(t.chapterId);
  let day=plan[t.courseId]?.[n];
  // Review and practice sessions without a linked chapter follow their subject.
  if(t.courseId==='bus214'&&old>=13)day=old>=19?19:14;
  if(!day){
   if(t.courseId==='econ211')day=old<=8?8:old<=14?14:old<=16?15:16;
   if(t.courseId==='econ421')day=old<=15?17:18;
   if(t.courseId==='bus214')day=old<=7?8:old<=9?9:10;
   if(t.courseId==='soc200')day=old<=7?9:old<=10?10:13;
   if(t.courseId==='salm105')day=old<=11?11:12;
  }
  if(day)changes.push({t,day,order:(n||99),duration:Math.max(15,Math.min(Number(t.minutes)||45,75))});
 }
 if(!changes.length)return false;
 // Keep the explicit preliminary ADA review, without duplicating it.
 if(!s.schedule.some(t=>t.id==='approved-dec14-bus214-review'||(t.courseId==='bus214'&&t.kind!=='exam'&&((!original.has(t.id)&&t.date===date(14))||changes.some(x=>x.t===t&&x.day===14))))){
  const t={id:'approved-dec14-bus214-review',courseId:'bus214',kind:'study',title:'مراجعة مبدئية شاملة — إدا 214',description:'مراجعة خفيفة للفصول 4 و6 و7 و8 و9 و10.',date:date(14),time:'21:00',minutes:30};
  s.schedule.push(t);changes.push({t,day:14,order:99,duration:30});
 }
 const targets=new Set(changes.map(x=>x.t)), reserved=new Map();
 const reserve=(d,start,len)=>{if(!Number.isFinite(start))return;if(!reserved.has(d))reserved.set(d,[]);reserved.get(d).push([start,start+len]);};
 for(const t of s.schedule)if(!targets.has(t)&&!s.taskDone[t.id])reserve(t.date,clock(t.time),t.kind==='exam'?120:Number(t.minutes)||30);
 for(const e of s.exams)reserve(e.date,clock(e.time),120);
 const priority={soc200:0,salm105:0,econ211:0,econ421:0,bus214:1};
 changes.sort((a,b)=>a.day-b.day||(priority[a.t.courseId]??2)-(priority[b.t.courseId]??2)||a.order-b.order||a.t.id.localeCompare(b.t.id));
 const cursor=new Map();
 for(const {t,day,duration} of changes){
  const d=date(day);
  let start=cursor.get(d)||960;
  const free=x=>!(reserved.get(d)||[]).some(([a,b])=>x<b&&a<x+duration);
  while(start+duration<=1435&&!free(start))start+=5;
  if(start+duration>1435){start=540;while(start+duration<=1435&&!free(start))start+=5;}
  // Never change the approved day, even if a custom session fills the calendar.
  t.date=d;t.minutes=duration;
  if(start+duration<=1435){t.time=display(start);reserve(d,start,duration);cursor.set(d,start+duration+10);}
 }
 s.settings.approvedDecPlan2026=true;
 return true;
}
// Exact approved schedule, independent of previous task IDs or date migrations.
function applyFinalDecPlanV3(s){
 if(!courses.length||s.settings.finalDecPlanV3)return false;
 const date=n=>'2026-12-'+String(n).padStart(2,'0');
 const spec=[
 [8,'econ211',6,7],[8,'bus214',4,6],
 [9,'soc200','الجزء الأول'],[9,'bus214',7,8],
 [10,'soc200','الجزء الثاني'],[10,'bus214',9,10],
 [11,'salm105','النصف الأول والتجميعات'],
 [12,'salm105','النصف الثاني والمراجعة والاختبارات التجريبية'],
 [13,'soc200','مراجعة شاملة بعد اختبار سلم'],
 [14,'econ211',13,14],[14,'bus214','مراجعة مبدئية خفيفة'],
 [15,'econ211',15,16,17],[16,'econ211',18,19,21],[16,'econ211','مراجعة شاملة'],
 [17,'econ421',1,2,4,6],[18,'econ421',7,8],[18,'econ421','القوانين والمراجعة الشاملة'],
 [19,'bus214','مراجعة شاملة بعد الاختبارين'],[20,'bus214','مراجعة نهائية قبل الاختبار']
 ];
 const known=new Set(decStudyPlan2026.map(row=>row[0]));
 const eligible=t=>t.kind!=='exam'&&(known.has(t.id)||t.id==='approved-dec14-bus214-review'||String(t.id).startsWith('approved-v3-'));
 const pool=s.schedule.filter(eligible), retained=s.schedule.filter(t=>!eligible(t)||s.taskDone[t.id]);
 const used=new Set(), cursor=new Map();
 const clock=v=>{const [h,m]=String(v).split(':').map(Number);return h*60+m;};
 const fmt=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
 for(const [day,courseId,...items] of spec){
  for(const item of items){
   const chapter=typeof item==='number'?courses.find(c=>c.id===courseId)?.chapters.find(ch=>Number(ch.number)===item):null;
   const title=typeof item==='number'?'الفصل '+item+(chapter?' — '+chapter.title:''):item;
   const id='approved-v3-'+day+'-'+courseId+'-'+(typeof item==='number'?item:'review');
   const old=pool.find(t=>!used.has(t.id)&&t.courseId===courseId&&(t.id===id||(chapter&&t.chapterId===chapter.id)));
   if(old)used.add(old.id);
   if(old&&s.taskDone[old.id])continue;
   const duration=typeof item==='number'?(courseId==='bus214'?45:60):day===14?30:day===20?30:90;
   const d=date(day);
   const exams=s.exams.filter(e=>e.date===d).map(e=>clock(e.time)).filter(Number.isFinite);
   let start=cursor.get(day)??(day===20?Math.max(360,(exams.length?Math.min(...exams):540)-60):Math.max(960,...exams.map(x=>x+120)));
   const blocked=retained.filter(t=>t.date===d&&!s.taskDone[t.id]).map(t=>[clock(t.time),clock(t.time)+(t.kind==='exam'?120:Number(t.minutes)||30)]);
   for(const x of exams)blocked.push([x,x+120]);
   while(blocked.some(([a,b])=>start<b&&a<start+duration)&&start+duration<1440)start+=5;
   if(start+duration>1440)start=720;
   const task={...(old||{}),id:old?.id||id,courseId,kind:'study',title,date:d,time:fmt(start),minutes:duration,description:typeof item==='number'?'مذاكرة الفصل والتدريب على الأسئلة.':'حسب الجدول المعتمد.'};
   if(chapter)task.chapterId=chapter.id;else delete task.chapterId;
   delete task.optional;
   retained.push(task);cursor.set(day,start+duration+10);
  }
 }
 s.schedule=retained;
 s.settings.finalDecPlanV3=true;
 return true;
}
// Apply the later ADA-only adjustment to both existing and new study calendars.
function applyAdaDateAdjustment2026(s){
 if(!s.settings.finalDecPlanV3||s.settings.adaDateAdjustment2026)return false;
 const spec=[[4,'dec-06-03',8,9],[6,'dec-07-07',8,9],[7,'dec-08-11',9,10],[8,'dec-09-15',9,10],[9,'dec-10-19',10,11],[10,'dec-13-30',10,11]];
 const date=d=>'2026-12-'+String(d).padStart(2,'0');
 const clock=v=>{const [h,m]=String(v).split(':').map(Number);return h*60+m;};
 const show=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
 const groups=new Map(),targets=new Set();
 for(const [chapter,original,prior,day] of spec){
  const id='approved-v3-'+prior+'-bus214-'+chapter;
  const t=s.schedule.find(t=>t.courseId==='bus214'&&t.kind==='study'&&(t.id===id||(t.id===original&&t.chapterId==='bus214-ch'+chapter)));
  if(!t||s.taskDone[t.id])continue;
  if(!groups.has(day))groups.set(day,[]);
  groups.get(day).push(t);targets.add(t);
 }
 const edits=[];
 for(const [day,tasks] of groups){
  const d=date(day);
  const block=s.schedule.filter(t=>t.date===d&&!targets.has(t)&&!s.taskDone[t.id]).map(t=>[clock(t.time),t.kind==='exam'?120:Number(t.minutes)||30]);
  for(const e of s.exams.filter(e=>e.date===d))block.push([clock(e.time),120]);
  const busy=block.filter(([start])=>Number.isFinite(start)).map(([start,len])=>[start,start+len]);
  const after=Math.max(960,...busy.map(([,end])=>end+10));
  const fit=from=>{
   const slots=[];let start=from;
   for(const t of tasks){
    const len=Number(t.minutes)||45;
    while(start+len<=1410&&busy.some(([a,b])=>start<b+10&&a-10<start+len))start+=5;
    if(start+len>1410)return null;
    slots.push({t,date:d,time:show(start)});start+=len+10;
   }
   return slots;
  };
  const slots=fit(after)||fit(540);
  if(!slots)return false;
  edits.push(...slots);
 }
 for(const {t,date,time} of edits){t.date=date;t.time=time;}
 s.settings.adaDateAdjustment2026=true;
 return true;
}

/* Final calendar confirmed 11 December 2026. Only managed study sessions are replaced. */
function applyDec11Plan2026(s){
 if(!courses.length||s.settings.approvedDec11Plan2026)return false;
 const plan=[
 [11,'salm105','الفصول 1–6',150],[11,'soc200','دوركايم وفيبر وماركس (الموضوعات 1–3)',120],
 [12,'salm105','الفصول 7–12',150],[12,'salm105','التجميعات والمراجعة الشاملة',75],
 [13,'soc200','التفاعلية الرمزية والتبادل الاجتماعي والتمثيل المسرحي والوصم (الموضوعات 4–7)',150],[13,'soc200','مراجعة شاملة',60],
 [14,'bus214','الفصلان 4 و6',90],[14,'econ421','الفصول 1 و2 و4 و6',180],
 [15,'bus214','الفصلان 7 و8',90],[15,'econ421','الفصلان 7 و8',150],
 [16,'bus214','الفصلان 9 و10',90],[16,'econ211','الفصول 6 و7 و13 و14 و15 (راجع أي فصل منجز)',180],
 [17,'econ211','الفصول 16 و17 و18 و19 و21',210],
 [18,'econ211','مراجعة شاملة واختبار تجريبي',100],[18,'econ421','مراجعة شاملة واختبار تجريبي',100],
 [19,'bus214','مراجعة بعد الاختبارين',90],
 [20,'bus214','مراجعة نهائية قبل الاختبار فقط',45]
 ];
 const known=new Set(decStudyPlan2026.map(row=>row[0]));
 const managed=t=>t.kind!=='exam'&&(known.has(t.id)||t.id==='approved-dec14-bus214-review'||String(t.id).startsWith('approved-v3-')||String(t.id).startsWith('approved-dec11-'));
 const retained=s.schedule.filter(t=>!managed(t)||s.taskDone[t.id]);
 const clock=v=>{const [h,m]=String(v).split(':').map(Number);return h*60+m;};
 const fmt=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
 const cursor=new Map();
 for(let i=0;i<plan.length;i++){
  const [day,courseId,title,minutes]=plan[i],date='2026-12-'+day,id='approved-dec11-'+day+'-'+i;
  if(retained.some(t=>t.id===id))continue;
  const exams=s.exams.filter(e=>e.date===date).map(e=>clock(e.time)).filter(Number.isFinite);
  let start=cursor.get(day)??(day===20?Math.max(360,(exams.length?Math.min(...exams):630)-75):Math.max(day===11?1050:day===14||day===16?840:960,...exams.map(x=>x+120)));
  const busy=retained.filter(t=>t.date===date&&!s.taskDone[t.id]).map(t=>[clock(t.time),clock(t.time)+(t.kind==='exam'?120:Number(t.minutes)||30)]);
  for(const x of exams)busy.push([x,x+120]);
  while(busy.some(([a,b])=>start<b&&a<start+minutes)&&start+minutes<1440)start+=5;
  if(day===20&&exams.length&&start+minutes>Math.min(...exams))continue;
  if(start+minutes>1440){start=720;while(busy.some(([a,b])=>start<b&&a<start+minutes)&&start+minutes<1440)start+=5;}
  retained.push({id,date,courseId,kind:'study',title,time:fmt(start),minutes,description:'حسب الجدول المعتمد؛ الأولوية للمادة الأقرب للاختبار، وراجع المنجز بدلاً من إعادته.'});
  cursor.set(day,start+minutes+15);
 }
 s.schedule=retained;s.settings.approvedDec11Plan2026=true;
 return true;
}

/* 12 December: SALM only today, SOC only tomorrow; preserve completed history and exam times. */
function applyDec12Focus2026(s){
 if(!s.settings.approvedDec11Plan2026||s.settings.dec12Focus2026)return false;
 const byId=new Map(s.schedule.map(t=>[t.id,t]));
 const groups=[
  ['2026-12-12',['approved-dec11-11-0','approved-dec11-12-2','approved-dec11-12-3']],
  ['2026-12-13',['approved-dec11-11-1','approved-dec11-13-4','approved-dec11-13-5']]
 ];
 const clock=v=>{const [h,m]=String(v).split(':').map(Number);return h*60+m;};
 const fmt=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
 for(const [date,ids] of groups){
  const tasks=ids.map(id=>byId.get(id)).filter(t=>t&&!s.taskDone[t.id]);
  const moving=new Set(tasks);
  const busy=s.schedule.filter(t=>t.date===date&&!moving.has(t)&&!s.taskDone[t.id]).map(t=>[clock(t.time),clock(t.time)+(t.kind==='exam'?120:Number(t.minutes)||30)]);
  for(const e of s.exams.filter(e=>e.date===date))busy.push([clock(e.time),clock(e.time)+120]);
  const fit=from=>{
   let start=from;const slots=[];
   for(const t of tasks){
    const len=Number(t.minutes)||30;
    while(start+len<=1440&&busy.some(([a,b])=>start<b&&a<start+len))start+=5;
    if(start+len>1440)return null;
    slots.push([t,start]);start+=len+15;
   }
   return slots;
  };
  const slots=fit(960)||fit(540);
  if(!slots)return false;
  for(const [t,start] of slots){t.date=date;t.time=fmt(start);}
 }
 s.settings.dec12Focus2026=true;
 return true;
}

/* Combine the approved single-subject days into one calendar session each. */
function applyDec12SingleSession2026(s){
 if(!s.settings.dec12Focus2026||s.settings.dec12SingleSession2026)return false;
 const groups=[
  ['2026-12-12','salm105','سلم 105 — كامل التحديد: الفصول 1–12 والتجميعات والمراجعة',['approved-dec11-11-0','approved-dec11-12-2','approved-dec11-12-3']],
  ['2026-12-13','soc200','جمع 200 — كامل تحديد النظرية الاجتماعية والمراجعة',['approved-dec11-11-1','approved-dec11-13-4','approved-dec11-13-5']]
 ];
 for(const [date,courseId,title,ids] of groups){
  const parts=s.schedule.filter(t=>ids.includes(t.id)&&t.date===date);
  if(!parts.length)continue;
  const pending=parts.filter(t=>!s.taskDone[t.id]),active=pending.length?pending:parts;
  const id='approved-dec12-single-'+courseId;
  const minutes=active.reduce((sum,t)=>sum+(Number(t.minutes)||0),0);
  const time=active.map(t=>t.time).sort()[0]||'16:00';
  const description='مذاكرة المادة كاملة في جلسة واحدة؛ خذ فترات راحة بين الأجزاء ولا تعد ما أنجزته سابقاً إلا للمراجعة.';
  s.schedule=s.schedule.filter(t=>!parts.includes(t));
  if(!s.schedule.some(t=>t.id===id))s.schedule.push({id,date,courseId,title,minutes,time,kind:'study',description});
  if(!pending.length)s.taskDone[id]=true;
 }
 s.settings.dec12SingleSession2026=true;
 return true;
}

async function boot(){
 let secret=new URLSearchParams(location.hash.slice(1)).get('access'),startError='';
 if(secret)history.replaceState(null,'',location.pathname+location.search+'#home');
 try{await db.openDB();const values=await Promise.all([db.get('courses'),db.get('state'),db.get('packMeta'),db.get('quiz'),db.get('timer')]);courses=values[0]||[];state=applyState(values[1]);packMeta=values[2]||{};quiz=values[3]||null;timer=values[4]||null;
 if(!values[1]){let legacy;try{legacy=JSON.parse(localStorage.getItem('studyhub-v1'));}catch{}if(legacy){const migrated=migrateV1(legacy,state);state=migrated.state;courses=mergeCourses(courses,migrated.courses);await db.putMany([['state',clone(state)],['courses',clone(courses)]]);}}
 if(!secret)secret=await db.get('access');
 if(secret){try{await loadRemote(secret);}catch(error){if(!courses.length)startError=error.message;else toast('المحتوى المحفوظ جاهز. لم يمكن فحص التحديث الآن.');}}
 const planUpdated=applyFinalDecPlanV3(state);
 const adaUpdated=applyAdaDateAdjustment2026(state);
 const dec11Updated=applyDec11Plan2026(state);
 const dec12Updated=applyDec12Focus2026(state);
 const singleUpdated=applyDec12SingleSession2026(state);
 let mistakesReset=false;
 if(courses.length&&!state.settings.practiceMistakesClearedDec8){
  for(const stats of Object.values(state.questionStats)){
   if(!stats||typeof stats!=='object')continue;
   stats.needsReview=false;
   stats.dismissedWrong=Number(stats.wrong)||0;
  }
  state.settings.practiceMistakesClearedDec8=true;
  mistakesReset=true;
 }
 if(singleUpdated||dec12Updated||dec11Updated||adaUpdated||planUpdated||mistakesReset)await save();
 rebuild();selectedDay=today();calendarMonth=selectedDay.slice(0,7);render();if(startError)$('#main').innerHTML=welcomeView(startError);
 if('BroadcastChannel'in window){busChannel=new BroadcastChannel('study-hub');busChannel.onmessage=event=>{if(event.data?.type==='saved'&&document.visibilityState==='visible')$('#connection').textContent='تحديث في تبويب آخر؛ أعد تحميله للمزامنة';};}
 if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
 if(navigator.storage?.persist)navigator.storage.persist().catch(()=>{});
 setInterval(updateClocks,1000);setInterval(checkReminder,30000);checkReminder();
 }catch(error){console.error(error);$('#main').innerHTML=welcomeView('تعذر فتح التخزين المحلي. افتح الرابط في نافذة عادية واسمح ببيانات الموقع.');refreshNav();}
}
boot();
