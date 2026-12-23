# 알려줘 프론트엔드

여행지 조회·일정·여행방·투표는 Spring API를 사용합니다. 개발 서버는 기본적으로 `/api` 요청을 8080 포트로 전달합니다. 인증은 서버 세션을 사용합니다. 서버 및 외부 API 설정은 [프로젝트 실행 안내](../README.md)를 참고하세요.

Vue 3, Vite, Vue Router, Pinia를 사용하는 JavaScript 프로젝트입니다.

## 기능별 화면

현재 프론트엔드를 빌드한 뒤 Chrome에서 Spring API와 연결해 확인했습니다. 회원·여행방·일정·질문은 임시 H2 데이터베이스에 저장했습니다. 여행방 시연에는 서로 다른 브라우저 세션 두 개를 사용했고, 캡처에서 계정 이메일과 초대 코드는 가렸습니다.

### 홈과 여행지 탐색

홈(`/`)에서 지역을 고르면 해당 지역의 여행지 카드가 표시됩니다. 탐색(`/explore`)에서는 검색 결과를 이름순으로 정렬하고 장소를 눌러 상세 정보와 지도 위치를 확인했습니다. **여행 후보에 담기**를 누르면 지도 아래 후보 수가 1/6으로 바뀝니다.

![여행지 검색과 지역별 여행지 카드를 보여 주는 홈](docs/screenshots/home.png)

![선택한 장소의 상세 정보, 지도 위치와 여행 후보 한 곳](docs/screenshots/explore.png)

### 개인 일정 저장과 다시 열기

**일정 추천**(`/planner`)에서 경주를 선택하고 장소 두 곳을 담았습니다. **일정 저장**에서 ‘경주 하루 여행’이라는 이름으로 저장한 뒤 페이지를 새로고침했습니다. **저장한 일정**에서 같은 이름을 열어 방문 경로와 시간표를 확인했습니다.

![저장한 경주 일정의 두 방문지와 시간표](docs/screenshots/planner.png)

### 여행방 초대와 후보 투표

방장은 **내 여행방 → 방 만들기**에서 경북과 여행 날짜를 정했습니다. 다른 계정은 **코드로 참여**에서 방장의 초대 코드를 입력했습니다. 방에서 **장소 제안하기**를 눌러 탐색한 장소 두 곳과 제안 이유를 등록했습니다.

![여행방에서 확인한 참여자 두 명, 후보 두 곳과 제안 이유](docs/screenshots/room.png)

각자 다른 후보에 한 표씩 투표한 뒤 **투표 결과 보기**를 열었습니다. 방장 화면에 두 후보의 득표수와 공동 1위 안내가 표시됩니다.

![두 후보가 각각 한 표를 얻은 투표 결과](docs/screenshots/vote.png)

### 방문지 확정과 공유 시간표

방장이 여행방에서 **후보 전체를 방문지로 확정**하고 **동선 추천**을 누르면 방문 순서, 이동 시간, 장소별 도착·출발 시각을 확인할 수 있습니다. 아래 예시는 예상 종료가 활동 시간을 75분 초과한 경우입니다. **시간표 저장** 후 참여자 브라우저에서 여행방을 새로고침해 ‘경북 주말 코스’가 열리는 것을 확인했습니다.

![두 방문지의 이동·체류 시간과 활동 시간 초과 안내가 표시된 공유 시간표](docs/screenshots/schedule.png)

### 계정과 여행 커뮤니티

**로그인/회원가입**(`/account`)에서 가입한 뒤 복구 코드 보관을 확인하고 로그인했습니다. 내 계정에서 이름을 바꾸면 저장 결과가 표시됩니다.

![내 계정에서 이름을 수정한 뒤 표시된 저장 결과](docs/screenshots/account.png)

**커뮤니티 → 글 쓰기**에서 말머리와 지역을 골라 글을 등록할 수 있습니다. 다른 여행자는 댓글과 한 단계 답글을 달고, 질문 작성자는 댓글을 채택할 수 있습니다. **내가 쓴 글**과 **댓글 단 글**은 같은 커뮤니티 목록에서 확인합니다.

## 로컬 개발

Node.js 22.18 이상인 22.x 또는 24.12 이상에서 실행합니다.

```sh
npm ci
npm run dev
```

터미널에 표시된 주소를 브라우저에서 엽니다. 서버는 실행한 터미널에서 Ctrl+C로 종료합니다.

## 화면 추가

1. `src/views`에 Vue 파일을 만들고 `src/components/layout/PageSection.vue`의 `title`과 기본 슬롯으로 화면을 구성합니다.
2. `src/router/index.js`에 경로와 `meta.title`을 등록합니다. 주 메뉴에 노출할 화면은 `src/components/layout/AppHeader.vue`에 링크를 추가합니다.
3. 공통 스타일은 `src/assets/base.css`의 CSS 변수를 사용합니다. Vue 파일의 블록은 `template`, `script`, `style` 순서로 작성합니다.

## 공통 컴포넌트

`src/components/common`에서 필요한 컴포넌트를 가져옵니다.

| 컴포넌트 | 사용법 |
| --- | --- |
| BaseButton | 기본 슬롯에 버튼명을 넣습니다. `variant="secondary"`로 보조 스타일을 적용합니다. |
| BaseModal | `v-model`로 열림 상태를 제어하고 `title`과 본문 슬롯을 전달합니다. |
| BaseAlert | 기본 슬롯에 알림을 넣습니다. 긴급한 오류는 `variant="error"`로 표시합니다. |
| BaseInput | `v-model`과 `label`을 전달합니다. `type`, `required`, `autocomplete` 등은 입력 요소에 적용됩니다. |
| LoadingSpinner | 로딩 중일 때 렌더링합니다. `label`로 보조 기술에 전달할 문구를 지정합니다. |

