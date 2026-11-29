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
