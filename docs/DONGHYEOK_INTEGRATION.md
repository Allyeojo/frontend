# 동혁 담당 기능 통합 결과 (2026-12-01)

## 기준과 브랜치
공동 저장소: https://lab.ssafy.com/suduck5693/final.git
기준 커밋: 8d208a5 (수연님 화면 포함). 공용 브랜치: master. 작업 브랜치: donghyeok.
원래 개인 frontend에서 완성한 회원/JWT/여행방 로직을 기능 단위로 이식했다.
다른 저장소 전체를 merge하거나 수연님 프로젝트를 덮어쓰지 않았다.
원격 최신 재조회는 환경의 네트워크 제한으로 불가하여, 사용자가 클론한 로컬 상태를 기준으로 작업했다.

## 유지한 수연님 작업
- assets/base.css, assets/main.css, assets/motion.css 및 메인 사진/지역 예시 데이터.
- TravelHomeView, PlannerView, QnaView, usePlanner, 일정 지도/시간표/순서 변경/저장 UI.
- 공통 BaseButton/BaseInput/BaseModal 등.
- 기존 Google 지도 컴포넌트와 카드 형태/색상/여백.
- 기존 /vote 경로의 예시 모임 결과/확정 기능.
- 기존 public 이미지/JSON, backend/.gitkeep.

## 오늘 담당 기능
| ID | 구현/연결 |
|---|---|
| F101 | 수연님 탐색 화면에서 Spring /api/attractions 지역 조회, 페이지·총개수·지도와 카드 연결 |
| F102·103 | 7개 유형, 전체 복귀, 빈 결과·오류 구분·재시도·이전 응답 취소 |
| F107 | 가입, 내 정보 조회/수정/탈퇴 |
| F108 | 기존 JWT 로그인/갱신/로그아웃, 보호 경로, 비밀번호 변경·찾기·재설정 |
| 추가03 | 여행방 생성·초대 코드 참여·목록·상세·참여자 |
| 추가06 | 기존 디자인의 관광지 카드에서 후보 제안·이유·목록·권한별 삭제 |
| 추가08 | 후보별 투표/취소·내 투표 상태·집계·요청 중 잠금 |

회원/관광지는 기존 Spring 계약을 호출한다. 여행방/후보/투표는 명시적인 개발 Mock과 실제 HTTP 어댑터를 분리했다.
배포 빌드에서 Mock은 비활성화된다. 회원/관광지를 몰래 가짜 성공으로 대체하지 않는다.

## 수연님 화면 연결
- 헤더에서 로그인/가입/마이페이지/로그아웃 및 /trips 진입.
- /trips/:id → /explore?tripId=id → /propose → 같은 방 후보/투표.
- /trips/:id → /vote?tripId=id: 해당 방의 후보 이름·득표 수·역할을 기존 결과 UI로 변환.
- 기존 /vote(쿼리 없음)는 수연님 예시 모임 화면 유지.
- 개발 Mock에서는 기존 결과 UI의 최다 득표/동률 후보 방장 확정을 같은 방 저장소에 반영하고 이후 후보·투표 변경을 막는다.
- 실제 서버의 확정 API는 오늘 계약에 없으므로 임의 경로를 호출하지 않는다. 실제 모드에서는 연결 준비 오류를 명시한다.
- 결과 확정 Mock 확장은 통합 동작을 위한 로컬 계약이며, 실제 서버의 확정 DTO/정책은 팀 합의가 필요하다.

## API/디자인 충돌 해결
1. 수연님 credentials:include는 쿠키 포함 옵션이며 인증 구현 완료의 의미가 아니었다. 실제 HTTP 모드의 travelApi를 공통 JWT 클라이언트로 연결해 Bearer/credentials:omit 사용. 갱신은 기존 인증 클라이언트에 위임해 회전 경합을 피한다.
2. 기존 Spring 응답(id/title/address/imageUrl/latitude/longitude/areaCode/contentTypeId)을 수연님 카드 모델(id/name/image/lat/lng/category)로 변환. DTO를 백엔드에서 임의 변경하지 않았다.
3. 기존 gyeongju/seongsu 링크는 areaCode 35/1로 매핑. Spring은 광역 지역만 지원하므로 시·군 조회 기능이 있는 것처럼 표시하지 않는다.
4. 본래 /catalog,/plans,/rooms,/questions,/recommendations 계약은 기존 Spring에 없다. 이 화면들은 기본 예시 모드이며 명확히 표시한다. 이를 기존 /api/attractions나 /api/trips와 동일한 API로 취급하지 않는다.
5. 일정 추천의 기존 예시는 경주/성수만 지원한다. 미지원 실제 지역을 다른 예시 지역으로 조용히 바꾸지 않도록 탐색의 연결을 구분했다. 확정된 실제 방 후보 → 실제 일정 추천/저장은 후속 통합이다.
6. 기존 데모 추천의 최대 3곳/이동 각 15분은 수연님 원래 데모 동작이다. 새 여행방 인원/후보 개수에 상한을 추가하지 않았다. 최종 알고리즘·다일 일정 계약 확정 시 데모를 대체해야 한다.
7. 새 회원/여행방 스타일은 day1.css와 .day1-scope에서 기존 디자인 토큰을 사용한다. 이전 개인 프로젝트의 전역 디자인 CSS를 가져오지 않았다.
8. PNG는 이메일 로그인/6자리 코드 예시였지만 기존 서버의 username 로그인과 길이 미정 코드 계약을 보존했다.

