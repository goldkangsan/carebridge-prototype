(function (root) {
  'use strict';
  const facilities = [
    {id:'saebom', name:'새봄연계병원', type:'가상 요양병원', area:'서울 관악', km:8.2, minutes:22, cost:45000, iv:true, dialysis:false, isolation:true, updated:'10분 전', fresh:true, response:'accepted', note:'정맥 투여 처치 가능 · 희망일 입원 가능'},
    {id:'solbit', name:'솔빛재활병원', type:'가상 재활병원', area:'서울 동작', km:12.6, minutes:31, cost:35000, iv:true, dialysis:false, isolation:false, updated:'25분 전', fresh:true, response:'accepted', note:'정맥 투여 처치 가능 · 입원 일정 협의 가능'},
    {id:'daon', name:'다온연계병원', type:'가상 2차 병원', area:'경기 안양', km:19.4, minutes:42, cost:55000, iv:true, dialysis:true, isolation:true, updated:'5일 전', fresh:false, response:'more', note:'최근 처방 내용 추가 확인 필요'},
    {id:'bom', name:'봄길회복병원', type:'가상 요양병원', area:'서울 금천', km:9.6, minutes:26, cost:30000, iv:false, dialysis:false, isolation:false, updated:'1시간 전', fresh:true, response:'rejected', note:'정맥 투여 처치 불가'},
    {id:'haeon', name:'해온연계병원', type:'가상 2차 병원', area:'경기 의왕', km:27.1, minutes:55, cost:40000, iv:true, dialysis:true, isolation:true, updated:'15분 전', fresh:true, response:'accepted', expanded:true, note:'조건 확인 후 입원 가능'},
  ];
  const profiles={balanced:{label:'거리·비용 균형',text:'보호자 거주지 25km 안에서 이동 거리와 비용을 함께 비교하고 싶어요.',maxKm:25,maxCost:0,maxMinutes:0,weights:{travel:.45,cost:.25,quality:.15,response:.15}},nearby:{label:'가까운 곳 우선',text:'보호자가 자주 방문하므로 15km 이내의 가까운 기관을 우선하고 싶어요.',maxKm:15,maxCost:0,maxMinutes:0,weights:{travel:.65,cost:.1,quality:.15,response:.1}},budget:{label:'하루 4만원 이내',text:'하루 예상 부담 4만원 이하, 25km 이내에서 비교하고 싶어요.',maxKm:25,maxCost:40000,maxMinutes:0,weights:{travel:.15,cost:.65,quality:.1,response:.1}},family:{label:'30분 이내 이동',text:'보호자 방문 시간이 제한되어 편도 30분 이내로 이동할 수 있는 기관을 원해요.',maxKm:25,maxCost:0,maxMinutes:30,weights:{travel:.6,cost:.15,quality:.1,response:.15}}};
  const locations={gwanak:{label:'서울 관악',lat:37.478,lon:126.923},dongjak:{label:'서울 동작',lat:37.512,lon:126.940},anyang:{label:'경기 안양',lat:37.395,lon:126.927}};
  const points={saebom:[126.952,37.480],solbit:[126.941,37.507],daon:[126.962,37.394],bom:[126.900,37.463],haeon:[126.968,37.344]};
  function customPreferences(input){
    if(!locations[input?.location])throw Error('기준 지역을 선택해 주세요.');
    const values={maxKm:Number(input.maxKm),maxCost:Number(input.maxCost),maxMinutes:Number(input.maxMinutes)};
    if(!Number.isFinite(values.maxKm)||values.maxKm<1||values.maxKm>100||!Number.isInteger(values.maxCost)||values.maxCost<0||values.maxCost>1000000||!Number.isInteger(values.maxMinutes)||values.maxMinutes<0||values.maxMinutes>240)throw Error('거리 1~100km, 하루 비용 0~100만원, 이동시간 0~240분 범위로 입력해 주세요. 0은 제한 없음입니다.');
    return {profile:'balanced',priority:['cost','distance'].includes(input.priority)?input.priority:'distance',custom:{location:input.location,...values}};
  }
  function localTimeValid(value){return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'+09:00'))&&new Date(Date.parse(value+'+09:00')+9*3600000).toISOString().slice(0,16)===value;}
  const today=()=>new Date(Date.now()+9*3600000).toISOString().slice(0,10);
  const unresolvedValue=value=>!String(value||'').trim()||/모름|미정|미확정|확인\s*필요|참조|기록\s*기준/.test(String(value));
  const roomTypes={unspecified:'별도 지정 없음',single:'1인실',shared:'다인실',isolation:'격리실'};
  const declineReasons={beds:'병상 없음',isolation:'격리실 없음',room:'희망 병실 없음',treatment:'필요 처치 불가',schedule:'희망 일정 불가',information:'정보 부족',other:'기타'};
  const roomType=s=>s.admissionPreferences?.roomType||'unspecified';
  const informationKey=s=>JSON.stringify({data:s.data,intake:s.intake||null});
  function collectDeclines(s){
    const records=new Map((s.matchingFeedback||[]).map(r=>[r.id,r]));
    for(const id of s.inquiries||[]){const r=s.responses[id];if(r?.status==='accepted')records.delete(id);
      else if(r?.status==='rejected')records.set(id,{id,code:Object.hasOwn(declineReasons,r.reasonCode)?r.reasonCode:'other',reason:r.reason,round:s.round,at:r.at,date:s.referralRequest?.date||null,treatment:s.data.treatment,isolation:s.data.isolation,roomType:roomType(s),informationKey:informationKey(s)});
    }
    return [...records.values()];
  }
  function feedbackState(s,r){
    if(r.resolved)return {blocked:false,explanation:'기관 여건 변경을 담당자가 확인하여 재문의 가능'};
    const sameDate=(s.referralRequest?.date||null)===r.date,sameRoom=roomType(s)===r.roomType,sameTreatment=s.data.treatment===r.treatment,sameIsolation=s.data.isolation===r.isolation;
    if(r.code==='schedule')return {blocked:sameDate,explanation:sameDate?'희망 일정 불가 회신 · 같은 희망일에서 제외':'희망일 변경 · 새 일정으로 수용 여부 재확인 필요'};
    if(r.code==='beds')return {blocked:sameDate&&sameRoom,explanation:sameDate&&sameRoom?'병상 없음 회신 · 같은 희망일·병실 조건에서 제외':'희망일 또는 병실 조건 변경 · 수용 여부 재확인 필요'};
    if(r.code==='room')return {blocked:sameRoom,explanation:sameRoom?'희망 병실 수용 불가 회신 · 같은 병실 조건에서 제외':'희망 병실 조건 변경 · 새 병실 조건으로 재확인 필요'};
    if(r.code==='treatment')return {blocked:sameTreatment,explanation:sameTreatment?'필요 처치 수용 불가 회신 · 처치 요구는 유지하고 해당 기관 제외':'임상 조건 변경 · 담당의 확인 내용으로 재확인 필요'};
    const clinicalIsolation=!!s.data.isolation&&!/해당 없음|불필요|없음/.test(s.data.isolation);
    if(r.code==='isolation')return {blocked:sameIsolation&&(clinicalIsolation||sameRoom),explanation:sameIsolation&&(clinicalIsolation||sameRoom)?'격리 여건 수용 불가 회신 · 같은 격리·병실 조건에서 제외':'격리 또는 병실 조건 변경 · 수용 여건 재확인 필요'};
    if(r.code==='information')return {blocked:informationKey(s)===r.informationKey,explanation:informationKey(s)===r.informationKey?'정보 부족 회신 · 정보 보완 또는 확인 기록 전 재문의 보류':'수용 판단 정보 변경 · 보완 내용으로 재확인 필요'};
    return {blocked:false,explanation:'기타 사유 · 담당자 검토 후 재문의 여부 확인'};
  }
  function adaptationSummary(s){return (s.matchingFeedback||[]).map(r=>({...r,...feedbackState(s,r),label:declineReasons[r.code],name:facilities.find(f=>f.id===r.id)?.name||r.id}));}
  function rematchPlan(s){
    const records=collectDeclines(s),instructions={beds:'같은 희망일·병실에서 병상이 없다고 회신한 기관을 제외합니다. 희망일·병실을 바꾸면 재확인 대상으로 돌립니다.',schedule:'희망일을 유지하면 일정 불가 기관을 제외하고, 날짜를 바꾸면 새 일정으로 재문의할 수 있습니다.',isolation:'환자의 격리 요구를 유지하고, 해당 격리·병실 조건을 수용할 수 없다고 회신한 기관을 제외합니다.',room:'희망 병실을 유지하면 병실 불가 기관을 제외합니다. 병실 변경은 환자·보호자와 상담한 뒤 선택합니다.',treatment:'환자의 필요 처치는 그대로 유지하고, 이번 처치 요구를 수용할 수 없다고 회신한 기관을 제외합니다.',information:'정보가 보완되거나 확인 기록이 남기 전까지 같은 기관에 같은 정보로 재문의하지 않습니다.',other:'기타 사유는 자동 추정하지 않습니다. 회신 내용을 담당자가 검토합니다.'};
    return Object.keys(declineReasons).map(code=>({code,label:declineReasons[code],text:instructions[code],ids:records.filter(r=>r.code===code&&!r.resolved).map(r=>r.id)})).filter(x=>x.ids.length);
  }
  function requestValid(value){return !!(value&&Object.keys(value).every(k=>['date','kind'].includes(k))&&['inpatient','outpatient'].includes(value.kind)&&localTimeValid(value.date+'T00:00'));}
  function offerValid(a){return !!(a&&localTimeValid(a.when)&&typeof a.venue==='string'&&a.venue.trim()&&typeof a.address==='string'&&a.address.trim()&&['venue','address','contact','notes'].every(k=>a[k]===undefined||typeof a[k]==='string'&&a[k].length<=(k==='notes'?1000:240))&&(!a.contact||/^[0-9+ ()-]{7,30}$/.test(a.contact)));}
  function scheduleValid(s){return offerValid(s.transferPlan)&&s.transferPlan.confirmed===true;}
  function exampleOffer(s,f){return requestValid(s.referralRequest)?{when:s.referralRequest.date+'T10:00',venue:f.name+' 접수처',address:f.area+' 예시로 100 (예시 주소)',contact:'',notes:'회송 서류와 원 처방 정보를 지참해 주세요.'}:null;}
  function visitValidation(s,a,now=Date.now()){
    if(!['done','missed'].includes(a.result))return '진료 이행 여부를 선택해 주세요.';
    if(a.result==='missed')return String(a.note||'').trim()?'':'미이행 사유를 기록해 주세요.';
    if(!a.visitedAt&&!s.requiresSchedule&&!s.transferPlan)return '';
    if(!localTimeValid(a.visitedAt))return '실제 첫 진료 일시를 입력해 주세요.';
    if(Date.parse(a.visitedAt+'+09:00')>now)return '실제 진료 일시는 현재보다 미래일 수 없습니다.';
    if(s.transferPlan?.when&&a.visitedAt.slice(0,10)<s.transferPlan.when.slice(0,10)&&(!a.scheduleChanged||!String(a.note||'').trim()))return '예정일보다 앞선 진료의 일정 변경 여부와 사유를 확인해 주세요.';
    return '';
  }
  const institutionMetrics={saebom:{quality:88,responseRate:96,mismatchRate:2,beds:2},solbit:{quality:82,responseRate:91,mismatchRate:4,beds:1},daon:{quality:92,responseRate:72,mismatchRate:12,beds:3},bom:{quality:75,responseRate:86,mismatchRate:7,beds:2},haeon:{quality:85,responseRate:94,mismatchRate:3,beds:2}};
  const stages=['회송 정보','기관 문의','수용 응답','환자 선택','전원 준비','첫 진료 회신','의뢰기관 확인','연계 완료'];
  const ageGroups=['10대 미만','10대','20대','30대','40대','50대','60대','70대','80대','90대 이상'];
  const fields={treatment:'필요 처치',drug:'약제',dose:'용량',interval:'투여 간격',period:'치료 기간',isolation:'격리 여부'};
  const sourceText = '이 문서는 가상 사례입니다. 실제 처방에 사용할 수 없습니다.\n회송 결정: 담당의 확인\n필요 처치: 정맥 항생제 치료 지속\n약제: 가상약 A\n용량: 담당의 원 처방 참조 (시연)\n투여 간격: 담당의 기록 기준 (시연)\n치료 기간: 회송 후 7일 (가상)\n격리 여부: 해당 없음\n환자 선호: 보호자 거주지 인근, 이동 부담이 적은 기관';
  function initial(scenario='normal') {
    return {version:1,scenario,stage:0,parsed:false,caseId:'CB-026-001',patient:'가상 환자 01',age:'70대',source:scenario==='missing'?sourceText.replace('투여 간격: 담당의 기록 기준 (시연)','투여 간격:'):sourceText,
      data:{},doctorApproved:false,consent:false,preferences:{priority:'distance',maxKm:25,profile:'balanced'},inquiries:[],responses:{},selected:null,shareConsent:false,expanded:false,round:0,
      transferPlan:null,handoffs:{},inquiryNotes:{},facilityUpdates:{},agentRuns:[],inquiryDraft:'',prep:{documents:false,transport:false,guidance:false},visit:null,ack:false,exception:null,reason:'',events:[],metrics:{started:null,actions:0,errors:0}};
  }
  function extract(text) {
    const labels={treatment:'필요 처치',drug:'약제',dose:'용량',interval:'투여 간격',period:'치료 기간',isolation:'격리 여부'};
    return Object.fromEntries(Object.entries(labels).map(([k,v])=>[k,(text.split('\n').find(l=>l.trim().startsWith(v+':'))||'').split(':').slice(1).join(':').trim()]));
  }
  const unresolved=s=>Object.keys(fields).filter(k=>s.data[k]?.trim()&&unresolvedValue(s.data[k]));
  const clinicalReviewed=s=>s.clinicalReview?.fingerprint===JSON.stringify(s.data);
  function archiveRound(s,reason){
    if(!s.inquiries?.length)return;
    s.roundHistory=s.roundHistory||[];
    s.roundHistory.push({
      round:s.round,at:new Date().toISOString(),reason,
      inquiries:[...s.inquiries],responses:JSON.parse(JSON.stringify(s.responses)),
      notes:{...s.inquiryNotes},requests:{...s.inquiryRequests},
      request:s.referralRequest?{...s.referralRequest}:null,
      preferences:JSON.parse(JSON.stringify(s.preferences)),
      selected:s.selected,visit:s.visit?{...s.visit}:null,admissionPreferences:{roomType:roomType(s)},clinicalRequirements:{treatment:s.data.treatment,isolation:s.data.isolation}
    });
  }
  function previousInquiry(s,id){
    for(const round of [...(s.roundHistory||[])].reverse()){
      if(!round.inquiries.includes(id))continue;
      return {
        ...round,responses:undefined,response:round.responses[id],
        sameConditions:JSON.stringify(round.request||null)===JSON.stringify(s.referralRequest||null)
          &&JSON.stringify(round.preferences)===JSON.stringify(s.preferences)
          &&(!round.admissionPreferences||round.admissionPreferences.roomType===roomType(s))
          &&(!round.clinicalRequirements||round.clinicalRequirements.treatment===s.data.treatment&&round.clinicalRequirements.isolation===s.data.isolation)
      };
    }
    return null;
  }
  const missing=s=>Object.keys(fields).filter(k=>!s.data[k]?.trim());
  function profile(s){const p=profiles[s.preferences.profile]||profiles.balanced,c=s.preferences.custom;const base=c?{...p,...c,label:'직접 입력한 조건',text:locations[c.location].label+' 기준 '+c.maxKm+'km 이내'+(c.maxCost?' · 하루 '+c.maxCost.toLocaleString('ko-KR')+'원 이하':'')+(c.maxMinutes?' · 이동 '+c.maxMinutes+'분 이내':'' )}:p;const maxKm=s.expanded?Math.max(40,base.maxKm):base.maxKm;return {...base,maxKm,text:base.text.replace(base.maxKm+'km',maxKm+'km')};}

  function score(s,f){const p=profile(s),w=s.preferences.priority==='cost'&&s.preferences.profile!=='budget'?{travel:.15,cost:.65,quality:.1,response:.1}:p.weights;const travel=p.maxMinutes?Math.max(0,1-f.minutes/60):Math.max(0,1-f.km/45),cost=Math.max(0,1-f.cost/70000);return Math.round(100*(travel*w.travel+cost*w.cost+f.quality/100*w.quality+(f.responseRate-f.mismatchRate)/100*w.response));}
  function candidates(s) {
    const requiresIsolation=!!s.data.isolation&&!/해당 없음|불필요|없음/.test(s.data.isolation),p=profile(s);
    return facilities.map(base=>{
      const f={...base,...institutionMetrics[base.id],...(s.facilityUpdates?.[base.id]||{})},reasons=[];
      if(s.preferences.custom){const origin=locations[s.preferences.custom.location],[lon,lat]=points[f.id],rad=x=>x*Math.PI/180,a=Math.sin(rad(lat-origin.lat)/2)**2+Math.cos(rad(origin.lat))*Math.cos(rad(lat))*Math.sin(rad(lon-origin.lon)/2)**2;f.km=Math.round(6371*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a))*1.3*10)/10;f.minutes=Math.max(5,Math.round(f.km*2.2+8));f.estimatedTravel=true;f.travelOrigin=origin.label;}
      if(!f.iv)reasons.push('필요 처치 불가');
      if(requiresIsolation&&!f.isolation)reasons.push('격리 조건 불일치');
      if(roomType(s)==='isolation'&&!f.isolation)reasons.push('희망 격리실 조건 불일치');
      if(f.km>p.maxKm)reasons.push('희망 이동 범위 초과');
      if(p.maxCost&&f.cost>p.maxCost)reasons.push('희망 비용 상한 초과');
      if(p.maxMinutes&&f.minutes>p.maxMinutes)reasons.push('희망 이동 시간 초과');
      if(f.beds===0)reasons.push('기관 등록 병상 없음');
      if(f.expanded&&!s.expanded)reasons.push('확장 탐색 대상');
      const feedback=adaptationSummary(s).find(r=>r.id===f.id);if(feedback?.blocked)reasons.push(feedback.explanation);
      return {...f,reasons,score:score(s,f),eligible:reasons.length===0,response:s.responses[f.id]||null};
    }).sort((a,b)=>b.score-a.score||a.km-b.km);
  }
  const accepted=s=>candidates(s).filter(f=>f.eligible&&s.inquiries.includes(f.id)&&s.responses[f.id]?.status==='accepted');
  function agentAction(s){
    if(s.stage===0)return missing(s).length?'request_information':'request_consent';
    if(s.stage===1)return !s.consent?'request_consent':candidates(s).some(f=>f.eligible)?'send_inquiries':'manual_review';
    if(s.stage===2){if(s.inquiries.some(id=>!s.responses[id]))return 'wait_responses';if(accepted(s).length)return 'present_candidates';return s.inquiries.some(id=>s.responses[id]?.status==='more')?'request_information':'expand_search';}
    return ['wait_patient_choice','prepare_transfer','request_first_visit',s.visit?.result==='missed'?'relink':'request_referrer_confirmation','complete'][s.stage-3];
  }
  function assistanceAction(s){
    if(s.stage===1)return candidates(s).some(f=>f.eligible)?'choose_institutions':'manual_review';
    if(s.stage===2){const pending=s.inquiries.some(id=>!s.responses[id]),more=s.inquiries.some(id=>s.responses[id]?.status==='more');return accepted(s).length?(pending||more?'review_partial':'patient_choice'):more?'provide_information':pending?'await_replies':'adjust_conditions';}
    return ['patient_choice','prepare_transfer','await_visit',s.visit?.result==='missed'?'review_missed':'confirm_visit','completed'][s.stage-3]||'manual_review';
  }
  function assistanceKey(s){return JSON.stringify({stage:s.stage,round:s.round,consent:s.consent,data:s.data,preferences:s.preferences,expanded:s.expanded,intake:s.intake||null,request:s.referralRequest||null,inquiries:s.inquiries,responses:s.responses,updates:s.facilityUpdates,selected:s.selected,visit:s.visit,notes:s.inquiryNotes,matchingFeedback:s.matchingFeedback||[],admissionPreferences:s.admissionPreferences||null});}
  function inquiryTemplate(s){return ['기관 수용 가능 여부를 확인 부탁드립니다.',...['treatment','period','isolation'].map(k=>fields[k]+': '+s.data[k]),...(requestValid(s.referralRequest)?['희망 전원일: '+s.referralRequest.date]:[]),...(roomType(s)!=='unspecified'?['희망 병실: '+roomTypes[roomType(s)]]:[]),'가능한 일정 또는 판단에 필요한 추가 정보를 회신해 주세요.'].join('\n');}
  function facilityRequest(s,id){const f=candidates(s).find(f=>f.id===id);return {id,scenario:s.scenario,round:s.round,profile:s.preferences.profile||'balanced',preferences:s.preferences.custom?customPreferences({...s.preferences.custom,priority:s.preferences.priority}):null,expanded:!!s.expanded,consent:s.consent===true,inquiryOpen:s.stage===2&&s.inquiries.includes(id),capabilities:f?{iv:f.iv,isolation:f.isolation,beds:f.beds}:null,summary:{age:s.age,treatment:s.data.treatment,period:s.data.period,isolation:s.data.isolation},informationProvided:!!s.inquiryNotes?.[id],referralRequest:requestValid(s.referralRequest)?s.referralRequest:null,message:s.inquiryDraft||''};}
  function summary(s,facilityId) {
    const shared=s.selected===facilityId&&s.shareConsent;
    return {caseId:s.caseId,age:s.age,treatment:s.data.treatment||'구조화 전',isolation:s.data.isolation||'확인 필요',period:s.data.period||'확인 필요',unresolvedFields:s.unresolvedFields||unresolved(s).map(k=>fields[k]),intake:s.intake||{infection:'unknown',oxygen:'unknown',suction:'unknown'},roomType:roomType(s),patientNumber:shared?s.patientRecord?.number:null,contact:shared?s.patientRecord?.contact:null,
      patient:shared?s.patient:null,drug:shared?s.data.drug:null,dose:shared?s.data.dose:null,interval:shared?s.data.interval:null,shared};
  }
  function transition(state,action,actor='hospital') {
    const s=JSON.parse(JSON.stringify(state));
    const need=(ok,message)=>{if(!ok)throw new Error(message);};
    const role=r=>need(actor===r,'현재 역할에서는 이 작업을 수행할 수 없습니다.');
    const at=n=>need(s.stage===n,'진행 단계를 확인해 주세요.');
    let detail='';
    if(['research','expand','profile','customPreferences','rejectCandidates'].includes(action.type))s.matchingFeedback=collectDeclines(s);
    if(['rejectCandidates','profile','customPreferences','expand','relink','research'].includes(action.type)||action.type==='consent'&&!action.value)archiveRound(s,action.reason||({rejectCandidates:'환자 조건 변경',profile:'희망 조건 변경',customPreferences:'희망 조건 변경',expand:'탐색 범위 변경',relink:'첫 진료 미이행 재연계',research:'재문의',consent:'문의 동의 철회'})[action.type]);
    s.roundHistory=s.roundHistory||[];s.fieldHistory=s.fieldHistory||[];
    switch(action.type){
      case 'attest': role('hospital');at(0);s.doctorApproved=!!action.value;detail='담당의의 비응급 회송 결정 확인 기록';break;
      case 'source': role('hospital');at(0);s.source=String(action.value);s.parsed=false;s.data={};s.extraction=null;detail='가상 회송서 내용 수정';break;
      case 'parse': role('hospital');at(0);need(s.doctorApproved,'담당의의 비응급 회송 결정을 먼저 확인해 주세요.');s.data=extract(s.source);s.parsed=true;s.extraction=null;detail='시연용 규칙 추출 및 필수 항목 점검';break;
      case 'applyExtraction': role('hospital');at(0);need(s.doctorApproved,'담당의의 비응급 회송 결정을 먼저 확인해 주세요.');need(s.source===initial(s.scenario).source,'AI 분석은 준비된 가상 문서에만 사용할 수 있습니다.');need(action.result?.mode==='live'&&Object.keys(fields).every(k=>action.result.data?.[k]===extract(s.source)[k]),'AI 결과가 원문과 일치하지 않습니다.');s.data=action.result.data;s.parsed=true;s.extraction={model:action.result.model,at:action.result.at,cached:!!action.result.cached};detail='실제 AI API 문서 추출 · 원문 대조 완료';break;
      case 'supplement': {
        role('hospital');at(0);need(s.parsed,'먼저 회송 정보를 구조화해 주세요.');need(action.confirmed,'담당의 보완 회신임을 확인해 주세요.');
        const keys=[...missing(s),...unresolved(s)],changes=[];
        for(const k of keys){
          const value=String(action.values?.[k]||'').trim();
          need(!unresolvedValue(value),fields[k]+'의 확인된 값을 입력해 주세요.');
          changes.push({field:fields[k],before:s.data[k]||'',after:value});s.data[k]=value;
        }
        s.fieldHistory.push({at:new Date().toISOString(),reviewer:String(action.reviewer||'의뢰기관 담당자').slice(0,80),changes});
        detail='담당의 보완 회신 반영';break;
      }
      case 'clinicalReview':
        role('hospital');at(0);need(s.parsed&&s.doctorApproved,'담당의 결정과 회송 정보를 먼저 확인해 주세요.');need(action.confirmed&&String(action.reviewer||'').trim(),'원 처방 확인과 확인한 담당자를 기록해 주세요.');
        s.clinicalReview={fingerprint:JSON.stringify(s.data),reviewer:String(action.reviewer).trim().slice(0,80),at:new Date().toISOString()};
        detail='원 처방 확인 기록 · '+s.clinicalReview.reviewer;break;
      case 'intakeDetails': {
        role('hospital');need(s.stage<=1,'기관 문의 전에 수용 판단 정보를 확인해 주세요.');
        const values=action.values||{};
        need(['infection','oxygen','suction'].every(k=>['yes','no','unknown'].includes(values[k])),'수용 판단 정보의 확인 상태를 선택해 주세요.');
        s.intake=Object.fromEntries(['infection','oxygen','suction'].map(k=>[k,values[k]]));
        detail='감염·산소·흡인 필요 여부 기록';break;
      }
      case 'consultation': {
        role('hospital');at(1);need(action.confirmed,'상담에서 기관 문의 동의를 확인해 주세요.');
        need(['patient','representative'].includes(action.person)&&String(action.recorder||'').trim(),'동의한 사람과 기록자를 입력해 주세요.');
        if(action.person==='representative')need(action.authorityConfirmed&&String(action.relationship||'').trim(),'보호자 관계와 동의 권한 확인을 기록해 주세요.');
        if(action.preferences)s.preferences=customPreferences(action.preferences);
        if(action.roomType!==undefined){need(Object.hasOwn(roomTypes,action.roomType),'희망 병실을 확인해 주세요.');s.admissionPreferences={roomType:action.roomType};}
        s.consultation={person:action.person,relationship:action.person==='representative'?String(action.relationship).slice(0,80):'',authorityConfirmed:action.person==='representative'&&!!action.authorityConfirmed,recorder:String(action.recorder).trim().slice(0,80),at:new Date().toISOString()};
        s.consent=true;detail='대면 상담·기관 문의 동의 기록 · '+s.consultation.recorder;break;
      }
      case 'research': {
        role('hospital');need([1,2].includes(s.stage),'현재 단계에서 재문의 조건을 조정할 수 없습니다.');
        need(String(action.reason||'').trim(),'재문의 사유를 기록해 주세요.');
        if(action.date){need(localTimeValid(action.date+'T00:00')&&action.date>=today(),'희망 전원일은 오늘 이후로 선택해 주세요.');s.referralRequest={date:action.date,kind:s.referralRequest?.kind||'inpatient'};}
        if(action.preferences)s.preferences=customPreferences(action.preferences);
        if(action.roomType!==undefined){need(Object.hasOwn(roomTypes,action.roomType),'희망 병실을 확인해 주세요.');s.admissionPreferences={roomType:action.roomType};}
        s.adaptationHistory=s.adaptationHistory||[];s.adaptationHistory.push({at:new Date().toISOString(),round:s.round,reason:String(action.reason).slice(0,1000),rules:adaptationSummary(s).map(r=>({id:r.id,code:r.code,blocked:r.blocked,explanation:r.explanation})),date:s.referralRequest?.date||null,roomType:roomType(s)});
        s.researchReason=String(action.reason).trim().slice(0,1000);s.stage=action.reviewInformation===true?0:1;s.expanded=false;s.responses={};s.inquiryNotes={};s.inquiryRequests={};s.inquiries=[];s.consent=false;s.consultation=null;s.lastAgent=null;
        detail='거절 사유를 다음 매칭에 반영 · '+s.researchReason;break;
      }
      case 'clearDecline': {
        role('hospital');at(1);const r=(s.matchingFeedback||[]).find(r=>r.id===action.id);
        need(r&&!r.resolved,'재확인할 이전 회신을 확인해 주세요.');
        need(action.confirmed&&String(action.reviewer||'').trim()&&String(action.note||'').trim(),'기관과 확인한 변경 내용과 확인자를 기록해 주세요.');
        r.resolved={at:new Date().toISOString(),reviewer:String(action.reviewer).trim().slice(0,80),note:String(action.note).trim().slice(0,1000)};
        s.fieldHistory.push({at:r.resolved.at,reviewer:r.resolved.reviewer,changes:[{field:facilities.find(f=>f.id===r.id).name+' 수용 조건 재확인',before:r.reason,after:r.resolved.note}]});
        s.consent=false;s.consultation=null;s.lastAgent=null;detail='기관 여건 변경 확인 · '+facilities.find(f=>f.id===r.id).name+' · 상담·동의 재확인';break;
      }
      case 'requestDetails': role('hospital');at(0);need(requestValid(action.values)&&action.values.date>=today(),'희망 전원일은 오늘 이후로 선택해 주세요.');s.referralRequest={date:action.values.date,kind:action.values.kind};detail='희망 전원일·수용 형태 기록';break;
      case 'ready': role('hospital');at(0);need(s.doctorApproved,'담당의의 회송 결정을 확인해 주세요.');need(!s.requiresCoordination||requestValid(s.referralRequest)&&s.referralRequest.date>=today(),'희망 전원일과 수용 형태를 먼저 저장해 주세요.');need(s.parsed&&!missing(s).length,'누락된 회송 정보를 먼저 보완해 주세요.');need(!unresolved(s).length||clinicalReviewed(s),'미확정 항목을 보완하거나 원 처방 확인을 기록해 주세요.');need(/정맥.*항생제|항생제.*정맥/.test(s.data.treatment),'현재 프로토타입은 정맥 항생제 치료 시나리오만 지원합니다. 다른 처치는 별도 설계가 필요합니다.');s.stage=1;detail='필수 정보 점검 완료 · 기관 문의 준비';break;
      case 'rejectCandidates': {
        role('patient');at(3);
        const reason=typeof action.reason==='string'?action.reason.trim():'';
        need(reason&&reason.length<=1000,'다시 찾는 이유를 1~1000자로 입력해 주세요.');
        const legacy=!action.preferences&&['distance','cost','time'].includes(reason);
        if(action.preferences)s.preferences=customPreferences(action.preferences);
        else if(legacy)s.preferences={profile:{distance:'nearby',cost:'budget',time:'family'}[reason],priority:reason==='cost'?'cost':'distance',maxKm:reason==='distance'?15:25};
        if(action.roomType!==undefined){need(Object.hasOwn(roomTypes,action.roomType),'희망 병실을 확인해 주세요.');s.admissionPreferences={roomType:action.roomType};}
        s.researchReason=legacy?({distance:'보호자 방문 거리',cost:'비용 부담',time:'이동 시간'}[reason]):reason;
        s.stage=1;s.expanded=false;s.consent=false;s.consultation=null;s.inquiries=[];s.responses={};s.inquiryNotes={};s.lastAgent=null;
        detail='환자 재탐색 사유 기록 · '+s.researchReason+' · 희망 조건·문의 동의 재확인';break;
      }
      case 'profile': role('patient');need(s.stage>0&&s.stage<4,'기관 문의·선택 단계에서 조건을 바꿀 수 있습니다.');need(profiles[action.profile],'희망 조건을 확인해 주세요.');s.preferences={profile:action.profile,priority:action.profile==='budget'?'cost':'distance',maxKm:profiles[action.profile].maxKm};s.expanded=false;s.lastAgent=null;s.consent=false;if(s.stage>=2){s.stage=1;s.inquiries=[];s.responses={};s.inquiryNotes={};s.consent=false;}detail='환자 생활 조건 반영: '+profiles[action.profile].label+' · 변경 시 문의 동의 재확인';break;
      case 'recordAgent': role('hospital');need(action.result?.mode==='live'&&action.result.nextAction===agentAction(s),'AI 판단이 현재 단계와 일치하지 않습니다.');need(Array.isArray(action.result.recommendations)&&action.result.recommendations.every(r=>candidates(s).some(f=>f.id===r.id&&f.eligible)),'AI 추천 후보 검증에 실패했습니다.');s.lastAgent=action.result;s.agentRuns=s.agentRuns||[];s.agentRuns.unshift({model:action.result.model,action:action.result.nextAction,at:action.result.at});s.agentRuns=s.agentRuns.slice(0,8);if(action.result.inquiryDraft)s.inquiryDraft=action.result.inquiryDraft;detail='Gemini 업무 판단 · '+action.result.actionLabel+' · 근거 및 실행 조건 검증';break;
      case 'customPreferences': role('patient');need(s.stage>0&&s.stage<4,'기관 선택 전에만 희망 조건을 바꿀 수 있습니다.');s.preferences=customPreferences(action.values);s.stage=1;s.consent=false;s.inquiries=[];s.responses={};s.inquiryNotes={};s.expanded=false;s.lastAgent=null;detail='기준 지역·거리·비용·이동시간을 직접 입력 · 문의 동의 재확인';break;
      case 'transferPlan': role('hospital');at(4);{const v=action.values||{},plan={};for(const k of ['when','venue','address','contact','transport','notes']){need(typeof v[k]==='string'&&v[k].length<=(k==='notes'?1000:240),'방문 안내 입력을 확인해 주세요.');plan[k]=v[k].trim();}plan.confirmed=v.confirmed===true;need(scheduleValid({transferPlan:plan}),'방문 일시·장소·주소를 입력하고 수용기관과 확인해 주세요.');need(!plan.contact||/^[0-9+ ()-]{7,30}$/.test(plan.contact),'기관 연락처를 확인해 주세요.');s.transferPlan={...plan,updatedAt:new Date().toISOString()};s.prep.transport=false;s.prep.guidance=false;detail='수용기관과 확인한 방문 일정·장소·이동 안내 기록';}break;
      case 'handoffRequest': role('hospital');need((action.target==='patient'&&[1,3].includes(s.stage))||(action.target==='facility'&&[2,5].includes(s.stage)),'현재 단계의 요청 대상을 확인해 주세요.');s.handoffs=s.handoffs||{};s.handoffs[action.target]={at:new Date().toISOString(),stage:s.stage,round:s.round||0,method:'link',externalSent:false};detail=(action.target==='patient'?'환자·보호자':'수용기관')+'용 요청 링크 복사 기록 · 외부 발송 없음';break;
      case 'facilityUpdate': role('facility');need(s.stage<4,'기관 선택 이후에는 이 시연 건의 등록 조건을 바꿀 수 없습니다.');need(facilities.some(f=>f.id===action.id),'기관을 확인해 주세요.');need(Number.isInteger(action.beds)&&action.beds>=0&&action.beds<=20,'등록 병상은 0~20 사이 정수로 입력해 주세요.');s.facilityUpdates=s.facilityUpdates||{};s.facilityUpdates[action.id]={...(s.facilityUpdates[action.id]||{}),beds:action.beds,iv:!!action.iv,isolation:!!action.isolation,fresh:true,updated:'방금',registeredAt:new Date().toISOString()};s.lastAgent=null;if(s.stage===3&&!accepted(s).length){s.stage=1;s.consent=false;s.inquiries=[];s.responses={};s.inquiryNotes={};}detail=facilities.find(f=>f.id===action.id).name+' 처치 역량·병상 등록 갱신 (가상)';break;
      case 'facilityContact': {
        role('facility');need(facilities.some(f=>f.id===action.id),'기관을 확인해 주세요.');
        const values=action.values||{},contact={};
        for(const k of ['venue','address','contact','notes']){need(typeof values[k]==='string'&&values[k].length<=(k==='notes'?1000:240),'기관 안내 입력을 확인해 주세요.');contact[k]=values[k].trim();}
        need(!contact.contact||/^[0-9+ ()-]{7,30}$/.test(contact.contact),'기관 연락처를 확인해 주세요.');
        const current=candidates(s).find(f=>f.id===action.id);s.facilityUpdates[action.id]={beds:current.beds,iv:current.iv,isolation:current.isolation,...(s.facilityUpdates[action.id]||{}),...contact};detail='기관 기본 접수 안내 저장';break;
      }
      case 'timeout': role('simulation');at(2);need(s.inquiries.includes(action.id)&&!s.responses[action.id],'아직 응답이 없는 문의만 무응답 처리할 수 있습니다.');s.responses[action.id]={status:'timeout',reason:'기관 API 응답 기한 초과 · 재문의 필요',at:new Date().toISOString(),simulated:true};detail=facilities.find(f=>f.id===action.id).name+' 문의 응답 기한 초과 · 다음 후보 또는 예외 확인';break;
      case 'receipt': role('simulation');at(2);need(s.inquiries.includes(action.receipt?.id)&&!s.responses[action.receipt.id],'문의 또는 응답 상태를 확인해 주세요.');need(action.receipt.status!=='accepted'||!s.requiresCoordination||offerValid(action.receipt.offer),'기관 회신의 가능한 방문 일정을 확인해 주세요.');need(action.receipt.provider==='CareBridge Facility Sandbox'&&action.receipt.simulated&&['accepted','rejected','more'].includes(action.receipt.status),'기관 시연 API 응답 형식이 아닙니다.');s.responses[action.receipt.id]={status:action.receipt.status,reason:action.receipt.reason,at:action.receipt.at,simulated:true,receiptId:action.receipt.requestId,letter:action.receipt.letter,sentMessage:action.receipt.sentMessage,offer:action.receipt.offer||null};detail=facilities.find(f=>f.id===action.receipt.id).name+' 기관 시연 API 회신 수신';break;
      case 'preferences': role('patient');need(s.stage<4,'기관 선택 후에는 조건을 변경할 수 없습니다.');need(['distance','cost'].includes(action.priority),'정렬 기준을 확인해 주세요.');s.preferences.priority=action.priority;detail='환자·보호자 우선 조건 반영';break;
      case 'consent': role('patient');need(s.stage<4,'진행 단계를 확인해 주세요.');s.consent=!!action.value;if(!s.consent&&s.stage>=2){s.stage=1;s.inquiries=[];s.responses={};}detail=s.consent?'비식별 요약을 이용한 기관 문의 동의':'기관 문의 동의 철회 · 진행 문의 중단';break;
      case 'send': {
        role('hospital');at(1);
        need(s.consent,'환자·보호자의 비식별 기관 문의 동의가 필요합니다.');
        need(!missing(s).length,'회송서 필수 항목을 먼저 보완해 주세요.');
        const ids=action.ids;
        need(Array.isArray(ids)&&ids.length>0,'문의할 기관을 선택해 주세요.');
        const eligible=new Set(candidates(s).filter(f=>f.eligible).map(f=>f.id));
        need(new Set(ids).size===ids.length&&ids.every(id=>eligible.has(id)),'현재 조건에서 문의 가능한 기관을 선택해 주세요.');
        need(!s.referralRequest||s.referralRequest.date>=today(),'희망 전원일이 지났습니다. 재문의 조건에서 날짜를 변경해 주세요.');
        need(action.confirmRepeat||!ids.some(id=>{const p=previousInquiry(s,id);return p?.sameConditions&&(p.response?.status==='rejected'||p.visit?.result==='missed'&&p.selected===id);}), '같은 조건의 이전 거절·미이행 기록을 확인해 주세요.');
        s.inquiryStartedAt=new Date().toISOString();s.replyDeadline=action.deadline||null;
        need(!s.replyDeadline||localTimeValid(s.replyDeadline)&&Date.parse(s.replyDeadline+'+09:00')>Date.now(),'회신 요청 기한은 현재 이후로 입력해 주세요.');
        const draft=s.assistance?.inputKey===assistanceKey(s)?s.assistance.draft:'';
        need(!draft||action.draftConfirmed===true,'AI 문의 초안을 확인해 주세요.');
        s.inquiryDraft=draft||inquiryTemplate(s);s.sentInquiryDraft=s.inquiryDraft;
        s.inquiries=[...ids];
        s.manualInquiry=true;
        s.responses={};s.inquiryNotes={};s.inquiryRequests={};s.lastAgent=null;
        s.round++;s.stage=2;s.exception=null;
        detail=ids.length+'개 가상 기관에 비식별 수용 문의 생성 · 실제 전송 없음';
        break;
      }
      case 'response': role('facility');at(2);need(s.inquiries.includes(action.id)&&s.responses[action.id]?.status!=='withdrawn','종료된 문의에는 회신할 수 없습니다.');need(['accepted','rejected','more'].includes(action.status),'응답을 선택해 주세요.');need(action.status==='accepted'||String(action.reason||'').trim(),'거절 또는 추가 확인 사유를 적어 주세요.');if(action.status==='accepted'&&(s.requiresCoordination||action.offer))need(offerValid(action.offer),'수용 가능한 일시·접수 장소·주소를 입력해 주세요.');const offer=action.status==='accepted'&&action.offer?Object.fromEntries(['when','venue','address','contact','notes'].map(k=>[k,String(action.offer[k]||'').trim()])):null;need(!action.reasonCode||Object.hasOwn(declineReasons,action.reasonCode),'수용 불가 사유를 확인해 주세요.');if(action.status==='accepted')s.matchingFeedback=(s.matchingFeedback||[]).filter(r=>r.id!==action.id);s.responses[action.id]={status:action.status,reason:String(action.reason||'수용 담당자 조건 확인'),reasonCode:action.status==='rejected'?(action.reasonCode||'other'):null,offer,at:new Date().toISOString()};detail=facilities.find(f=>f.id===action.id).name+' 수용 응답 기록';break;
      case 'demoResponse': role('simulation');at(2);need(s.inquiries.includes(action.id),'문의 대상 기관이 아닙니다.');need(!s.responses[action.id],'이미 응답이 기록된 기관입니다.');{const f=facilities.find(f=>f.id===action.id),status=s.scenario==='unavailable'&&s.round===1?'rejected':s.inquiryNotes?.[action.id]?'accepted':f.response;s.responses[action.id]={status,reason:status==='rejected'?'희망 일정 수용 불가 (가상)':s.inquiryNotes?.[action.id]?'담당의 보완 정보 확인 후 수용 가능 (가상)':f.note,at:new Date().toISOString(),simulated:true,offer:status==='accepted'?exampleOffer(s,f):null};detail=f.name+' 모의 수용 응답 자동 수신';}break;
      case 'provideInfo': role('hospital');at(2);need(s.responses[action.id]?.status==='more','추가 정보 요청 건을 확인해 주세요.');need(action.confirmed,'담당의가 확인한 보완 정보인지 확인해 주세요.');need(String(action.note||'').trim(),'보완 회신 내용을 입력해 주세요.');s.inquiryNotes=s.inquiryNotes||{};s.inquiryNotes[action.id]=String(action.note).trim();s.fieldHistory.push({at:new Date().toISOString(),reviewer:String(action.reviewer||'의뢰기관 담당자').slice(0,80),changes:[{field:facilities.find(f=>f.id===action.id).name+' 보완 회신',before:s.responses[action.id].reason,after:s.inquiryNotes[action.id]}]});s.inquiryRequests=s.inquiryRequests||{};s.inquiryRequests[action.id]=s.responses[action.id].reason;delete s.responses[action.id];detail='추가 정보 요청에 담당의 확인 내용 회신 · 재응답 대기';break;
      case 'demoResponses': role('simulation');at(2);for(const id of s.inquiries){if(s.responses[id])continue;const f=facilities.find(f=>f.id===id);const status=s.scenario==='unavailable'&&s.round===1?'rejected':s.inquiryNotes?.[id]?'accepted':f.response;s.responses[id]={status,reason:status==='rejected'?'희망 일정 수용 불가 (가상)':f.note,at:new Date().toISOString(),offer:status==='accepted'?exampleOffer(s,f):null};}detail='미리 준비된 가상 기관 응답 불러오기 · 실제 응답 아님';break;
      case 'publish': {
        role('hospital');at(2);need(accepted(s).length,'수용 가능 응답을 받은 기관이 없습니다. 재탐색 또는 예외 처리가 필요합니다.');
        const pending=s.inquiries.filter(id=>!s.responses[id]||s.responses[id].status==='more');
        if(pending.length)need(action.pendingChoice==='close','미회신·보완 기관을 기다리거나 제외하고 안내할지 선택해 주세요.');
        if(pending.length){
          s.responseHistory=s.responseHistory||[];
          for(const id of pending){s.responseHistory.push({round:s.round,id,response:s.responses[id]||null,note:s.inquiryNotes[id]||'',at:new Date().toISOString()});s.responses[id]={status:'withdrawn',reason:'의뢰기관이 미회신·보완 기관을 제외하고 후보 안내',at:new Date().toISOString()};}
        }
        s.stage=3;detail='수용 확인된 기관을 환자 비교 화면에 공개';break;
      }
      case 'expand': role('hospital');need(s.stage===1||s.stage===2,'현재 단계에서는 재탐색할 수 없습니다.');s.expanded=true;s.stage=1;s.responses={};s.inquiryNotes={};s.inquiries=[];s.consent=false;s.exception=null;detail='예외 처리 · 이동 범위를 40km로 확장하여 재탐색 · 환자 동의 재확인';break;
      case 'choose': role('patient');at(3);need(accepted(s).some(f=>f.id===action.id),'수용이 확인된 기관만 선택할 수 있습니다.');need(action.consent,'선택한 기관에 정보를 전달하는 동의가 필요합니다.');s.selected=action.id;s.shareConsent=true;s.stage=4;{const offer=s.responses[action.id]?.offer;s.transferPlan=offer?{...offer,transport:'',confirmed:false,fromFacility:action.id,offeredAt:s.responses[action.id].at}:null;}for(const id of s.inquiries)if(id!==action.id)s.responses[id]={...s.responses[id],status:'withdrawn',reason:'다른 기관 선택으로 문의 종료'};detail='환자 기관 선택 및 선택 기관 한정 정보 전달 동의 · 실제 전원 확정 아님';break;
      case 'prep': role('hospital');at(4);need(Object.keys(s.prep).includes(action.key),'확인 항목을 확인해 주세요.');s.prep[action.key]=!!action.value;detail='전원 준비 확인: '+({documents:'회송 서류·원 처방',transport:'이동·입원 일정',guidance:'환자·보호자 안내'}[action.key]);break;
      case 'handoff': role('hospital');at(4);need(!s.requiresSchedule||scheduleValid(s),'방문 일정과 안내를 먼저 저장해 주세요.');need(Object.values(s.prep).every(Boolean),'전원 준비 항목을 모두 확인해 주세요.');s.stage=5;detail='기존 공식 회송 절차의 전달 기록 모의 생성 · 실제 EMR/HIRA 전송 없음';break;
      case 'visit': role('facility');at(5);need(action.id===s.selected,'선택한 수용기관만 진료 이행을 회신할 수 있습니다.');{const error=visitValidation(s,action);need(!error,error);}s.visit={result:action.result,note:String(action.note||''),visitedAt:action.result==='done'?(action.visitedAt||new Date(Date.now()+9*3600000).toISOString().slice(0,16)):null,scheduleChanged:!!action.scheduleChanged,at:new Date().toISOString()};s.stage=6;s.exception=action.result==='missed'?'첫 진료 미이행':null;detail=action.result==='done'?'수용기관 첫 진료 이행 회신':'수용기관 첫 진료 미이행 회신 · 담당자 확인 필요';break;
      case 'ack': role('hospital');at(6);need(s.visit?.result==='done','미이행 건은 확인 완료로 처리할 수 없습니다.');s.ack=true;s.stage=7;detail='의뢰기관 담당자가 첫 진료 회신을 확인 · 연계 완료';break;
      case 'relink':
        role('hospital');at(6);need(s.visit?.result==='missed','미이행 건에서만 재연계할 수 있습니다.');
        need(action.confirmed&&['condition','schedule','transport','other'].includes(action.reasonType),'미이행 사유를 확인하고 재연계 방법을 선택해 주세요.');
        if(action.reasonType==='condition')need(action.physicianConfirmed,'환자 상태 변화에 대한 담당의 재확인을 기록해 주세요.');
        s.researchReason='첫 진료 미이행 · '+s.visit.note;s.stage=action.reasonType==='condition'?0:1;
        if(s.stage===0){s.doctorApproved=false;s.clinicalReview=null;}
        s.selected=null;s.shareConsent=false;s.consent=false;s.consultation=null;s.responses={};s.inquiries=[];s.visit=null;s.transferPlan=null;s.prep={documents:false,transport:false,guidance:false};s.expanded=false;s.exception=null;
        detail='미이행 사유 확인 후 재연계 · '+action.reasonType;break;
      default: throw new Error('지원하지 않는 작업입니다.');
    }
    if(action.type==='relink')s.inquiryNotes={};
    if(['rejectCandidates','profile','customPreferences','expand','relink','research'].includes(action.type)||action.type==='consent'&&!action.value)s.inquiryRequests={};
    if(['source','preferences','consent','expand','relink','research'].includes(action.type))s.lastAgent=null;
    if(s.stage!==state.stage)s.stageSince=new Date().toISOString();
    s.metrics.started=s.metrics.started||Date.now();s.metrics.actions++;
    s.events.unshift({type:action.type,actor,detail,time:new Date().toISOString()});return s;
  }
  const api={roomTypes,roomType,collectDeclines,feedbackState,adaptationSummary,rematchPlan,today,unresolvedValue,unresolved,clinicalReviewed,previousInquiry,declineReasons,facilities,profiles,locations,customPreferences,exampleOffer,localTimeValid,requestValid,offerValid,visitValidation,scheduleValid,profile,score,agentAction,assistanceAction,assistanceKey,inquiryTemplate,facilityRequest,stages,ageGroups,fields,initial,extract,missing,candidates,accepted,summary,transition};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  root.CareBridge=api;
})(typeof globalThis!=='undefined'?globalThis:this);
