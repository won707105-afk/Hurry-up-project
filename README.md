# 허리UP! — GitHub Pages 정적 배포 가이드

정면·측면 사진 기반 MediaPipe 자세 분석, Firebase Authentication & Cloud Firestore 데이터 저장, **Firebase AI Logic(App Check)** 기반 측면 기준점 AI 추정, 국민체력100/설문 체력 평가 및 2주 운동 프로그램 기능을 제공하는 **허리UP!** 웹앱입니다.

별도의 외부 웹 호스팅 서버(Vercel, Cloud Run, Netlify 등) 없이 **GitHub Actions + GitHub Pages만으로 자동 빌드 및 배포**되도록 구성되어 있습니다.

---

## 1. GitHub Pages 아키텍처

- **정적 웹앱 빌드**: Vite 8 + React 19 + TypeScript + Tailwind CSS v4 (`npm run build` → `dist/`)
- **자동 배포 파이프라인**: `.github/workflows/deploy.yml` (`main` 브랜치 push 시 자동 실행)
- **하위 경로(`/<repo-name>/`) 호환**:
  - GitHub Actions의 `actions/configure-pages` 출력값을 `VITE_BASE_PATH`로 주입하여 CSS/JS/이미지/PWA 매니페스트/아이콘이 저장소 하위 경로에서도 정상 로드됩니다.
  - 빌드 시 `dist/index.html`을 `dist/404.html`로 함께 생성해 새로고침·직접 URL 접근 시 404 오류를 방지합니다.
- **카메라 & MediaPipe**: GitHub Pages가 기본 제공하는 HTTPS 환경에서 브라우저 `getUserMedia`와 MediaPipe WASM/모델(`jsdelivr`, `storage.googleapis.com`)이 클라이언트에서 직접 실행됩니다.
- **Firebase & Gemini 연동 (백엔드 서버 불필요)**:
  - **인증/데이터**: 기존 Firebase 프로젝트(`turnkey-particle-s5gvv` / `ai-studio-upai-01fd7d25-55bb-4776-81c8-63bcbc63eab9`)의 Firebase Authentication 및 Firestore를 그대로 사용합니다.
  - **Gemini AI 연동**: 정적 빌드에서는 프런트엔드에 Gemini API 키를 노출하지 않고 **Firebase AI Logic(`firebase/ai`) + Firebase App Check(`ReCaptchaV3Provider`)**를 통해 호출합니다. *(로컬 개발 `npm run dev`에서는 `server.ts`의 `/api/posture/estimate-side-markers` 사용 가능)*

---

## 2. GitHub 업로드 및 Pages 배포 방법

### 1) GitHub 저장소 업로드
```bash
git init
git add .
git status   # .env, dist/, dev-dist/, node_modules/ 가 제외되었는지 확인
git commit -m "chore: configure GitHub Pages deployment"
git branch -M main
git remote add origin https://github.com/<GitHub사용자명>/<저장소명>.git
git push -u origin main
```

### 2) GitHub 저장소 Pages 활성화
1. GitHub 저장소 → **Settings → Pages** 이동
2. **Build and deployment → Source**를 **`GitHub Actions`**로 선택
3. `main` 브랜치에 push되면 `.github/workflows/deploy.yml`이 자동으로 실행되어 배포됩니다.
4. 예상 배포 URL: `https://<GitHub사용자명>.github.io/<저장소명>/`

---

## 3. Firebase 및 Gemini 필수 설정 (사용자 직접 설정)

### 1) Firebase Authentication 승인된 도메인 추가 (필수)
- Firebase Console → **Authentication → Settings → Authorized domains**
- `Add domain` 클릭 후 **`<GitHub사용자명>.github.io`** 추가 (이 설정이 없으면 Google 로그인 팝업이 차단됩니다.)

### 2) Firestore 보안 규칙 유지 확인
- `firestore.rules`가 이미 로그인 사용자 본인 데이터(`request.auth.uid == userId`)만 허용하도록 구성되어 있습니다.
- 기존 데이터베이스 및 저장된 사용자 데이터는 변경되지 않습니다.

### 3) Gemini AI 연동을 위한 Firebase AI Logic + App Check 설정 (필수)
GitHub Pages에는 Node 서버가 없으므로 Gemini 비밀 키를 프런트엔드나 GitHub Secrets에 넣으면 브라우저 번들에 노출됩니다. 대신 아래 순서대로 Firebase 설정을 진행하세요:
1. Firebase Console → **Build → AI Logic (Vertex AI / Gemini Developer API in Firebase)** 활성화
2. Google Cloud / reCAPTCHA Admin에서 **reCAPTCHA v3 사이트 키** 발급 (도메인에 `<GitHub사용자명>.github.io` 및 `localhost` 등록)
3. Firebase Console → **Build → App Check**에서 웹 앱 등록 후 발급받은 reCAPTCHA v3 연결
4. GitHub 저장소 → **Settings → Secrets and variables → Actions → Variables** 탭에 공개 변수 추가:
   - `VITE_FIREBASE_APP_CHECK_SITE_KEY`: 발급받은 reCAPTCHA v3 **공개 사이트 키**
   - *(선택)* `VITE_FIREBASE_AI_MODEL`: 기본값 `gemini-2.5-flash`

> **주의**: `GEMINI_API_KEY`는 절대 GitHub Actions 프런트엔드 빌드 변수(`VITE_*`)나 코드에 넣지 마세요.

---

## 4. 로컬 개발 실행

```bash
npm install
npm run lint     # TypeScript 검사
npm run build    # dist/ 및 dist/404.html 생성
npm run dev      # 로컬 개발 서버 실행 (http://localhost:3000)
```