## 실행 모드
- npm run dev: 기본. Spring 회원/관광지 API, 개발 여행방 Mock. 기존 일정/QnA 화면은 VITE_API_BASE_URL이 비어 있으면 예시 모드.
- npm run dev:preview: 관광지 탐색까지 예시 데이터로 확인. 회원은 여전히 Spring 필요. 예시임을 표시.
- npm run dev:mock: 여행방 Mock 명시 실행.
- npm run build: 실제 API 모드 배포 빌드.
- npm run check: 포맷 + 단위 테스트 + 빌드.
- npm run test:e2e: 독립 계약 fixture와 여행방 Mock + 수연님 기존 예시 화면의 브라우저 검증.

Vite 개발 proxy 기본값은 http://127.0.0.1:8080. API_PROXY_TARGET으로 변경.
VITE_SPRING_API_ORIGIN은 기존 회원/관광지 API용 origin만 지정 (일반 로컬에서는 빈 값).
VITE_API_BASE_URL은 수연님 후속 API용 /api까지 포함한 base. 둘을 혼동하지 않는다.
키·DB 비밀번호·JWT 서명키를 VITE_ 환경변수에 넣지 않는다. Google 지도 키는 별도 제한이 필요한 공개 브라우저 키이며 기존 설정을 유지한다.

## 검증 상태
- 단위 테스트 21개 통과: 인증/회전/경합/오류, 권한/중복/저장, 결과 확정, 지역·유형/관광지 모델 변환, 컴포넌트 import.
- 포맷 검사 통과, 배포 빌드 통과.
- 통합 기능 브라우저 시나리오 21개 통과: 사용자가 실행한 결과와 test-results/browser-results.json의 checks 21개, errors 빈 배열을 확인했다. 일정 순서 변경/저장/다시 열기와 QnA 생성/조회/저장도 포함한다.
- 브라우저 테스트의 회원/관광지 응답은 HTTP 계약 fixture이므로 실제 Spring·TourAPI 통과를 의미하지 않는다.
- 통합 당시 PC 로그인/여행방/탐색/결과/일정 및 모바일 여행방 캡처를 검토했다. 실제 서버 호출과 Google 지도/CDN은 별도 검증이 필요하다.
- 수연님 메인/스타일/사진/일정/QnA 소스를 덮어쓰지 않았으며, 운영 배포나 master 병합은 하지 않았다.

## 변경 파일 묶음
- 신규 api/, mocks/, config/, utils/, stores/auth.js, stores/proposal.js
- 신규 회원/인증/여행방/제안 views와 PageHero/RequestState/PageControls, day1.css
- 기존 ExploreView와 카드/필터/지도 응답 처리, 결과 VoteView 연결
- services/attractionAdapter.js, tripResults.js 및 travelApi JWT 적용
- router, App, header, Vite proxy, 개발 모드/검증 명령
- tests/ 및 이 보고서. 삭제된 원본 파일 없음.

## 다음 단계
1. 스타일 정리 후 브라우저 재검증 및 실서버 JWT/관광정보 연결 확인.
2. 공동 backend를 기존 Spring 코드/운영 DB 설정과 합의해 구성 (이번 작업에서 backend/.gitkeep 변경 없음).
3. 방/후보/투표/확정 실제 서버 구현 및 API 계약 고정.
4. 확정 장소를 일정/저장으로 연결하고 demoTravel을 실제 기능으로 교체.
5. 결과 확인 후 donghyeok push → master 대상 Merge Request. 이번에는 push/merge를 자동 실행하지 않는다.

## 화면 스타일 정리 (2026-12-02)
- 새 여행방/회원 및 탐색 화면의 제목을 기존 PageSection과 같은 크기·굵기·자간·상단 여백으로 맞췄다. 회색 제목 배경과 탐색 제목의 하늘색 밑줄은 제거했다.
- 로그인/가입/비밀번호 찾기·재설정은 같은 최대 너비로 중앙 정렬하고 주요 제출 버튼을 폼 너비로 맞췄다. 마이페이지 내부 폼과 모달에는 이 배치를 적용하지 않는다.
- 모바일 헤더는 메뉴 3열 2행, 태블릿은 6열로 정리했다. 모든 메뉴를 그대로 노출하며 기존 링크/인증 동작을 유지한다.
- 수연님 기본 색상/공통 버튼·입력창·카드 및 기존 일정/QnA 화면을 유지했다.
- 수정 후 포맷 검사·단위 테스트 21개·배포 빌드 통과. 이 실행 환경에서 Edge가 파이프 오류로 종료되어 변경 후 E2E 및 새 캡처 확인은 완료하지 못했다. 앞선 21개 E2E 통과는 스타일 수정 전 결과다.
