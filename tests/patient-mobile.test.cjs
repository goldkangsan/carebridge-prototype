const test=require('node:test');
const assert=require('node:assert/strict');
const F=require('../web/patient-mobile.js');
const M=require('../web/model.js');
test('환자 전용 화면은 어느 단계에서도 기관 업무·역할 전환 링크를 만들지 않는다',()=>{
 for(let stage=0;stage<=7;stage++){
  const state={...M.initial(),stage,patient:'김하늘',patientRecord:{name:'김하늘',number:'CB-P1001'}};
  const html=F.shell({body:F.intro(state)+F.timeline(state),href:'/patient#case=test&access=patient',historyHref:'/patient/history#case=test&access=patient'});
  assert.ok(html.includes('김**'));
  assert.ok(!html.includes('김하늘'));
  assert.ok(!html.includes('CB-P1001'));
  assert.ok(!/href="\/(hospital|facility)|data-route="\/"|처리 기록|진행 설정|공개 기관 정보/.test(html));
  assert.equal((html.match(/<h1/g)||[]).length,2);
  assert.ok(html.includes('data-route="/patient"'));
 }
});
test('병원 문의·선택·방문 상태가 환자 눈높이의 세 단계에 정확히 대응한다',()=>{
 assert.deepEqual(Array.from({length:8},(_,stage)=>F.stepIndex(stage)),[0,0,0,1,2,2,2,2]);
 assert.ok(F.waiting({...M.initial(),stage:2}).includes('수용 여부를 문의했어요'));
 assert.ok(F.waiting({...M.initial(),stage:1}).includes('지금은 추가로 입력할 내용이 없어요'));
 assert.ok(F.waiting({...M.initial(),stage:2},{noneAccepted:true}).includes('다른 병원'));
});
test('개인 링크가 없거나 유효하지 않을 때 환자 정보와 재시작·기관 메뉴를 노출하지 않는다',()=>{
 const html=F.linkRequired('<script>alert(1)</script>');
 assert.ok(html.includes('&lt;script&gt;'));
 assert.ok(!html.includes('<script>'));
 assert.ok(!html.includes('data-action="reset"'));
 assert.ok(F.linkRequired().includes('문자나 카카오톡'));
});

test('조건 선택 행은 현재 선택·실제 거리/비용 상한을 표시하고 직접 설정 중에는 바로가기를 선택 표시하지 않는다',()=>{
 const html=F.profileChoices(M.profiles,'nearby');
 assert.equal((html.match(/aria-pressed="true"/g)||[]).length,1);
 assert.ok(html.includes('15km 이내'));
 assert.ok(html.includes('40,000원 이하'));
 const custom=F.profileChoices(M.profiles,null);
 assert.equal((custom.match(/aria-pressed="true"/g)||[]).length,0);
 assert.equal((custom.match(/data-action="select-profile"/g)||[]).length,4);
});
test('조건 전달 버튼은 앱 하단 작업 영역에 하나만 표시하고 조건 전달 동의가 없으면 비활성화한다',()=>{
 const html=F.shell({body:'<h1>희망 조건</h1>',primaryAction:'<button data-action="consent-start" disabled>동의하고 조건 전달</button>'});
 assert.ok(html.includes('has-primary-action'));
 assert.equal((html.match(/data-action="consent-start"/g)||[]).length,1);
 assert.ok(html.includes('data-action="consent-start" disabled'));
 assert.ok(!F.shell({body:'<h1>진행 상황</h1>',history:true}).includes('family-primary-action'));
});

test('재탐색은 자유 입력과 직접 조건 변경을 제공하고 기록 문구를 안전하게 표시한다',()=>{
 const html=F.researchForm('<input type="number" id="reject-maxCost" value="38000">');
 assert.ok(html.includes('<textarea id="reject-reason" required maxlength="1000"'));assert.ok(!html.includes('(가상)'));
 assert.ok(html.includes('reject-maxCost'));assert.ok(!html.includes('<select id="reject-reason"'));
 assert.ok(F.researchNote('<img src=x onerror=alert(1)>').includes('&lt;img'));
 const s={...M.initial(),researchReason:'입력 기록',stage:1};
 assert.ok(F.researchNote(s.researchReason).includes('입력 기록'));
});
