import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import M from '../web/model.js';
import {createStore} from '../worker/database.mjs';
import {createCasesApi} from '../worker/cases.mjs';
import {assistanceContext,validateAssistance} from '../worker/assistance.mjs';
import {publicAIWork} from '../worker/ai-work.mjs';
import A from '../web/ai-coworker.js';
let pg,store,api;
const resultFor=s=>{const c=assistanceContext(M,s);return {...validateAssistance(c,{action:c.action,recommendations:c.ranked.map(f=>({id:f.id,reasonCodes:['treatment','distance']})),interpretations:c.responses.map(r=>({id:r.id,status:r.status,quote:r.text,focusCode:r.focusCodes[0]})),checkIds:c.checks.map(x=>x.id),draft:c.stage===1?'수용 문의\n'+c.requiredLines.join('\n')+'\n수용 여부를 확인해 주세요.':''}),mode:'live',model:'test-only',at:new Date().toISOString()};};
before(async()=>{pg=new PGlite();store=createStore({query:async(q,p)=>(await pg.query(q,p)).rows,batch:async qs=>pg.transaction(async tx=>{for(const q of qs)await tx.exec(q);})});await store.init();api=createCasesApi(M,{store,configured:()=>true,assist:async s=>resultFor(s)});});
after(async()=>pg.close());
async function read(c,role='hospital',target=api){const r=await target(new Request('https://demo.test/api/cases?id='+c.id,{headers:{Authorization:'Bearer '+c.credentials[role]}}));assert.equal(r.status,200);return r.json();}
async function post(c,role,body,target=api){const current=await read(c,role);const r=await target(new Request('https://demo.test/api/cases?id='+c.id,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+c.credentials[role]},body:JSON.stringify({revision:current.revision,requestId:randomUUID(),...body})}));return {status:r.status,...await r.json()};}
async function prepared(consent=true){const r=await api(new Request('https://demo.test/api/cases',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({operation:'create',scenario:'normal'})})),c=await r.json();for(const action of [{type:'attest',value:true},{type:'parse'},{type:'clinicalReview',confirmed:true,reviewer:'QA'},{type:'ready'}])assert.equal((await post(c,'hospital',{operation:'transition',action})).status,200);if(consent)await post(c,'patient',{operation:'transition',action:{type:'consent',value:true}});return c;}
function slow(){let begin,finish,calls=0;const started=new Promise(r=>begin=r),gate=new Promise(r=>finish=r),target=createCasesApi(M,{store,configured:()=>true,assist:async s=>{calls++;begin();await gate;return resultFor(s);}});return {target,started,finish,get calls(){return calls;}};}

