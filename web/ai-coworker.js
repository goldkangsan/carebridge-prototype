(function(root){
 'use strict';
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const replyTasks=['review_partial','provide_information','await_replies','adjust_conditions','patient_choice'];
 function describe({state:s,role='patient',work=null,requesting=false,requestError='',documentWorking=false,documentError='',available=true}={}){
  const canRetry=available&&s.consent&&(role==='hospital'||role==='patient'&&s.stage===1);
  if(documentWorking)return {status:'running',label:'원문 분석 중',title:'AI가 회송서 항목을 정리하고 있어요.',hint:'원문과 대조한 결과를 담당자가 확인합니다.',busy:true};
  if(role==='hospital'&&s.stage===0&&documentError)return {status:'failed',label:'분석 확인 필요',title:'회송서 분석을 완료하지 못했어요.',hint:'기본 항목 점검으로도 계속할 수 있습니다.',busy:false};
  if(work?.status==='running'){
   const replies=replyTasks.includes(work.task);
   return {status:'running',label:'분석 중',title:replies?'AI가 기관 회신을 정리하고 있어요.':'AI가 희망 조건과 후보를 검토하고 있어요.',hint:replies?'기관이 보낸 답변을 기준으로 정리합니다.':'등록된 처치·거리·비용 조건을 확인합니다.',busy:true};
  }
  if(requesting)return {status:'requesting',label:'분석 요청 중',title:'AI 검토를 요청하고 있어요.',hint:'요청 결과와 처리 상태를 확인합니다.',busy:true};
  if(work?.status==='failed'||requestError)return {status:'failed',label:'분석 확인 필요',title:'AI 검토를 완료하지 못했어요.',hint:'입력 내용은 저장되어 있어요. 담당자 확인은 계속할 수 있습니다.',busy:false,retry:canRetry};
  if(work?.status==='completed')return {status:'completed',label:work.cached?'저장된 검토 결과':'AI 검토 완료',title:work.cached?'이전 AI 검토 결과를 불러왔어요.':replyTasks.includes(work.task)?'기관 회신을 정리했어요.':'희망 조건과 후보 검토를 마쳤어요.',hint:s.stage===1?'문의할 병원은 담당자가 확인하고 선택합니다.':s.stage===3?'수용 가능한 병원을 직접 비교하고 선택해 주세요.':'수용·선택·완료 확인은 각 담당자가 진행합니다.',busy:false};
  if(role==='hospital'&&s.stage===0&&s.extraction)return {status:'completed',label:s.extraction.cached?'저장된 분석 결과':'원문 정리 완료',title:'회송서 항목을 정리하고 원문과 대조했어요.',hint:'미확정 처방과 누락 항목은 담당자가 확인합니다.',busy:false};
  if(role==='hospital'&&s.stage===0)return {status:'idle',label:'문서 확인 대기',title:'회송서의 필수 항목 정리를 도와드려요.',hint:'담당의 회송 결정을 확인한 뒤 AI 분석을 시작합니다.',busy:false};
  if(!s.consent&&s.stage<3)return {status:'idle',label:'입력 대기',title:'조건을 알려주시면 AI 검토를 도와드려요.',hint:'기관 문의 동의 후 조건 검토가 시작됩니다.',busy:false};
  if(!available)return {status:'idle',label:'담당자 확인',title:'담당자가 입력 내용을 확인하고 있어요.',hint:'AI 연결 확인 중에도 병원 연계 업무를 계속할 수 있습니다.',busy:false};
  if(work?.status==='superseded')return {status:'idle',label:'조건 변경됨',title:'변경된 조건으로 검토가 필요해요.',hint:'이전 분석을 새 조건의 결과로 사용하지 않습니다.',busy:false,retry:canRetry};
  return {status:'idle',label:s.stage===3?'선택 대기':'담당자 확인',title:s.stage===3?'수용 가능한 병원을 선택해 주세요.':s.stage>=4?'담당자가 방문 안내와 회신을 확인합니다.':'기관의 수용 답변을 기다리고 있어요.',hint:'병원 회신 대기는 AI 분석과 별도로 진행됩니다.',busy:false};
 }
 function render(options){
  const d=describe(options);
  return `<section class="ai-coworker ai-coworker--${d.status}" data-ai-coworker data-ai-status="${d.status}" role="status" aria-live="polite" aria-busy="${d.busy}"><span class="ai-bot-portrait" aria-hidden="true"><svg class="ai-bot" width="52" height="56" viewBox="0 0 64 64" fill="none"><path d="M32 9v8" stroke="#596fa3" stroke-width="2.5"/><circle cx="32" cy="8" r="3" fill="#8298c7"/><rect x="7" y="29" width="6" height="13" rx="3" fill="#c8d4eb"/><rect x="51" y="29" width="6" height="13" rx="3" fill="#c8d4eb"/><rect x="12" y="17" width="40" height="35" rx="12" fill="#f1f4fb" stroke="#586e9e" stroke-width="2"/><rect x="18" y="25" width="28" height="20" rx="7" fill="white"/><g class="ai-bot-eyes"><rect x="23" y="30" width="5" height="6" rx="2.5" fill="#2b3d70"/><rect x="36" y="30" width="5" height="6" rx="2.5" fill="#2b3d70"/></g><path d="M28 40q4 3 8 0" stroke="#8295ba" stroke-width="2" stroke-linecap="round"/><path d="M24 54v3m16-3v3" stroke="#b1c0dd" stroke-width="3" stroke-linecap="round"/></svg>${d.busy?'<span class="ai-bot-spinner"></span>':d.status==='completed'?'<span class="ai-bot-result ai-bot-done">✓</span>':d.status==='failed'?'<span class="ai-bot-result ai-bot-failed">!</span>':''}</span><div class="ai-coworker-copy"><div class="ai-coworker-caption"><span>케어브릿지 AI</span><span class="ai-coworker-label">${esc(d.label)}</span></div><p class="ai-coworker-title">${esc(d.title)}</p><p class="ai-coworker-hint">${esc(d.hint)}</p>${d.retry?'<button type="button" data-action="ai-review-retry" class="ai-coworker-retry">AI 검토 다시 시도</button>':''}</div></section>`;
 }
 const api={describe,render};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 root.CareBridgeAICoworker=api;
})(typeof globalThis!=='undefined'?globalThis:this);
