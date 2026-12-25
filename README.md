# CareBridge · 케어브릿지

**[가상 사례로 시연하기](https://carebridge-prototype-gilt.vercel.app)**　·　[역할별 시연 화면](presentation/README.md)　·　[평가 설계](presentation/24.png)　·　[실행 방법](#실행)

비응급 전원·회송에서 **수용기관이 환자를 받겠다고 답한 뒤, 실제로 첫 진료가 이뤄졌는지**까지 추적하는 웹 프로토타입이다. 환자·보호자, 의뢰기관, 수용기관이 같은 사례를 각자의 화면에서 처리한다.

<p align="center">
  <a href="https://carebridge-prototype-gilt.vercel.app"><img src="presentation/16.png" alt="환자와 두 기관이 사용하는 세 가지 화면" width="100%"></a>
</p>

## 시연 흐름

첫 화면에서 **환자 검색·등록**을 누르고 예시 환자를 선택한다. 실제 환자 정보는 입력하지 않는다.

1. **의뢰기관**에서 회송서의 필수 처치와 누락 항목을 확인한다.
2. **환자·보호자**의 희망 조건과 동의를 기록하고, 의뢰기관 담당자가 선택한 기관에 수용 가능 여부를 문의한다.
3. **수용기관**의 회신을 비교해 환자에게 가능한 기관을 안내한다. 환자가 기관을 선택하고 정보 제공에 동의하면 서류와 이동 일정을 확인한다.
4. **첫 진료** 이행 여부를 양쪽 기관이 확인한다. 진료를 받지 못한 경우 재연계를 시작한다.

[시연 절차 및 데이터 처리](docs/implementation.md#시연-흐름) · [시연 데이터와 한계](docs/implementation.md#시연-데이터와-한계)

## 역할별 화면

**의뢰기관**에서 필수 처치를 확인하고, **환자·보호자** 화면에서 희망 조건과 동의 여부를 기록한다.

<p align="center">
  <a href="presentation/17.png"><img src="presentation/17.png" alt="의뢰기관에서 필수 처치와 누락 사항 확인" width="48%"></a>
  <a href="presentation/18.png"><img src="presentation/18.png" alt="환자 또는 보호자 희망 조건 입력" width="48%"></a>
</p>

**의뢰기관**이 회신을 비교한다. 처치가 불가능하면 다른 기관을 찾고, 날짜가 맞지 않으면 일정을 바꿔 문의한다.

<p align="center">
  <a href="presentation/20.png"><img src="presentation/20.png" alt="수용기관이 가능 여부와 거절 사유를 회신" width="48%"></a>
  <a href="presentation/21.png"><img src="presentation/21.png" alt="의뢰기관이 회신을 비교" width="48%"></a>
</p>

**서울대학교 산업공학과 「헬스케어 서비스 혁신」 수업 팀 프로젝트**

## 설계 범위

| 단계 | 사용자가 확인하거나 결정하는 항목 | 프로토타입 동작 |
| --- | --- | --- |
| [의뢰 준비](presentation/17.png) | 필수 처치, 누락 정보, [환자 희망 조건](presentation/18.png) | 합성 회송서에서 추출한 내용을 담당자가 원문과 대조 |
| [문의와 회신](presentation/19.png) | 문의 대상과 제공할 정보, [수용기관의 회신](presentation/20.png) | 기관별 수용 가능 여부, 거절 사유, 추가 요청을 [한 화면에서 비교](presentation/21.png) |
| [거절 후 재탐색](presentation/22.png) | 거절 원인이 처치 요건인지, 일정인지 구분 | 필수 처치 조건은 유지하고 일정만 맞지 않는 기관은 날짜 변경 후 재문의 |
| 첫 진료 확인 | 수용기관의 진료 이행 회신과 의뢰기관의 확인 | 양쪽 확인 후 연계 완료. 미이행 시 재연계 |

### 재탐색 예시

예약일에 수용할 수 없다는 답변과 필수 처치를 제공할 수 없다는 답변은 다음 단계가 다르다. 전자는 날짜 변경 후 다시 확인할 수 있고, 후자는 동일한 처치가 필요한 동안 후보에서 제외한다.

[![기말 발표 22쪽. 수용 불가 유형에 따른 후보 재탐색 화면](presentation/22.png)](presentation/22.png)

## 검증 범위

| 구분 | 내용 |
| --- | --- |
| 구현 검증 | `npm test`로 상태 전환, 역할별 접근, 동의, 예외 처리 및 API 동작을 확인했다. 이 버전의 자동 테스트 174건이 통과했다. |
| [사용성 평가 계획](presentation/24.png) | 일반 성인 20명이 기존 방식과 CareBridge로 각각 다른 사례를 처리하는 참가자 내 비교 실험을 설계했다. |
| [순서 통제](presentation/25.png) | 사례 X·Y와 조건 순서를 조합해 네 집단에 5명씩 배정할 계획이다. 지표는 과제 완료시간, 성공률, 오류·누락, NASA-TLX, SUS다. |

임상 현장의 업무시간 단축과 첫 진료 이행률 변화는 현장 평가가 필요하다.

## 실행

<kbd>JavaScript</kbd> <kbd>Node.js</kbd> <kbd>PostgreSQL</kbd>

```bash
npm ci
npm run dev
```

Node.js 22에서 [로컬 시연 화면](http://127.0.0.1:4175)을 연다. 기본 시연과 기관 검색, 경로 조회는 별도 키 없이 사용할 수 있다. AI 기능을 쓰려면 [제공자 인증 설정](docs/implementation.md#배포)이 필요하다.

`npm test`로 상태 전환과 API를 검증하고 `npm run build`로 정적 화면을 `public/`에 생성한다.

## 구현 및 검증 자료

[역할별 기능과 변경 기록](docs/implementation.md)　·　[자동 테스트](tests/)

[PPT-Implementation-Review](PPT-Implementation-Review.md)　·　[PROPOSAL-IMPLEMENTATION](PROPOSAL-IMPLEMENTATION.md)　·　[QA-Persona-20261104](QA-Persona-20261104.md)　·　[QA-Task-First-20261102](QA-Task-First-20261102.md)　·　[UX-REVIEW-v4](UX-REVIEW-v4.md)
