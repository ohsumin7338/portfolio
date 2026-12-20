# 오수민 포트폴리오

**대상과 목적**: 데이터로 문제를 정의하고 결과까지 만든 과정을, 맡은 역할과 공개된 근거와 함께 한 페이지로 보여준다.

공개 소개 페이지(1번 과제)와, 패스키로만 들어가는 비공개 영역(8번 과제)이 한 페이지에 있습니다. 비밀번호는 쓰지 않습니다.

- 인증이 어떻게 동작하는지: [docs/인증구현설명서.md](docs/인증구현설명서.md)
- 요청과 응답 기록: [docs/evidence/local.md](docs/evidence/local.md)
- 배포 방법: [docs/배포순서.md](docs/배포순서.md)

내 컴퓨터에서 열려면 아래를 실행하고 http://localhost:3008 을 엽니다(Node.js 22 이상).

```
npm install
npm run dev
```

| 파일 | 내용 |
|---|---|
| `public/index.html` | 소개 페이지의 글, 디자인, 동작. 색은 맨 위 `:root`에 있음 |
| `public/private.js`, `public/private.css` | 비공개 영역의 화면 |
| `api/`, `server/` | 패스키 등록, 로그인, 로그아웃, 비공개 자료 조회 |
| `tools/setup.mjs`, `tools/verify.mjs` | 계정과 등록 링크 만들기, 인증 자동 검사 |
| `public/assets/` | 공개용으로 줄이고 가린 이미지만 있음 |
| `tools/check.py`, `tools/scan.py` | 브라우저 검사, 개인정보 검사 |
| `docs/검증기록.md` | 검사 방법과 결과, 개편 전후 비교 |

## 고치는 법

- **글**: `public/index.html`에서 문장을 찾아 고칩니다. 분야마다 `<!-- 02 Data Analytics -->` 같은 주석이 있습니다.
- **프로젝트 추가**: 해당 분야의 `<details class="proj">` 하나를 복사해 `id`와 내용을 바꿉니다.
- **이미지**: `public/assets/img/`에 넣고 `<img>`의 `src`, `width`, `height`, `alt`와 바로 아래 설명(`figcaption`)을 함께 고칩니다.
- **스크립트**: `public/index.html` 안의 `<script>`를 고치면 `vercel.json`의 `sha256-…` 값도 새로 계산해 바꿔야 합니다. 값이 다르면 브라우저가 실행을 막습니다.
- **스크립트**: `public/index.html` 안의 `<script>`를 고치면 `vercel.json`의 `sha256-…` 값도 새로 계산해 바꿔야 합니다. 값이 다르면 브라우저가 실행을 막습니다.

## 검사

```
pip install playwright pillow
python tools/check.py public <캡처를 저장할 폴더>
python tools/scan.py public
```

## 글꼴

Anton, Inter Tight(Google Fonts)와 Pretendard(jsDelivr)를 주소로 불러옵니다. 모두 SIL Open Font License 1.1입니다.
