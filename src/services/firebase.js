/**
 * Firebase 연결 (냉장고ON)
 *
 * 설정값은 환경 변수에서만 읽습니다. (코드에 직접 적지 않음)
 *   - 로컬: 프로젝트 폴더의 .env 파일
 *   - 배포: Netlify > Site configuration > Environment variables
 *
 * 참고: Firebase 웹 설정값(apiKey 등)은 비밀번호가 아니라 "어느 프로젝트인지" 알려 주는 공개 식별자입니다.
 * 데이터 보호는 Firestore 보안 규칙(firestore.rules)으로 합니다.
 *
 * Firebase 라이브러리는 크기가 커서, 설정이 되어 있을 때만 필요한 순간에 불러옵니다.
 */

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || undefined,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || undefined
};

/** 필수 설정값 4개가 모두 있는지 */
export const isFirebaseConfigured = Boolean(config.apiKey && config.authDomain && config.projectId && config.appId);

let firebasePromise = null;

/**
 * Firebase 앱·로그인·데이터베이스를 준비해서 돌려줍니다.
 * @returns {Promise<{auth, db, authMod, fsMod}>}
 */
export function getFirebase() {
  if (!isFirebaseConfigured) {
    return Promise.reject(new Error('Firebase 설정값이 없습니다. 설정 안내서(FIREBASE_SETUP.md)를 확인해 주세요.'));
  }
  if (!firebasePromise) {
    firebasePromise = (async () => {
      const [{ initializeApp }, authMod, fsMod] = await Promise.all([
        import('firebase/app'),
        import('firebase/auth'),
        import('firebase/firestore')
      ]);
      const app = initializeApp(config);
      const auth = authMod.getAuth(app);
      auth.languageCode = 'ko';

      // 오프라인에서도 동작하도록 기기에 캐시 (여러 탭을 열어도 안전하게)
      let db;
      try {
        db = fsMod.initializeFirestore(app, {
          localCache: fsMod.persistentLocalCache({ tabManager: fsMod.persistentMultipleTabManager() })
        });
      } catch (e) {
        console.warn('[Firebase] 오프라인 캐시를 켤 수 없어 기본 설정으로 사용합니다:', e);
        db = fsMod.getFirestore(app);
      }
      return { app, auth, db, authMod, fsMod };
    })().catch(err => {
      firebasePromise = null;
      throw err;
    });
  }
  return firebasePromise;
}
