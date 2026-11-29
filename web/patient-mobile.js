(function(root){
  'use strict';
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const titles=['병원에서 정보를 확인하고 있어요','어떤 병원이 편하신가요?','병원의 답변을 기다리고 있어요','이동과 비용을 비교해 보세요','병원 선택을 전달했어요','방문 안내를 확인해 주세요','진료 결과를 확인하고 있어요','병원 연계를 마쳤어요'];
  function maskedName(state){const name=state.patientRecord?.name||state.patient||'';if(/^(가상|비식별)/.test(name))return '환자';return name?name.slice(0,1)+'*'.repeat(Math.max(1,name.length-1)):'';}
  function stepIndex(stage){return stage<3?0:stage===3?1:2;}
  function intro(state){
    const index=stepIndex(state.stage);
    return `<section class="family-intro"><p class="family-eyebrow">환자·보호자를 위한 병원 연계 안내</p><p class="family-person">${esc(maskedName(state))} 님께</p><h1 id="task-title" tabindex="-1">${state.stage===1&&state.consent?'희망 조건을 전달했어요':titles[state.stage]}</h1><p class="family-lead">${state.stage===1&&!state.consent?'방문하기 편한 거리와 비용을 알려주세요. 담당자가 병원에 문의할 때 반영합니다.':state.stage===3?'병원에서 수용 가능하다고 답변한 곳이에요. 상세 내용을 확인하고 직접 선택해 주세요.':state.stage>=4?'선택한 병원과 방문 준비 상황을 이 화면에서 확인할 수 있어요.':'담당자가 병원 연계를 준비하고 있어요. 이 링크에서 진행 상황을 이어서 확인해 주세요.'}</p></section><ol class="family-steps" aria-label="병원 연계 진행 단계">${['희망 조건','병원 선택','방문 안내'].map((label,i)=>`<li class="${i<index||state.stage===7?'done':i===index?'current':''}" ${i===index&&state.stage!==7?'aria-current="step"':''}><span aria-hidden="true">${i<index||state.stage===7?'✓':i+1}</span>${label}</li>`).join('')}</ol>`;
  }
  function shell({body,href='/patient',historyHref='/patient/history',history=false}){
    return `<div class="family-app"><header class="family-header"><a class="brand" href="${esc(href)}" data-route="/patient" aria-label="환자용 첫 화면으로"><div class="brand-mark" aria-hidden="true">cb</div><div><strong>케어브릿지</strong><span>CAREBRIDGE</span></div></a><button class="family-help" data-action="patient-help" type="button">도움말</button></header><main id="main" class="family-main" tabindex="-1">${body}<p class="family-support">진료·일정에 관한 문의는<br>안내받은 병원 담당자에게 확인해 주세요.</p></main><nav class="family-navigation" aria-label="환자용 메뉴"><a href="${esc(href)}" data-route="/patient" ${!history?'aria-current="page"':''}><span aria-hidden="true">⌂</span>연계 안내</a><a href="${esc(historyHref)}" data-route="/patient/history" ${history?'aria-current="page"':''}><span aria-hidden="true">☷</span>진행 상황</a></nav></div>`;
  }
  function waiting(state,{empty=false,noneAccepted=false}={}){
    const title=empty?'희망 조건을 다시 확인해 주세요':noneAccepted?'담당자가 다른 병원을 확인하고 있어요':state.stage===0?'회송 정보를 확인하고 있어요':state.stage===1?'희망 조건이 전달되었어요':'병원에 수용 여부를 문의했어요';
    const message=empty?'입력하신 조건에 맞는 병원이 없습니다. 거리나 비용 조건을 조정할 수 있어요.':noneAccepted?'아직 수용 가능한 병원이 확인되지 않았어요. 담당자가 회신 내용을 확인한 뒤 다시 안내할 예정이에요.':state.stage===0?'정보 확인을 마치면 희망 조건을 입력할 수 있어요.':state.stage===1?'담당자가 문의할 병원을 고르고 있어요. 지금은 추가로 입력할 내용이 없어요.':'수용 가능한 병원이 확인되면 이 화면에서 비교하고 선택할 수 있어요.';
    return `<section class="family-wait" role="status"><span class="family-state-symbol" aria-hidden="true">${empty?'!':state.stage===1?'✓':'…'}</span><h2>${title}</h2><p>${message}</p><button type="button" data-action="shared-refresh">진행 상황 새로고침</button><small>같은 링크로 다시 접속해도 이어서 볼 수 있어요.</small></section>`;
  }
  function timeline(state){
    const items=[['희망 조건 확인',state.consent?'희망 조건과 기관 문의 동의를 확인했습니다.':'희망 조건과 기관 문의 동의를 기다리고 있습니다.'],['병원 문의·답변',state.stage>=3?'수용 가능한 병원이 확인되었습니다.':state.stage===2?'담당자가 병원별 수용 여부를 확인하고 있습니다.':'담당자가 문의를 준비하고 있습니다.'],['병원 선택',state.selected?'선택한 병원을 담당자에게 전달했습니다.':'수용 가능한 병원을 안내받은 뒤 선택할 수 있습니다.'],['방문 안내',state.stage>=5?'등록된 방문 안내를 확인해 주세요.':'담당자가 방문 일정을 확인하면 안내합니다.']];
    const complete=[state.consent,state.stage>=3,state.stage>=4,state.stage===7];
    return `<section class="family-intro"><p class="family-eyebrow">${esc(maskedName(state))} 님의 병원 연계</p><h1>지금 어디까지 진행됐나요?</h1><p class="family-lead">병원 담당자와 같은 진행 상태를 확인해요.</p></section><ol class="family-timeline">${items.map(([title,desc],i)=>`<li class="${complete[i]?'done':''}"><span aria-hidden="true">${complete[i]?'✓':i+1}</span><div><h2>${title}</h2><p>${desc}</p></div></li>`).join('')}</ol>${state.visit?.result==='missed'?'<p class="notice amber">첫 진료가 이루어지지 않아 담당자가 사유와 다음 일정을 확인하고 있어요.</p>':''}`;
  }
  function linkRequired(error=''){
    return `<section class="family-link-gate"><span class="family-state-symbol" aria-hidden="true">↗</span><p class="family-eyebrow">환자·보호자 전용</p><h1>${error?'받으신 링크를 확인해 주세요':'문자나 카카오톡의 링크로 접속해 주세요'}</h1><p>${error?esc(error):'병원에서 보내드린 개인별 안내 링크가 필요해요. 받은 메시지의 링크를 눌러 주세요.'}</p>${error?'<button type="button" class="primary" data-action="shared-refresh">다시 불러오기</button>':''}<p class="family-lead">링크를 찾기 어려우시면<br>안내받은 병원 담당자에게 문의해 주세요.</p></section>`;
  }
  const api={intro,shell,waiting,timeline,linkRequired,maskedName,stepIndex};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  root.CareBridgePatientMobile=api;
})(typeof globalThis!=='undefined'?globalThis:this);
