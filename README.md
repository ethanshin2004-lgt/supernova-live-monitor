# SUPERNOVA Live Monitor

> T04 외부 데이터 모니터링 대시보드 개발
> 오늘의 진짜 정보판

## 1. 프로젝트 소개

SUPERNOVA Live Monitor는 실제 공개 데이터를 수집하고,
한국 표준시(KST)를 기준으로 일별 데이터를 저장하며,
외부 API 장애 상황에서도 마지막 정상 데이터를 보존하는
외부 데이터 모니터링 대시보드입니다.

## 2. 주요 기능

- Open-Meteo 실시간 서울 기온 조회
- 데이터 값, 단위, 출처, 관측 시각, 조회 시각 표시
- KST 기준 일별 데이터 저장 및 중복 방지
- 날짜별 데이터 변화량 계산
- 실시간 데이터와 장애 재현 데이터 분리
- 마지막 정상 데이터 보존
- Fresh / Stale 상태 표시
- 장애 원인 분류 및 재시도 기능
- 공식 JSON Schema 기반 자동 검증
- GitHub Actions 기반 주기적 데이터 수집
- 과정 영수증과 연결된 봉인 기록 보호

## 3. 기술 스택

| 구분 | 기술 |
| --- | --- |
| Frontend | HTML5, CSS3, JavaScript |
| Runtime | Node.js |
| API | Open-Meteo |
| Browser Storage | LocalStorage |
| Persistent Storage | JSON |
| Validation | AJV, JSON Schema Draft 2020-12 |
| Automation | GitHub Actions |
| Version Control | Git, GitHub |
| Deployment | GitHub Pages (예정) |

## 4. 시스템 아키텍처

```mermaid
flowchart TD
    A[Open-Meteo API] --> B[Live Adapter]
    B --> C[Normalized Reading]
    C --> D[Daily Storage]
    D --> E[Dashboard]
    F[Official Fixtures] --> G[Replay Adapter]
    G --> H[Isolated Fixture Storage]
    H --> E
    I[GitHub Actions] --> B
    D --> J[Persistent JSON History]
    K[Sealed Records] --> D
    J --> L[Automated Validation]
    K --> L
```

## 5. 실제 공개 데이터 출처

- 제공 기관: Open-Meteo
- 대상 지역: 서울
- 데이터: 현재 기온
- 단위: Celsius (°C)
- 기준 시간대: Asia/Seoul
- API 인증키: 불필요

공식 데이터 원천:

https://api.open-meteo.com/v1/forecast?latitude=37.5665&longitude=126.9780&current=temperature_2m&timezone=Asia%2FSeoul

## 6. 데이터 저장 정책

일별 고유 키는 다음 두 필드의 조합으로 구성합니다.

- signal_id
- record_date

동일한 KST 날짜에 여러 번 조회하더라도
일별 기록이 중복 생성되지 않도록 처리합니다.

새로운 날짜의 정상 데이터는 새로운 일별 기록으로 저장합니다.

과정 영수증과 연결된 봉인 기록은 이후 조회에 의해
덮어쓰이지 않도록 보호합니다.

실시간 표시값은 갱신될 수 있지만 봉인된 일별 기록은 유지됩니다.

## 7. 실제 데이터와 Fixture 분리

LIVE DATA 모드는 실제 Open-Meteo API를 사용합니다.

FIXTURE LAB 모드는 공식 고정 재현 데이터를 사용합니다.

Fixture 테스트는 별도의 저장 공간에서 실행되며
실제 데이터 기록을 변경하지 않도록 설계했습니다.

## 8. 장애 처리 및 복구

| 장애 유형 | Error Code | 처리 방식 |
| --- | --- | --- |
| Timeout | timeout | 마지막 정상값 보존 |
| Authentication | auth | 마지막 정상값 보존 |
| Rate Limit | rate_limit | 마지막 정상값 보존 |
| Offline | offline | 마지막 정상값 보존 |
| Schema Break | schema_error | 마지막 정상값 보존 |

장애 발생 시 Stale 상태와 오류 원인을 표시합니다.

정상 데이터 복구 시 Fresh 상태로 전환하며
오류 코드를 none으로 초기화합니다.

## 9. 공식 검증 자료

- Public Contract: 2.0.0
- Fixture Contract: 1.1.0
- JSON Schema: Draft 2020-12