test('실제 요청이 대기 중일 때 환자·간호사는 같은 SQL 작업 상태를 보며 중복 요청은 분석을 재실행하지 않는다',async()=>{
 const c=await prepared(),before=await read(c),slowJob=slow();
 const pending=post(c,'patient',{operation:'review-preferences'},slowJob.target);await slowJob.started;
 const patient=await read(c,'patient'),nurse=await read(c);
 assert.equal(patient.aiWork.status,'running');assert.equal(nurse.aiWork.jobId,patient.aiWork.jobId);assert.equal(patient.revision,before.revision);
 assert.equal((await read(c,'facility/saebom')).aiWork,null);
 assert.ok(!JSON.stringify(patient.aiWork).includes('가상약'));
 const duplicate=await post(c,'hospital',{operation:'assist'},slowJob.target);assert.equal(duplicate.processing,true);assert.equal(slowJob.calls,1);
 slowJob.finish();const done=await pending;assert.equal(done.status,200);assert.equal(done.aiWork.status,'completed');assert.equal(done.state.stage,1);assert.deepEqual(done.state.inquiries,[]);assert.equal(done.state.selected,null);
 assert.equal((await read(c)).aiWork.status,'completed');
 const reused=await post(c,'patient',{operation:'review-preferences'},slowJob.target);assert.equal(reused.revision,done.revision);assert.equal(slowJob.calls,1);
});
test('환자는 동의 전·기관 문의 후 AI 조건 검토를 시작하거나 의뢰기관 분석 권한을 사용할 수 없다',async()=>{
 const c=await prepared(false);assert.equal((await post(c,'patient',{operation:'review-preferences'})).status,422);
 assert.equal((await post(c,'hospital',{operation:'review-preferences'})).status,403);
 await post(c,'patient',{operation:'transition',action:{type:'consent',value:true}});
 assert.equal((await post(c,'patient',{operation:'assist'})).status,403);
 await post(c,'hospital',{operation:'transition',action:{type:'send',ids:['saebom']}});
 assert.equal((await post(c,'patient',{operation:'review-preferences'})).status,422);
});
test('AI 실패를 SQL에 기록하고 재시도로 복구하며 공급자 오류를 공개하지 않는다',async()=>{
 const c=await prepared(),failedApi=createCasesApi(M,{store,configured:()=>true,assist:async()=>{throw Error('PRIVATE_PROVIDER_TOKEN');}});
 const failure=await post(c,'patient',{operation:'review-preferences'},failedApi);assert.equal(failure.status,503);assert.ok(!JSON.stringify(failure).includes('PRIVATE_PROVIDER_TOKEN'));
 const failed=await read(c,'patient');assert.equal(failed.aiWork.status,'failed');assert.equal(A.describe({state:failed.state,work:failed.aiWork}).busy,false);
 const done=await post(c,'patient',{operation:'review-preferences',force:true});assert.equal(done.aiWork.status,'completed');assert.notEqual(done.aiWork.jobId,failed.aiWork.jobId);
 const rows=(await pg.query('SELECT status FROM cb_ai_jobs WHERE case_id=$1',[c.id])).rows;assert.equal(rows[0].status,'completed');
});
test('분석 중 조건 변경·동의 철회 시 로딩과 오래된 완료 표시를 중단하고 늦은 결과를 반영하지 않는다',async()=>{
 const c=await prepared(),job=slow(),pending=post(c,'patient',{operation:'review-preferences'},job.target);await job.started;
 await post(c,'patient',{operation:'transition',action:{type:'profile',profile:'nearby'}});
 const changed=await read(c,'patient');assert.equal(changed.state.consent,false);assert.equal(changed.aiWork.status,'idle');assert.equal(A.describe({state:changed.state,work:changed.aiWork}).busy,false);
 job.finish();const done=await pending;assert.equal(done.conflict,true);assert.equal(done.state.assistance,undefined);
 assert.equal((await pg.query('SELECT status FROM cb_ai_jobs WHERE case_id=$1',[c.id])).rows[0].status,'superseded');
});
test('시간 초과 후 시작한 새 작업을 늦게 돌아온 이전 작업이 덮어쓰거나 잠금 해제하지 않는다',async()=>{
 const c=await prepared(),old=slow(),pending=post(c,'patient',{operation:'review-preferences'},old.target);await old.started;
 await pg.query("UPDATE cb_ai_jobs SET started_at=now()-interval '60 seconds' WHERE case_id=$1",[c.id]);await pg.query("UPDATE cb_cases SET lease_until=now()-interval '1 second' WHERE id=$1",[c.id]);
 assert.equal((await read(c)).aiWork.status,'failed');
 const next=slow(),pendingNext=post(c,'patient',{operation:'review-preferences',force:true},next.target);await next.started;const nextId=(await read(c)).aiWork.jobId;
 old.finish();const stale=await pending;assert.equal(stale.conflict,true);assert.equal((await read(c)).aiWork.jobId,nextId);assert.equal((await read(c)).aiWork.status,'running');
 const lease=(await pg.query('SELECT lease_id FROM cb_cases WHERE id=$1',[c.id])).rows[0];assert.equal(lease.lease_id,nextId);
 next.finish();assert.equal((await pendingNext).aiWork.status,'completed');
});
test('작업 표시에는 분석 입력 원문을 넣지 않으며 캐시·대기·실패는 분석 중으로 꾸미지 않는다',()=>{
 const s=M.initial();s.stage=1;s.consent=true;s.assistance={mode:'live',inputKey:M.assistanceKey(s),action:M.assistanceAction(s),at:new Date().toISOString()};
 const saved=publicAIWork(M,{state:s},{role:'patient'});assert.ok(!JSON.stringify(saved).includes('가상약'));assert.equal(saved.cached,true);
 const cached=A.describe({state:s,work:saved});assert.equal(cached.busy,false);assert.ok(cached.title.includes('이전'));
 for(const status of ['failed','superseded','idle'])assert.equal(A.describe({state:s,work:{status}}).busy,false);
 assert.equal(A.describe({state:s,work:{status:'running'},requesting:true}).status,'running');
 const html=A.render({state:s,work:{status:'running'}});assert.ok(html.includes('ai-bot-spinner'));assert.ok(html.includes('aria-busy="true"'));
 assert.ok(!A.render({state:s,work:saved}).includes('ai-bot-spinner'));
});
