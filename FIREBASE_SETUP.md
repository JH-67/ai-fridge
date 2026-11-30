# Firebase 연결 안내서 (냉장고ON 로그인·동기화·가족 공유)

이 안내서를 따라 하면 앱의 **마이페이지 > 계정**에서 로그인할 수 있게 됩니다.
처음 한 번만 하면 되고, 15~20분쯤 걸려요. 비용은 무료 요금제(Spark)로 충분합니다.

---

## 1단계. Firebase 프로젝트 만들기

1. https://console.firebase.google.com 에 구글 계정으로 들어갑니다.
2. **프로젝트 만들기**(또는 "Firebase 프로젝트 시작하기")를 누릅니다.
3. 프로젝트 이름: `fridgeon` (원하는 이름 아무거나)
4. Google 애널리틱스는 **사용 안 함**으로 두어도 됩니다.
5. **프로젝트 만들기** → 완료될 때까지 기다립니다.

## 2단계. 웹 앱 등록하고 설정값 복사하기

1. 프로젝트 첫 화면에서 **`</>` (웹)** 아이콘을 누릅니다.
2. 앱 닉네임: `fridgeon-web` → **Firebase Hosting은 체크하지 않음** → **앱 등록**
3. 화면에 나오는 `firebaseConfig = { ... }` 안의 값을 메모장에 복사해 둡니다.

```
apiKey: "AIza...",
authDomain: "fridgeon-xxxx.firebaseapp.com",
projectId: "fridgeon-xxxx",
storageBucket: "...",
messagingSenderId: "...",
appId: "1:...:web:..."
```

> 이 값들은 비밀번호가 아니라 "어느 프로젝트인지" 알려 주는 공개 식별자예요.
> 데이터는 4단계의 보안 규칙으로 보호됩니다. 그래도 코드에 직접 쓰지 않고 환경 변수로 관리합니다.

## 3단계. 로그인 방법 켜기

1. 왼쪽 메뉴 **빌드 > Authentication** → **시작하기**
2. **로그인 방법** 탭에서
   - **이메일/비밀번호** → 사용 설정 → 저장
   - **Google** → 사용 설정 → 프로젝트 지원 이메일 선택 → 저장
