# 오수민 포트폴리오

**웹페이지**: https://ohsumin7338.github.io/portfolio/

**대상과 목적**: 금융·핀테크 데이터 분석가를 찾는 채용 담당자에게, 문제를 푼 과정과 공개된 근거를 한 페이지로 보여준다.

서버나 빌드 도구가 없는 정적 웹페이지입니다. `index.html`을 더블클릭하면 열립니다.

| 파일 | 내용 |
|---|---|
| `index.html` | 글, 디자인, 동작이 모두 들어 있음. 색은 맨 위 `:root`에 있음 |
| `assets/` | 공개용으로 줄이고 가린 이미지만 있음 |
| `tools/check.py`, `tools/scan.py` | 브라우저 검사, 개인정보 검사 |
| `docs/검증기록.md` | 검사 방법과 결과, 개편 전후 비교 |

## 고치는 법

- **글**: `index.html`에서 문장을 찾아 고칩니다. 분야마다 `<!-- 02 Data Analytics -->` 같은 주석이 있습니다.
- **프로젝트 추가**: 해당 분야의 `<details class="proj">` 하나를 복사해 `id`와 내용을 바꿉니다.
- **이미지**: `assets/img/`에 넣고 `<img>`의 `src`, `width`, `height`, `alt`와 바로 아래 설명(`figcaption`)을 함께 고칩니다.

## 검사

```
pip install playwright pillow
python tools/check.py . <캡처를 저장할 폴더>
python tools/scan.py .
```

배포된 주소를 검사할 때는 `.` 대신 주소를 넣습니다.

## 글꼴

Anton, Inter Tight(Google Fonts)와 Pretendard(jsDelivr)를 주소로 불러옵니다. 모두 SIL Open Font License 1.1입니다.
