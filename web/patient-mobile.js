(function(root){
  'use strict';
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const titles=['회송 정보를 확인하고 있습니다','희망 조건을 알려주세요','병원에 문의하고 있습니다','병원을 선택해 주세요','선택한 병원과 연결 중입니다','방문 안내','진료 결과 확인 중','병원 연계 완료'];
  const paths={home:'M3 10.5 12 3l9 7.5M5 9v11h5v-6h4v6h5V9',history:'M8 3H5v18h14V3h-3M9 2h6v4H9zM8 11h8M8 16h5',help:'M9.5 9a2.5 2.5 0 0 1 5 .5c0 2-2.5 2-2.5 4M12 17h.01',pin:'M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 0 1 14 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0',balance:'M12 3v17M6 21h12M4 7h16M5 7l-3 7h6L5 7ZM19 7l-3 7h6l-3-7Z',wallet:'M3 6h17v14H3V6ZM3 6l14-3v3M15 11h6v5h-6z',clock:'M12 8v5l3 2',check:'m5 12 4 4L19 6',chevron:'m9 5 7 7-7 7',refresh:'M20 7v5h-5M4 17v-5h5M5.5 7a7 7 0 0 1 12-2L20 8M4 16l2.5 3a7 7 0 0 0 12-2',hospital:'M5 21V3h14v18M3 21h18M10 7h4M12 5v4M9 13h1M14 13h1M10 21v-4h4v4'};
  function icon(name){return `<svg class="family-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${['help','clock'].includes(name)?'<circle cx="12" cy="12" r="9"/>':''}<path d="${paths[name]||paths.hospital}"/></svg>`;}
  function maskedName(state){const name=state.patientRecord?.name||state.patient||'';if(/^(가상|비식별)/.test(name))return '환자';return name?name.slice(0,1)+'*'.repeat(Math.max(1,name.length-1)):'';}
  function stepIndex(stage){return stage<3?0:stage===3?1:2;}
  function intro(state){
    const index=stepIndex(state.stage),lead=state.stage===1&&!state.consent?'선택한 조건을 담당자의 병원 문의에 반영합니다.':state.stage===3?'수용 가능 답변을 받은 병원만 표시합니다.':state.stage>=4?'방문 일정과 준비 사항을 확인해 주세요.':'담당자가 진행 중입니다. 같은 링크로 다시 확인할 수 있습니다.';
    return `<ol class="family-steps" aria-label="병원 연계 진행 단계">${['희망 조건','병원 선택','방문 안내'].map((label,i)=>`<li class="${i<index||state.stage===7?'done':i===index?'current':''}" ${i===index&&state.stage!==7?'aria-current="step"':''}><span aria-hidden="true">${i<index||state.stage===7?'✓':'0'+(i+1)}</span>${label}</li>`).join('')}</ol><section class="family-intro"><p class="family-eyebrow">${esc(maskedName(state))} 님의 병원 연계</p><h1 id="task-title" tabindex="-1">${state.stage===1&&state.consent?'희망 조건 전달 완료':titles[state.stage]}</h1><p class="family-lead">${lead}</p></section>`;
  }
  function profileChoices(profiles,selected){
    const names={balanced:['거리와 비용을 함께 고려','balance'],nearby:['가까운 병원 우선','pin'],budget:['하루 4만원 이내','wallet'],family:['30분 이내 이동','clock']};
    return `<div class="profile-options" role="group" aria-label="우선할 조건 선택">${Object.entries(profiles).map(([id,p])=>{const active=id===selected,label=names[id]?.[0]||p.label,hint=[p.maxKm+'km 이내',p.maxCost?'하루 '+p.maxCost.toLocaleString('ko-KR')+'원 이하':p.maxMinutes?'이동 '+p.maxMinutes+'분 이내':'비용 상한 없음'].join(' · ');return `<button type="button" class="profile-choice ${active?'selected':''}" data-action="select-profile" data-id="${esc(id)}" aria-pressed="${active}"><span class="profile-icon">${icon(names[id]?.[1]||'pin')}</span><span class="profile-copy"><strong>${esc(label)}</strong><small>${esc(hint)}</small></span><span class="profile-radio" aria-hidden="true">${active?icon('check'):''}</span></button>`;}).join('')}</div>`;
  }
  const researchExamples={
    distance:{label:'15km 이내',text:'보호자가 자주 방문할 수 있도록 15km 이내의 병원이 좋아요.',field:'maxKm',value:15},
    cost:{label:'하루 4만원 이내',text:'하루 비용을 4만원 이내로 줄이고 싶어요.',field:'maxCost',value:40000},
    time:{label:'이동 30분 이내',text:'이동 시간이 30분 이내인 병원이 필요해요.',field:'maxMinutes',value:30}
  };
  function researchForm(conditions){
    return `<form id="reject-form"><p class="sub">어떤 점이 맞지 않았나요? 이유를 담당자에게 전달하고, 변경한 조건으로 다시 찾아볼게요.</p><label class="field"><span>다시 찾는 이유</span><textarea id="reject-reason" required maxlength="1000" rows="3" aria-describedby="reject-reason-help" placeholder="예: 보호자가 자주 방문하기 어려워요. 집 근처 병원을 찾고 싶어요."></textarea></label><p id="reject-reason-help" class="tiny">자유롭게 적어 주세요. 구체적인 거리·비용은 아래에서 직접 변경할 수 있어요.</p><div class="research-examples" role="group" aria-label="이유와 조건 입력 예시"><span>예시로 입력</span>${Object.entries(researchExamples).map(([id,x])=>`<button type="button" data-action="reject-example" data-id="${id}">${x.label}</button>`).join('')}</div><details id="reject-conditions" class="research-conditions"><summary>거리·비용 등 조건 직접 변경</summary><p class="tiny">바꾸지 않은 조건은 그대로 유지합니다. 0은 제한 없음이에요.</p>${conditions}</details><p class="tiny research-consent">새 조건으로 기관에 문의하기 전, 동의를 다시 확인합니다.</p></form>`;
  }
  function researchNote(reason){return `<section class="research-note"><strong>다시 찾는 이유를 전달했어요</strong><p>${esc(reason)}</p><small>희망 조건을 확인하고 기관 문의에 다시 동의해 주세요.</small></section>`;}
  function shell({body,href='/patient',historyHref='/patient/history',history=false,primaryAction=''}){
    return `<div class="family-app ${primaryAction?'has-primary-action':''}"><header class="family-header"><a class="brand" href="${esc(href)}" data-route="/patient" aria-label="환자용 첫 화면으로"><div class="brand-mark" aria-hidden="true">cb</div><div><strong>케어브릿지</strong><span>CAREBRIDGE</span></div></a><div class="family-header-tools"><span class="family-role">환자 안내</span><button class="family-help" data-action="patient-help" type="button" aria-label="병원 연계 도움말">${icon('help')}</button></div></header><main id="main" class="family-main" tabindex="-1">${body}<p class="family-support">진료·일정 문의는 안내받은 병원 담당자에게 확인해 주세요.</p></main>${primaryAction?`<div class="family-primary-action">${primaryAction}</div>`:''}<nav class="family-navigation" aria-label="환자용 메뉴"><a href="${esc(href)}" data-route="/patient" ${!history?'aria-current="page"':''}>${icon('home')}<span>연계 안내</span></a><a href="${esc(historyHref)}" data-route="/patient/history" ${history?'aria-current="page"':''}>${icon('history')}<span>진행 상황</span></a></nav></div>`;
  }
  function waiting(state,{empty=false,noneAccepted=false}={}){
    const title=empty?'희망 조건을 다시 확인해 주세요':noneAccepted?'담당자가 다른 병원을 확인하고 있어요':state.stage===0?'회송 정보를 확인하고 있어요':state.stage===1?'문의할 병원을 확인 중입니다':'병원에 수용 여부를 문의했어요';
    const message=empty?'입력하신 조건에 맞는 병원이 없습니다. 거리나 비용 조건을 조정할 수 있어요.':noneAccepted?'아직 수용 가능한 병원이 확인되지 않았어요. 담당자가 회신 내용을 확인한 뒤 다시 안내할 예정이에요.':state.stage===0?'정보 확인을 마치면 희망 조건을 입력할 수 있어요.':state.stage===1?'담당자가 문의할 병원을 고르고 있어요. 지금은 추가로 입력할 내용이 없어요.':'수용 가능한 병원이 확인되면 이 화면에서 비교하고 선택할 수 있어요.';
    return `<section class="family-wait" role="status"><span class="family-state-symbol" aria-hidden="true">${icon(empty?'help':state.stage===1?'check':'clock')}</span><h2>${title}</h2><p>${message}</p><button type="button" data-action="shared-refresh">진행 상황 새로고침</button><small>같은 링크로 다시 접속해도 이어서 볼 수 있어요.</small></section>`;
  }
  function timeline(state){
    const items=[['희망 조건 확인',state.consent?'희망 조건과 기관 문의 동의를 확인했습니다.':'희망 조건과 기관 문의 동의를 기다리고 있습니다.'],['병원 문의·답변',state.stage>=3?'수용 가능한 병원이 확인되었습니다.':state.stage===2?'담당자가 병원별 수용 여부를 확인하고 있습니다.':'담당자가 문의를 준비하고 있습니다.'],['병원 선택',state.selected?'선택한 병원을 담당자에게 전달했습니다.':'수용 가능한 병원을 안내받은 뒤 선택할 수 있습니다.'],['방문 안내',state.stage>=5?'등록된 방문 안내를 확인해 주세요.':'담당자가 방문 일정을 확인하면 안내합니다.']];
    const complete=[state.consent,state.stage>=3,state.stage>=4,state.stage===7];
    return `<section class="family-intro"><p class="family-eyebrow">${esc(maskedName(state))} 님의 병원 연계</p><h1>연계 진행 상황</h1><p class="family-lead">담당자가 기록한 병원 연계 진행 현황입니다.</p></section><ol class="family-timeline">${items.map(([title,desc],i)=>`<li class="${complete[i]?'done':''}"><span aria-hidden="true">${complete[i]?'✓':i+1}</span><div><h2>${title}</h2><p>${desc}</p></div></li>`).join('')}</ol>${state.visit?.result==='missed'?'<p class="notice amber">첫 진료가 이루어지지 않아 담당자가 사유와 다음 일정을 확인하고 있어요.</p>':''}`;
  }
  function linkRequired(error=''){
    return `<section class="family-link-gate"><span class="family-state-symbol" aria-hidden="true">↗</span><p class="family-eyebrow">환자·보호자 전용</p><h1>${error?'받으신 링크를 확인해 주세요':'문자나 카카오톡의 링크로 접속해 주세요'}</h1><p>${error?esc(error):'병원에서 보내드린 개인별 안내 링크가 필요해요. 받은 메시지의 링크를 눌러 주세요.'}</p>${error?'<button type="button" class="primary" data-action="shared-refresh">다시 불러오기</button>':''}<p class="family-lead">링크를 찾기 어려우시면<br>안내받은 병원 담당자에게 문의해 주세요.</p></section>`;
  }
  const api={intro,shell,waiting,timeline,linkRequired,maskedName,stepIndex,icon,profileChoices,researchExamples,researchForm,researchNote};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  root.CareBridgePatientMobile=api;
})(typeof globalThis!=='undefined'?globalThis:this);