## 반응형 화면

페이지 폭과 좌우 여백, 섹션 간격, 페이지 제목 크기, 터치 영역의 공통 값은 `src/assets/base.css`에서 관리합니다. 새 화면은 `PageSection`을 사용하면 같은 제목과 여백이 적용됩니다. 홈 팔레트는 화면 폭 600px 이하에서 한 열로 전환합니다.

## 검증

- `npm run check`로 소스 포맷 검사와 배포 빌드를 실행합니다.
- `npm run format`으로 소스 포맷을 정리합니다.
- `npm run preview`로 빌드된 결과를 로컬에서 확인합니다.

## Google Maps 설정

탐색과 일정 화면은 같은 Google Maps JavaScript API 키를 사용합니다. 키가 비어 있거나 SDK 로드에 실패하면 탐색 화면에서는 선택한 장소, 일정 화면에서는 첫 방문지를 Google 지도 임베드로 표시합니다. 일정의 전체 방문 위치는 개략도에서도 확인할 수 있습니다. 일정의 선은 방문 순서를 직선으로 연결합니다.

1. [Google Cloud Console](https://console.cloud.google.com/)에서 프로젝트를 선택하고 결제 계정을 연결합니다.
2. [Maps JavaScript API](https://console.cloud.google.com/apis/library/maps-backend.googleapis.com)를 사용 설정한 뒤 [사용자 인증 정보](https://console.cloud.google.com/apis/credentials)에서 API 키를 만듭니다.
3. 애플리케이션 제한을 **웹사이트**로 설정하고 실제 사용하는 주소를 등록합니다. Vite 기본 포트라면 `http://localhost:5173/*`입니다. 배포 환경에는 실제 HTTPS 도메인을 등록합니다. API 제한에서는 **Maps JavaScript API**를 선택합니다.
4. 프로젝트 루트에 `.env.local`을 만들고 [.env.example](.env.example)의 변수 중 `VITE_GOOGLE_MAPS_API_KEY`에 발급한 키를 입력합니다. 개발 중에는 기본 지도 ID로 마커를 테스트할 수 있습니다.
5. 개발 서버를 재시작하고 `/explore`, `/planner`에서 지도를 확인합니다. 배포 시에는 빌드 환경에 키와 [JavaScript 지도 ID](https://developers.google.com/maps/documentation/javascript/advanced-markers/start)를 각각 `VITE_GOOGLE_MAPS_API_KEY`, `VITE_GOOGLE_MAPS_MAP_ID`로 지정하고 다시 빌드합니다.

## 여행 백엔드 연결

프론트엔드가 기대하는 REST 규격입니다. 실제 서버의 경로나 응답 구조가 다르면 `src/services/travelApi.js`에서 변환합니다. 개발 환경의 `.env.local` 또는 배포 빌드 환경에 아래 변수를 설정합니다. 로컬 서버는 재시작하고 배포 환경은 다시 빌드합니다.

```dotenv
VITE_API_BASE_URL=http://localhost:8080/api
```

기본 경로는 같은 출처의 `/api`입니다.

| 요청 | 본문 | 성공 응답 |
| --- | --- | --- |
| GET /catalog | | `{regions, categories, places}` |
| GET /catalog/options | | `{regions, categories}` |
| GET /catalog/places?ids=p1,p2 | | `{places}` 요청한 순서. 1~100곳이며 없는 ID는 제외 |
| POST /recommendations | `{region, query, previousIds}` | `{ids: ["p1", "p2"]}` 방문 순서. 최초 조회는 previousIds가 빈 배열 |
| GET /plans | | 현재 사용자의 일정 배열 |
| POST /plans, PUT /plans/{id} | `{name, region, start, ids}` | 서버가 저장한 일정 객체 (id 포함) |
| GET /rooms | | 현재 사용자의 모임 배열 |
| PUT /rooms/{id}/confirmation | `{placeId}` | 확정 후 모임 객체. 서버에서 방장 권한과 최신 투표 상태 검사 |
| GET /community/posts | | `{posts, total, page, size}` |
| GET /community/posts/{id} | | `{post, comments}` |
| POST /community/posts, PUT /community/posts/{id} | `{category, region, title, body}` | `{post, comments}` |
| POST /community/posts/{id}/comments | `{body, parentId}` | `{post, comments}` |

ID는 문자열입니다. 목록이 비어 있으면 빈 배열을 반환합니다. 모든 성공 응답은 JSON 본문을 포함합니다. 장소는 소속 지역 ID를 참조하고 일정·추천·투표는 장소 ID를 참조합니다.

```json
{
  "regions": [{"id":"busan","province":"부산광역시","city":"해운대구","label":"해운대"}],
  "categories": ["관광지"],
  "places": [{"id":"p1","region":"busan","name":"해운대해수욕장","category":"관광지","lat":35.1587,"lng":129.1604,"minutes":60,"reason":"바닷가 산책","image":"/images/beach.jpg"}]
}
```

장소의 image는 선택 사항입니다. Google 지도에는 lat/lng를 사용하고 개략도 좌표는 자동 계산합니다. 일정 예시는 `{"id":"s1","name":"바다 산책","region":"busan","start":"10:00","ids":["p1"]}`입니다. 모임 예시는 `{"id":"r1","name":"주말 모임","host":"me","votes":{"p1":2},"confirmed":null}`입니다. 참여자에게는 host를 `other`로, 확정 후에는 confirmed를 장소 ID로 반환합니다. 질문 상세 필드는 id, title, body, date, answer이며 답변 대기는 answer가 null입니다.
