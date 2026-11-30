import {randomUUID,randomBytes,createHash,createHmac} from 'node:crypto';
import {databaseConfigured,getDatabase} from './database.mjs';
import {createAgentApi,createFacilityApi} from './agents.mjs';
import {createAssistance} from './assistance.mjs';
import {patientFromRegister,patientSnapshot} from './patients.mjs';
import {aiInputKey,publicAIWork} from './ai-work.mjs';

export const hashToken=t=>createHash('sha256').update(t).digest('hex');
const uuid=s=>typeof s==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(s);
const token=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{43}$/.test(s);
const allow={hospital:['clinicalReview','intakeDetails','consultation','research','clearDecline','requestDetails','attest','source','parse','applyExtraction','supplement','ready','provideInfo','expand','prep','handoff','ack','relink','transferPlan','handoffRequest','send','publish'],patient:['customPreferences','profile','preferences','consent','choose','rejectCandidates'],facility:['facilityContact','facilityUpdate','response','visit']};
function credentialsFor(M,owner){return Object.fromEntries(['hospital','patient',...M.facilities.map(f=>'facility/'+f.id)].map(key=>[key,key==='hospital'?owner:createHmac('sha256',owner).update(key).digest('base64url')]));}
export function projectState(M,state,grant){
 const s=structuredClone(state);
 if(grant.role!=='hospital'&&s.patientRecord)delete s.patientRecord.registerId;
 if(grant.role==='facility'){
  const own=grant.facility,shared=s.selected===own&&s.shareConsent;
  s.responses=s.responses[own]?{[own]:s.responses[own]}:{};s.inquiries=s.inquiries.includes(own)?[own]:[];
  s.roundHistory=[];s.responseHistory=(s.responseHistory||[]).filter(x=>x.id===own);s.fieldHistory=[];s.consultation=null;s.researchReason=null;s.clinicalReview=null;s.matchingFeedback=[];s.adaptationHistory=[];
  s.unresolvedFields=M.unresolved(state).map(k=>M.fields[k]);
  s.events=[];s.agentRuns=[];s.lastAgent=null;s.extraction=null;s.assistance=null;s.assistanceRuns=[];s.sentInquiryDraft='';
  s.inquiryNotes=s.inquiryNotes[own]?{[own]:s.inquiryNotes[own]}:{};s.inquiryRequests=s.inquiryRequests?.[own]?{[own]:s.inquiryRequests[own]}:{};
  s.facilityUpdates=s.facilityUpdates[own]?{[own]:s.facilityUpdates[own]}:{};
  if(!shared){s.patient='비식별 의뢰 대상자';delete s.patientRecord;s.data=Object.fromEntries(['treatment','period','isolation'].map(k=>[k,s.data[k]||'']));s.transferPlan=null;s.source=Object.entries(s.data).map(([k,v])=>M.fields[k]+': '+v).join('\n');s.inquiryDraft=s.inquiries.includes(own)?state.sentInquiryDraft||'':'';s.visit=null;}
 }
 return s;
}
export function createCasesApi(M,{store,configured=()=>databaseConfigured(),agent=createAgentApi(M),facility=createFacilityApi(M),assist=createAssistance(M)}={}){
 const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
 const response=(row,grant,extra={})=>json({id:row.id,revision:row.revision,profileRevision:row.profileRevision||'',updatedAt:row.updated_at||null,state:projectState(M,row.state,grant),aiWork:publicAIWork(M,row,grant),role:grant.role,facility:grant.facility||null,synthetic:true,...(grant.role==='hospital'&&grant.rawAccess&&row.state.accessVersion===2?{credentials:credentialsFor(M,grant.rawAccess)}:{}),...extra});
 return async request=>{
  const url=new URL(request.url);if(url.pathname!=='/api/cases')return null;
  if(request.method==='GET'&&url.searchParams.get('status')==='1')return json({available:configured(),storage:configured()?'postgresql':'unavailable',syntheticOnly:true});
  if(!configured())return json({error:'공유 저장소 연결을 준비하고 있습니다. 잠시 후 다시 시도해 주세요.'},503);
  const db=store||getDatabase();
  try{
   let body={};
   if(request.method==='POST'){
    if(!request.headers.get('content-type')?.includes('application/json'))return json({error:'JSON 요청이 필요합니다.'},415);
    const text=await request.text();if(text.length>80000)return json({error:'입력 크기를 줄여 주세요.'},413);body=JSON.parse(text);
    if(request.headers.get('origin')&&request.headers.get('origin')!==url.origin)return json({error:'허용되지 않은 요청입니다.'},403);
   }else if(request.method!=='GET')return json({error:'지원하지 않는 요청입니다.'},405);
   if(request.method==='POST'&&body.operation==='create'){
    if(!['normal','missing','unavailable'].includes(body.scenario))return json({error:'시나리오를 확인해 주세요.'},400);
    const id=randomUUID(),s=M.initial(body.scenario),credentials=credentialsFor(M,randomBytes(32).toString('base64url'));s.caseId='CB-'+id.slice(0,8).toUpperCase();s.accessVersion=2;
    s.requiresPatient=body.requiresPatient===true;s.requiresSchedule=body.requiresSchedule===true;s.requiresCoordination=body.requiresCoordination===true;
    let patient=null;if(body.patientSelection){patient=await patientFromRegister(db,body.patientSelection);if(!patient)return json({error:'환자 목록의 권한과 선택한 환자를 확인해 주세요.'},403);s.patientRecord=patientSnapshot(patient);s.patient=patient.name;s.age=patient.age;}
    const grants=Object.entries(credentials).map(([key,value])=>({hash:hashToken(value),role:key.split('/')[0],facility:key.split('/')[1]||''}));
    const row=await db.create(id,s,grants,patient);return response(row,{role:'hospital'},{credentials});
   }
   if(request.method==='POST'&&body.operation==='open-patient-case'){
    const p=await patientFromRegister(db,body.patientSelection);if(!p||!uuid(body.caseId))return json({error:'이 회송 기록의 조회 권한을 확인해 주세요.'},403);
    const credentials=credentialsFor(M,randomBytes(32).toString('base64url')),grants=Object.entries(credentials).map(([key,value])=>({hash:hashToken(value),role:key.split('/')[0],facility:key.split('/')[1]||''}));
    if(!await db.reopenPatientCase(body.caseId,p.register_id,p.id,grants))return json({error:'이 환자의 회송 기록을 찾을 수 없습니다.'},404);
    const row=await db.read(body.caseId,hashToken(credentials.hospital));return response(row,{role:'hospital'},{credentials});
   }
   const id=url.searchParams.get('id'),key=request.headers.get('authorization')?.replace(/^Bearer /,'');
   if(!uuid(id)||!token(key))return json({error:'회송 건의 유효한 이용 링크가 필요합니다.'},401);
   const row=await db.read(id,hashToken(key));if(!row)return json({error:'이용 링크를 확인해 주세요.'},403);
   row.rawAccess=key;
   if(request.method==='GET')return response(row,row);
   if(!uuid(body.requestId)||!Number.isInteger(body.revision)||body.revision<0)return json({error:'요청 정보를 확인해 주세요.'},400);
   if(await db.replay(id,body.requestId))return response(row,row,{replayed:true});
   const sameFacilityView=row.role==='facility'&&body.operation==='transition'&&['response','visit'].includes(body.action?.type)&&body.viewKey===M.assistanceKey(projectState(M,row.state,row));
   if(row.revision!==body.revision&&!sameFacilityView)return response(row,row,{conflict:true});
   if(body.operation==='assign-patient'){
    if(row.role!=='hospital')return json({error:'의뢰기관에서만 대상 환자를 확인할 수 있습니다.'},403);
    if(row.state.stage!==0||row.state.parsed||row.state.doctorApproved)return json({error:'회송 정보 확인 이후에는 대상 환자를 바꿀 수 없습니다. 새 회송 건을 만들어 주세요.'},422);
    const p=await patientFromRegister(db,body.patientSelection);if(!p)return json({error:'환자 목록의 권한과 선택한 환자를 확인해 주세요.'},403);
    const next=structuredClone(row.state);if(next.patientRecord?.id!==p.id){next.source=M.initial(next.scenario).source;next.data={};next.extraction=null;next.parsed=false;next.doctorApproved=false;}next.patientRecord=patientSnapshot(p);next.patient=p.name;next.age=p.age;
    next.events.unshift({type:'patient',actor:'hospital',detail:'등록 환자 정보를 확인하여 회송 대상자로 불러옴',time:new Date().toISOString()});next.metrics.actions++;
    const saved=await db.commit(row,next,body.requestId);return saved?response(saved,row):response(await db.read(id,hashToken(key)),row,{conflict:true});
   }
   if(body.operation==='simulate'){
    if(row.role!=='hospital'||!['demoResponses','timeout'].includes(body.action?.type))return json({error:'발표자용 모의 처리는 의뢰기관에서만 실행할 수 있습니다.'},403);
    const next=M.transition(row.state,body.action,'simulation'),saved=await db.commit(row,next,body.requestId);
    return saved?response(saved,row):response(await db.read(id,hashToken(key)),row,{conflict:true});
   }
   if(['assist','review-preferences'].includes(body.operation)){
    const patientReview=body.operation==='review-preferences';
    if(patientReview?row.role!=='patient':row.role!=='hospital')return json({error:patientReview?'환자용 안내 링크에서 요청해 주세요.':'AI 분석은 의뢰기관에서 요청해 주세요.'},403);
    if(!row.state.consent||row.state.stage<1||patientReview&&row.state.stage!==1)return json({error:'희망 조건과 기관 문의 동의를 확인한 뒤 분석할 수 있습니다.'},422);
    const inputKey=M.assistanceKey(row.state);
    if(row.state.assistance?.inputKey===inputKey&&body.force!==true)return response(row,row);
    const lease=randomUUID();
    if(!await db.startAI(id,lease,aiInputKey(M,row.state),M.assistanceAction(row.state)))return response(await db.read(id,hashToken(key)),row,{processing:true});
    try{
     const result=await assist(row.state);
     if(result.mode!=='live'||result.action!==M.assistanceAction(row.state))throw Error('AI 분석 결과를 확인하지 못했습니다.');
     const latest=await db.read(id,hashToken(key));
     if(!latest||latest.ai_job?.id!==lease||!latest.state.consent||M.assistanceKey(latest.state)!==inputKey){
      await db.finishAI(id,lease,'superseded');
      return response(await db.read(id,hashToken(key)),row,{conflict:true});
     }
     const next=structuredClone(latest.state);
     next.assistance={...result,inputKey};
     next.assistanceRuns=[{at:result.at,action:result.action,model:result.model,round:next.round},...(next.assistanceRuns||[])].slice(0,20);
     next.events.unshift({type:'assistance',actor:row.role,detail:'AI 후보 근거·문의 초안·회신 분석 확인 · '+result.actionText,time:new Date().toISOString()});
     const saved=await db.commit(latest,next,body.requestId);
     await db.finishAI(id,lease,saved?'completed':'superseded',!!result.cached);
     return response(await db.read(id,hashToken(key)),row,saved?{}:{conflict:true});
    }catch(e){
     await db.finishAI(id,lease,'failed');
     if(e.storageFailure)throw e;
     return json({error:'AI 분석을 완료하지 못했습니다. 기존 기록은 유지됩니다. 다시 분석하거나 업무를 계속해 주세요.',code:'ASSISTANCE_UNAVAILABLE'},503);
    }finally{await db.release(id,lease);}
   }
   if(body.operation==='advance'){
    if(row.role==='facility')return json({error:'수용기관은 직접 회신해 주세요.'},403);
    const s=row.state;if(!s.consent||s.stage!==2||s.manualInquiry)return response(row,row);
    const lease=randomUUID();if(!await db.claim(id,lease))return response(row,row,{processing:true});
    try{
     let next=structuredClone(s);
     if(body.basic===true)next.inquiryDraft=['treatment','period','isolation'].map(k=>M.fields[k]+': '+next.data[k]).join('\n');
     const pending=s.inquiries.filter(f=>!s.responses[f]);
     if(pending.length){
      const replies=await Promise.all(pending.map(async f=>{const r=await facility(new Request(url.origin+'/api/facility',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query:M.facilityRequest(next,f)})}));if(!r.ok)throw Error('기관 응답을 확인하지 못했습니다.');return (await r.json()).receipt;}));
      for(const receipt of replies)next=M.transition(next,{type:'receipt',receipt},'simulation');
     }
     if(body.basic===true){next.automationMode='basic';next.lastAgent=null;if(M.accepted(next).length&&next.inquiries.every(id=>next.responses[id]&&next.responses[id].status!=='more'))next=M.transition(next,{type:'publish'},'hospital');}
     else{
     const r=await agent(new Request(url.origin+'/api/agent',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({state:next})})),a=await r.json();
     if(!r.ok)return json({error:a.error||'회신 분석을 다시 시도해 주세요.'},503);
     next=M.transition(next,{type:'recordAgent',result:a},'hospital');
     if(a.nextAction==='present_candidates'&&M.accepted(next).length&&next.inquiries.every(id=>next.responses[id]&&next.responses[id].status!=='more'))next=M.transition(next,{type:'publish'},'hospital');
     }
     const saved=await db.commit(row,next,body.requestId);return saved?response(saved,row):response(await db.read(id,hashToken(key)),row,{conflict:true});
    }finally{await db.release(id,lease);}
   }
   if(body.operation!=='transition'||!allow[row.role].includes(body.action?.type))return json({error:'이 화면에서 처리할 수 없는 작업입니다.'},403);
   if(row.state.requiresPatient&&!row.state.patientRecord&&['attest','parse','applyExtraction','ready'].includes(body.action.type))return json({error:'먼저 환자를 검색하거나 등록해 회송 대상자를 확인해 주세요.'},422);
   if(row.role==='facility'&&body.action.id!==row.facility)return json({error:'해당 기관의 작업만 처리할 수 있습니다.'},403);
   const next=M.transition(row.state,body.action,row.role),profileUpdate=['facilityUpdate','facilityContact'].includes(body.action.type)?{id:row.facility,body:next.facilityUpdates[row.facility]}:null,saved=await db.commit(row,next,body.requestId,profileUpdate);
   return saved?response(saved,row):response(await db.read(id,hashToken(key)),row,{conflict:true});
  }catch(e){
   if(e instanceof SyntaxError)return json({error:'요청 형식을 확인해 주세요.'},400);
   // Never return database errors, queries, connection strings or provider credentials.
   if(e.storageFailure||e.code||e instanceof TypeError||e.message==='DB_NOT_CONFIGURED'){console.warn('CareBridge shared storage unavailable');return json({error:'공유 기록을 저장하지 못했습니다. 기록은 변경하지 않았습니다. 다시 시도해 주세요.'},503);}
   return json({error:String(e.message||'요청을 처리하지 못했습니다.').slice(0,240)},422);
  }
 };
}