공식 제공 자료는 assets 디렉터리에 보관합니다.

공식 Fixture 파일 9종의 스키마 검증을 수행합니다.

## 10. 자동 검증 결과

2026-12-10 로컬 검증 기준:

| 검증 항목 | 결과 |
| --- | --- |
| 자체 데이터 검증 | 19/19 PASS |
| 공식 스키마 기반 검증 | 25/25 PASS |
| 전체 자동 검증 | 44/44 PASS |
| 검증 실패 | 0 |
| npm audit 취약점 | 0 |

위 결과는 프로젝트 자체 검증 결과이며
공식 과제 평가 점수를 의미하지 않습니다.

## 11. 보안 정책

- API 비밀키가 필요 없는 공개 데이터 원천 사용
- 환경변수 및 개인키 파일 Git 추적 제외
- node_modules Git 추적 제외
- 실제 개인정보를 수집하거나 저장하지 않음
- 현재 소스코드 비밀키 패턴 검사
- 전체 Git 커밋 이력 비밀키 패턴 검사

2026-12-10 검사 결과:

- 현재 소스 비밀키 패턴 검출: 0건
- Git 이력 비밀키 패턴 검출: 0건
- npm audit 취약점: 0건

패턴 기반 검사는 모든 종류의 비밀정보 노출을
완전히 보장하지는 않습니다.

## 12. 설치 및 실행

Node.js와 npm이 설치된 환경에서 실행합니다.

```bash
npm ci
npm test
npx --yes http-server . -a 127.0.0.1 -p 8080 -c-1
```

브라우저 접속:

http://127.0.0.1:8080

## 13. 자동 수집

수동 데이터 수집:

```bash
npm run collect
```

전체 자동 검증:

```bash
npm test
```

GitHub Actions는 매시간 17분에 실행되도록 설정되어 있습니다.

데이터 수집, 자동 검증 및 변경된 기록의 Git 저장을 수행합니다.

원격 실행 결과는 공개 배포 이후 확인할 예정입니다.

## 14. 평가자용 재현 절차

1. 대시보드에 접속합니다.
2. LIVE DATA에서 실제 데이터 및 출처를 확인합니다.
3. FIXTURE LAB으로 이동합니다.
4. Fixture 저장 공간을 초기화합니다.
5. NORMAL-D1-A를 실행합니다.
6. NORMAL-D1-B를 실행합니다.
7. 동일 날짜의 저장 기록이 1개인지 확인합니다.
8. 장애 Fixture 5종을 실행합니다.
9. 마지막 정상값이 유지되는지 확인합니다.
10. Stale 상태와 오류 코드를 확인합니다.
11. RECOVER-D2를 실행합니다.
12. Fresh 상태 및 오류 코드 none을 확인합니다.
13. 저장 기록이 2개인지 확인합니다.
14. 변화량이 +15인지 확인합니다.
15. LIVE DATA가 변경되지 않았는지 확인합니다.

## 15. 실제 데이터 과정 기록

| 날짜(KST) | 실제 기록 | 과정 영수증 |
| --- | --- | --- |
| 2026-12-10 | 수집 완료 | 등록 완료 |
| 2026-12-11 | 예정 | 예정 |

서로 다른 실제 KST 날짜의 데이터를 수집합니다.

Fixture의 가상 날짜를 실제 과정 기록으로 제출하지 않습니다.

## 16. AI 활용 내역

ChatGPT를 다음 작업에 활용했습니다.

- 프로젝트 구조 및 UI 설계
- JavaScript 구현 지원
- API 데이터 정규화
- 장애 처리 및 복구 로직 구현
- 저장 계층 및 봉인 기록 보호
- JSON Schema 자동 검증 코드 작성
- GitHub Actions 구성 지원
- 오류 분석 및 수정 지원
- 보안 검사 명령어 작성
- README 및 제출 문서 작성 지원

개발자는 명령어 실행, 실제 데이터 수집,
브라우저 테스트, Git 관리 및 과정 기록 등록을 수행했습니다.

## 17. 프로젝트 구조