3. 같은 Authentication 화면 위쪽 탭 중 **설정**(Settings) → 설정 화면 **왼쪽 작은 목록**에서 **승인된 도메인**(Authorized domains) → **도메인 추가**
   - 위쪽 탭이 안 보이면 Authentication 첫 화면의 **시작하기**를 아직 안 누른 거예요.
   - Netlify 사이트 주소를 추가합니다. 예: `my-fridgeon.netlify.app` (https://, 끝의 / 없이)
   - 내 컴퓨터에서도 Google 로그인을 시험하려면 `localhost`도 추가하세요.
     (2025년 4월 28일 이후 만든 프로젝트는 `localhost`가 기본으로 들어 있지 않아요.)
   - 이 목록은 **Google 로그인**에 필요해요. 이메일/비밀번호 로그인은 이 설정 없이도 됩니다.

## 4단계. Firestore 데이터베이스 만들고 보안 규칙 넣기

1. 왼쪽 메뉴 **빌드 > Firestore Database** → **데이터베이스 만들기**
2. 위치: **asia-northeast3 (서울)** 추천 → 다음
3. **프로덕션 모드로 시작** 선택 → 만들기
4. 만들어지면 위쪽 **규칙** 탭으로 갑니다.
5. 프로젝트 폴더의 **`firestore.rules`** 파일 내용을 전부 복사해서, 규칙 편집기 내용을 지우고 붙여 넣습니다.
6. **게시**를 누릅니다.

> 규칙을 게시하지 않으면 로그인은 되지만 "권한이 없어요" 오류가 나고 데이터가 저장되지 않아요.

## 5단계. 설정값을 앱에 넣기

### (1) 내 컴퓨터에서 실행할 때
프로젝트 폴더에 `.env` 파일을 만들고(`.env.example`을 복사해서 이름만 바꿔도 됨) 2단계 값을 넣습니다.

```
VITE_FIREBASE_API_KEY=AIza...
VITE_FIREBASE_AUTH_DOMAIN=fridgeon-xxxx.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=fridgeon-xxxx
VITE_FIREBASE_APP_ID=1:...:web:...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
```

`.env` 파일은 GitHub에 올라가지 않아요(.gitignore에 등록됨). 저장 후 `start.bat`을 다시 실행하세요.

### (2) Netlify 배포 사이트
1. Netlify > 사이트 선택 > **Site configuration > Environment variables**
2. 위의 `VITE_FIREBASE_...` 6개를 같은 이름·같은 값으로 추가합니다.
3. **Deploys > Trigger deploy > Deploy site** 로 다시 배포합니다.
   (`VITE_`로 시작하는 값은 빌드할 때 앱에 들어가므로, 값을 바꾸면 꼭 다시 배포해야 해요.)

## 6단계. 확인하기

1. 앱 > **마이페이지 > 계정**에 로그인 화면이 보이면 연결 성공이에요.
   ("Firebase를 연결해야 해요"라는 문구가 그대로면 5단계 값을 다시 확인하세요.)
2. 이메일로 회원가입하거나 Google로 로그인합니다.
3. 처음 로그인하면 "이 기기의 냉장고와 식재료를 계정에 올릴까요?"라고 물어봐요.
   - **확인**: 지금 데이터를 계정에 저장 (다른 기기에서도 보임)
   - **취소**: 빈 냉장고로 시작 (이 기기 데이터는 로그아웃하면 다시 보임)
4. 다른 폰/PC에서 같은 계정으로 로그인하면 같은 냉장고가 보여요.
5. 가족 공유: **마이페이지 > 가족과 냉장고 함께 쓰기**에서 초대 코드를 만들어 가족에게 알려 주고,
   가족은 자기 계정으로 로그인한 뒤 같은 곳에 코드를 입력하면 됩니다.

---

## 7단계. 앱이 닫혀 있어도 알림 받기 (매일 오전 9시 푸시)

로그인한 사용자가 **마이페이지 > 소비기한 알림 > 앱이 닫혀 있어도 알림 받기**를 켜면,
매일 오전 9시(한국 시간)에 Netlify 서버 함수가 냉장고를 확인해서 푸시 알림을 보냅니다.
키 2가지를 만들어 Netlify에 넣어야 해요.

### (1) 웹 푸시 키 (공개값)
1. Firebase 콘솔 > **톱니바퀴 > 프로젝트 설정** > **클라우드 메시징**(Cloud Messaging) 탭
2. 아래쪽 **웹 구성**(Web configuration) > **웹 푸시 인증서** > **키 쌍 생성**(Generate key pair)
3. 생긴 긴 키(키 쌍)를 복사해서 Netlify 환경 변수에 추가:
   - 이름: `VITE_FIREBASE_VAPID_KEY` / 값: 복사한 키 / **Contains secret values 체크 안 함**
   - 내 컴퓨터에서 쓰려면 `.env`에도 같은 줄 추가

### (2) 서비스 계정 키 (비밀값 — 절대 공개 금지)
1. Firebase 콘솔 > **프로젝트 설정** > **서비스 계정**(Service accounts) 탭
2. **새 비공개 키 생성**(Generate new private key) → JSON 파일이 다운로드됩니다.
   > ⚠️ 이 파일은 계정 전체를 다룰 수 있는 열쇠예요. **GitHub, 채팅, 메신저에 절대 올리지 마세요.**
3. 파일을 메모장으로 열어 두 값을 Netlify 환경 변수에 넣습니다. 둘 다 **Contains secret values 체크 ✅**
   - `FIREBASE_CLIENT_EMAIL` ← `"client_email"` 의 값 (예: `firebase-adminsdk-xxxx@fridgeon-aca1f.iam.gserviceaccount.com`)
   - `FIREBASE_PRIVATE_KEY` ← `"private_key"` 의 값 전체
     (`-----BEGIN PRIVATE KEY-----` 부터 `-----END PRIVATE KEY-----\n` 까지, 앞뒤 따옴표 `"` 는 빼고)
4. 다 넣었으면 다운로드한 JSON 파일은 지우거나 안전한 곳에 보관하세요.

### (3) 보안 규칙 다시 게시
`firestore.rules`에 기기 등록 정보(`pushTokens`) 규칙이 추가되었어요.
Firestore > **규칙** 탭에 파일 내용을 다시 붙여 넣고 **게시**하세요.

### (4) 다시 배포하고 확인
1. Netlify에서 다시 배포 (코드를 새로 올리면 자동)
2. 배포된 사이트에서 로그인 → 마이페이지 → **앱이 닫혀 있어도 알림 받기** 켜기
3. **서버 푸시 시험** → 휴대폰/PC에 "[냉장고ON] 서버 푸시 시험" 알림이 오면 성공
4. Netlify > **Functions** 화면에 `push-reminders`가 **Scheduled**로 보이면 매일 9시에 자동 실행돼요.

| 화면에 나오는 말 | 해결 방법 |
|---|---|
| 서버 푸시 설정이 아직 안 됐어요 | (2)의 `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` 확인 후 다시 배포 |
| 아직 설정되지 않았어요 (7단계) | (1)의 `VITE_FIREBASE_VAPID_KEY` 추가 후 다시 배포 |
| 알림 권한이 허용되지 않았어요 | 브라우저/휴대폰 설정에서 이 사이트 알림 허용 |
| 이 브라우저는 푸시를 지원하지 않아요 | 아이폰은 사파리 "홈 화면에 추가"로 설치한 앱에서 켜기 |

---

## 자주 생기는 문제

| 화면에 나오는 말 | 해결 방법 |
|---|---|
| 이 사이트 주소가 Firebase에 등록되지 않았어요 | 3단계-3 승인된 도메인에 Netlify 주소 추가 |
| 이 로그인 방식이 꺼져 있어요 | 3단계-2에서 이메일/비밀번호, Google 사용 설정 |
| 권한이 없어요 | 4단계 보안 규칙을 붙여 넣고 **게시**했는지 확인 |
| 브라우저가 로그인 창을 막았어요 | 팝업 허용, 또는 이메일로 로그인 |
| 홈 화면 앱에서 구글 로그인이 안 돼요 | 아이폰 홈 화면 앱에서는 구글 로그인 창이 열리지 않을 수 있어요. 이메일 로그인을 쓰거나, 사파리에서 먼저 로그인하세요. |