```text
supernova-live-monitor/
├── .github/workflows/
│   └── collect.yml
├── assets/
├── data/
│   ├── history.json
│   └── sealed-records.json
├── scripts/
│   ├── collect.mjs
│   ├── verify.mjs
│   └── verify-schema.mjs
├── app.js
├── config.js
├── fixture.js
├── monitor.js
├── storage.js
├── shared-storage.js
├── index.html
├── style.css
├── favicon.svg
├── package.json
├── package-lock.json
└── README.md
```

## 18. 공개 배포 및 제출 정보

- GitHub Repository: 공개 저장소 생성 예정
- GitHub Pages: 배포 예정
- 최종 제출 커밋: 검증 완료 후 확정 예정

---

SUPERNOVA Live Monitor
T04 External Data Monitoring Dashboard

## 공개 서비스 및 배포 검증

- 공개 대시보드: https://ethanshin2004-lgt.github.io/supernova-live-monitor/
- GitHub 저장소: https://github.com/ethanshin2004-lgt/supernova-live-monitor
- GitHub Actions: https://github.com/ethanshin2004-lgt/supernova-live-monitor/actions

### 2026-12-10 검증 결과

| 검증 항목 | 결과 |
|---|---|
| GitHub Pages HTTPS 배포 | PASS |
| 비로그인 시크릿 창 접속 | PASS |
| GitHub Actions 원격 데이터 수집 | PASS |
| 영속 저장 검증 | 19/19 PASS |
| 공식 JSON Schema 기반 검증 | 25/25 PASS |
| 자동 Commit 및 Push | PASS |
| 공개 JSON 동기화 | PASS |
| 브라우저 Console 오류 검사 | PASS |
| Network API 요청 검사 | PASS |
| API 인증 정보 노출 검사 | PASS |
| TIMEOUT 장애 재현 | PASS |
| 재시도 버튼을 통한 장애 복구 | PASS |
| 실제 데이터와 합성 데이터 분리 | PASS |
| 첫째 날 봉인 기록 보존 | PASS |

첫째 날 실제 저장값은 4°C이며, 실시간 조회값과 별도로 보존된다.
둘째 날 실제 데이터 및 과정 영수증은 별도 날짜에 확보한다.


## 심사용 짧은 확인 방법 (T04-C27)

### ① 어디로 가나요?

https://ethanshin2004-lgt.github.io/supernova-live-monitor/

### ② 무엇을 하나요? (3단계)

1. 새 시크릿 창에서 LIVE DATA 화면을 연다.
2. 데이터 조회 버튼을 누르고 일별 저장 기록을 확인한다.
3. FIXTURE LAB에서 정상 데이터, 장애, 재시도 순서로 재생한다.

### ③ 무엇이 보이면 통과인가요?

- 실제 값, 단위, 출처, 원천 시각, 조회 시각, 기준 시간대 표시
- 같은 날짜의 일별 기록 중복 없음
- 장애 발생 후 마지막 정상값 유지
- 재시도 성공 후 fresh / none 표시
- 실제 데이터와 합성 데이터 분리

### ④ 안 될 때 무엇이 보이나요?

- stale 상태 및 해당 오류 코드 표시
- 마지막 정상값 유지
- 다시 시도 버튼 표시
- 정상 데이터가 없는 경우 데이터 없음 표시


## AI 활용 및 학생 직접 판단 (T04-C28)

### ① AI에게 맡긴 일

- 대시보드 구조 및 UI 설계 지원
- JavaScript 코드 작성 및 오류 수정 지원
- 외부 API 정규화 및 장애 복구 로직 구현 지원
- JSON Schema 검증 코드 작성 지원
- GitHub Actions 자동화 구성 지원
- 평가 기준 분석 및 문서 작성 지원

### ② 학생이 직접 판단하고 수행한 일

- 실제 공개 API 응답 및 화면 표시 확인
- PowerShell 명령어 실행과 결과 확인
- 공식 Fixture 장애 및 복구 테스트 수행
- 시크릿 창에서 공개 서비스 접근 검증
- 개발자 도구를 통한 네트워크 및 콘솔 검사
- 실제 과정 영수증 등록
- GitHub 저장소 및 공개 서비스 배포
- 검증 결과와 증빙 화면 확인

### ③ AI 제안을 따르지 않은 일

AI가 제안한 내용을 실제 실행 결과와 비교하고,
오류가 발생하거나 예상 결과와 다를 때 추가 검증 및
수정 과정을 거쳐 적용하였다.

