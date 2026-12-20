# 검증 기록 (운영 주소 https://portfolio-t08.vercel.app)

2026. 12. 20. 오후 2:51:16에 `npm run verify -- --prod`가 자동으로 쓴 파일입니다. 40개 중 **40개 통과**.

- 실제 크롬과 크롬의 **가상 인증기**로 실행했습니다. 사람이 쓰는 구글 비밀번호 관리자나 Windows Hello로 한 기록이 아닙니다.
- 시험 계정 두 개와 그 안의 내용은 모두 지어낸 것이고(`seed.example.json`), 검사가 끝나면 지웁니다.
- 쿠키 값과 등록 링크 값은 `(가림)`으로 바꿨습니다. 챌린지와 서명은 이미 쓴 일회용 값이라 그대로 두었습니다.

| 기준 | 확인한 것 | 결과 |
|---|---|---|
| C18 | 로그인 없이 받은 HTML·JS·CSS에 비공개 내용 없음 | 통과 |
| C35 | 비밀번호 입력 칸 없음 | 통과 |
| C16·C17 | 쿠키 없는 목록 요청 401 | 통과 |
| C16·C17 | 쿠키 없는 자료 직접 요청 401 | 통과 |
| - | 쿠키 없는 패스키 목록·삭제 401 | 통과 |
| C10 | 첫 화면은 소개 페이지, API 요청 0건 | 통과 |
| C13·C15 | 경계가 보이고 비공개 구역은 잠김 | 통과 |
| C19 | 등록 챌린지가 서버 DB에 보관됨 | 통과 |
| C20 | 등록 챌린지가 매번 다름 | 통과 |
| C25 | 등록을 멈추면 안내가 나오고 서버에 아무것도 남지 않음 | 통과 |
| C23 | 등록 본문에 개인키 없음(가상 인증기에서 꺼낸 개인키와 대조) | 통과 |
| C21·C22 | 저장된 값이 등록 때 받은 공개키와 같음 | 통과 |
| C24 | 패스키에 이름이 붙음 | 통과 |
| - | 등록 링크는 한 번만 쓸 수 있음 | 통과 |
| C36 | 두 계정에 각각 패스키, 서로 다른 내용 | 통과 |
| C14 | 들어오면 항목 세 개 이상이 보임 | 통과 |
| C27·C28 | 로그인 챌린지가 매번 다름 | 통과 |
| C29·C30 | 올바른 서명은 200 | 통과 |
| C29·C30 | 틀린 서명은 401이고 세션 쿠키 없음 | 통과 |
| C31 | 사용한 챌린지 재사용 401 | 통과 |
| C31 | 예전 서명을 새 챌린지에 붙여도 401 | 통과 |
| - | 시간이 지난 챌린지 401 | 통과 |
| - | 같은 로그인 요청 네 개를 동시에 보내면 하나만 성공 | 통과 |
| - | 다른 사이트에서 온 로그인 요청 403 | 통과 |
| C33 | 로그아웃한 쿠키 값은 200에서 401로 | 통과 |
| C37 | A → B 자료 403, A 자신의 자료 200 | 통과 |
| C39 | B 자료 건수 그대로(4건) | 통과 |
| C38 | B → A 자료 403, B 자신의 자료 200 | 통과 |
| C39 | A 자료 건수 그대로(3건) | 통과 |
| C40 | 주소에 다른 계정을 적어도 내 자료만 | 통과 |
| - | 남의 패스키는 지울 수 없음 | 통과 |
| - | 같은 저장소에 두 번째 등록은 안내와 함께 거절 | 통과 |
| C42·C43 | 한 계정에 두 개, 이름과 날짜가 보임 | 통과 |
| - | 지운 패스키로 열었던 세션도 함께 끝남 | 통과 |
| C45 | 지운 패스키로는 401 | 통과 |
| C44 | 남은 패스키로 200 | 통과 |
| C46 | 마지막 패스키는 지울 수 없고 화면에 안내 | 통과 |
| - | 두 개를 동시에 지워도 하나는 남음 | 통과 |
| C46 | 모두 잃으면 새 등록 링크로 복구 | 통과 |
| - | 화면 오류와 보안 정책 위반 없음 | 통과 |

## 1. 로그인 없이 열기 (C15~C18)

**거절: 쿠키 없이 목록 요청**

```http
GET /api/notes

→ HTTP 401
{"error":{"code":"UNAUTHENTICATED","message":"패스키로 들어와야 볼 수 있습니다."}}
```

**거절: 쿠키 없이 실제로 있는 자료 하나를 직접 요청**

```http
GET /api/notes/0d679b5f-755e-43d9-aee8-37a0b61ca528

→ HTTP 401
{"error":{"code":"UNAUTHENTICATED","message":"패스키로 들어와야 볼 수 있습니다."}}
```


## 2. 패스키 등록 (C19~C25)

등록 요청을 두 번 보내 받은 챌린지입니다. 서버는 이 값을 `challenges` 표에 보관했다가 검증할 때 꺼내 비교합니다.

```json
{
  "첫 번째": "yccNc1GlC8X4GGwEY4JVnRLTZosWiVDo0njZ3_0U5Zs",
  "두 번째": "THZSrI0ssGAyVcRYK3BbQ7A7w0lTyvPgCPagaHqcim8"
}
```

등록을 중간에 멈췄을 때: 화면 안내 “등록을 마치지 않았습니다. 서버에는 아무것도 저장되지 않았으니 다시 시도할 수 있습니다.”

```json
{
  "멈추기 전 서버": {
    "패스키": 2,
    "챌린지": 6
  },
  "멈춘 뒤 서버": {
    "패스키": 2,
    "챌린지": 6
  }
}
```

**등록 요청 본문과 응답**

```http
POST /api/register/verify
{
  "name": "노트북",
  "response": {
    "id": "Y4f9Mvo48DZqRfhIWaSPCKAirApsbuUykM2--f8AqBU",
    "rawId": "Y4f9Mvo48DZqRfhIWaSPCKAirApsbuUykM2--f8AqBU",
    "response": {
      "attestationObject": "o2NmbXRkbm9uZWdhdHRTdG10oGhhdXRoRGF0YVikFEeSm2zozDxMXL7DvpxDf-c0FCzIYPhd7qjSOrNcJnRFAAAAAQECAwQFBgcIAQIDBAUGBwgAIGOH_TL6OPA2akX4SFmkjwigIqwKbG7lMpDNvvn_AKgVpQECAyYgASFYIMSne01SonfGWKgg_FkI-zLtb6Q6EETl69YuCNVItDxRIlggQi-X5MZFcjl_lvltywmxhYC2PyEpH41UHdzOKBLDxt4",
      "clientDataJSON": "eyJ0eXBlIjoid2ViYXV0aG4uY3JlYXRlIiwiY2hhbGxlbmdlIjoiRnktWV8yYkIzeEZXNEF2QTdMNWwwNHplVmFDME4xQ0JGVU5fZHdGcjNJNCIsIm9yaWdpbiI6Imh0dHBzOi8vcG9ydGZvbGlvLXQwOC52ZXJjZWwuYXBwIiwiY3Jvc3NPcmlnaW4iOmZhbHNlfQ",
      "transports": [
        "internal"
      ],
      "publicKeyAlgorithm": -7,
      "publicKey": "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAExKd7TVKid8ZYqCD8WQj7Mu1vpDoQROXr1i4I1Ui0PFFCL5fkxkVyOX-W-W3LCbGFgLY_ISkfjVQd3M4oEsPG3g",
      "authenticatorData": "FEeSm2zozDxMXL7DvpxDf-c0FCzIYPhd7qjSOrNcJnRFAAAAAQECAwQFBgcIAQIDBAUGBwgAIGOH_TL6OPA2akX4SFmkjwigIqwKbG7lMpDNvvn_AKgVpQECAyYgASFYIMSne01SonfGWKgg_FkI-zLtb6Q6EETl69YuCNVItDxRIlggQi-X5MZFcjl_lvltywmxhYC2PyEpH41UHdzOKBLDxt4"
    },
    "type": "public-key",
    "clientExtensionResults": {
      "credProps": {
        "rk": true
      }
    },
    "authenticatorAttachment": "platform"
  }
}

→ HTTP 200
{"registered":true,"name":"노트북"}
```

위 본문의 `attestationObject`를 풀면 나오는 키입니다. 공개 좌표 x, y만 있고 개인키 자리(`d`, 번호 -4)는 없습니다.

```json
{
  "kty(키 종류)": 2,
  "alg(알고리즘)": -7,
  "crv(곡선)": 1,
  "x(공개 좌표)": "xKd7TVKid8ZYqCD8WQj7Mu1vpDoQROXr1i4I1Ui0PFE",
  "y(공개 좌표)": "Qi-X5MZFcjl_lvltywmxhYC2PyEpH41UHdzOKBLDxt4"
}
```

서버의 `passkeys` 표에 저장된 행입니다. `public_key`는 **공개키이며 비밀번호가 아닙니다**. 서명을 확인하는 데만 쓰이고, 이 값으로 로그인하거나 개인키를 알아낼 수 없습니다.

```json
{
  "id": "Y4f9Mvo48DZqRfhIWaSPCKAirApsbuUykM2--f8AqBU",
  "account_id": "(계정 A)",
  "name": "노트북",
  "public_key": "a5010203262001215820c4a77b4d52a277c658a820fc5908fb32ed6fa43a1044e5ebd62e08d548b43c51225820422f97e4c64572397f96f96dcb09b18580b63f21291f8d541ddcce2812c3c6de",
  "counter": "1",
  "transports": [
    "internal"
  ],
  "aaguid": "01020304-0506-0708-0102-030405060708",
  "backed_up": false,
  "created_at": "2026-12-20T05:51:36.348Z",
  "last_used_at": null
}
```

**거절: 이미 쓴 등록 링크**

```http
POST /api/register/options
{"enroll":"(가림)"}

→ HTTP 403
{"error":{"code":"BAD_ENROLL_LINK","message":"등록 링크가 이미 쓰였거나 시간이 지났습니다."}}
```


## 3. 로그인과 챌린지 (C27~C34)

로그인 요청을 두 번 보내 받은 챌린지입니다.

```json
{
  "첫 번째": "uzo003z6kAzvRpB1VrKOR6YBiUg7fJyl7cLLec7IO-k",
  "두 번째": "WteHkbBcpE6PMe1GFNF_kOt80_UBcG7RAhhLYOBffo0"
}
```

**성공: 올바른 서명**

```http
POST /api/login/verify
Cookie: __Host-flow=(가림)
{"response":{"id":"Y4f9Mvo48DZqRfhIWaSPCKAirApsbuUykM2--f8AqBU","rawId":"Y4f9Mvo48DZqRfhIWaSPCKAirApsbuUykM2--f8AqBU","response":{"authenticatorData":"FEeSm2zozDxMXL7DvpxDf-c0FCzIYPhd7qjSOrNcJnQFAAAAAw","clientDataJSON":"eyJ0eXBlIjoid2ViYXV0aG4uZ2V0IiwiY2hhbGxlbmdlIjoidXpvMDAzejZrQXp2UnBCMVZyS09SNllCaVVnN2ZKeWw3Y0xMZWM3SU8tayIsIm9yaWdpbiI6Imh0dHBzOi8vcG9ydGZvbGlvLXQwOC52ZXJjZWwuYXBwIiwiY3Jvc3NPcmlnaW4iOmZhbHNlfQ","signature":"MEQCIHhR6iS4qiq0NdsB40U8xULp7ar7DVVByNrxs51x1nBZAiBp7OMo6SouPFD3t-CDt48ibNWhRyJGVPRY6p035GRFLQ","userHandle":"ZWFjYjUxNWQtMDczOS00MmIyLThhZGYtYzg2MzlmNmYwN2Y0"},"type":"public-key","clientExtensionResults":{},"authenticatorAttachment":"platform"}}

→ HTTP 200
{"loggedIn":true}
```

**거절: 서명의 마지막 한 비트만 바꿈**

```http
POST /api/login/verify
Cookie: __Host-flow=(가림)
{"response":{"id":"Y4f9Mvo48DZqRfhIWaSPCKAirApsbuUykM2--f8AqBU","rawId":"Y4f9Mvo48DZqRfhIWaSPCKAirApsbuUykM2--f8AqBU","response":{"authenticatorData":"FEeSm2zozDxMXL7DvpxDf-c0FCzIYPhd7qjSOrNcJnQFAAAABA","clientDataJSON":"eyJ0eXBlIjoid2ViYXV0aG4uZ2V0IiwiY2hhbGxlbmdlIjoiV3RlSGtiQmNwRTZQTWUxR0ZORl9rT3Q4MF9VQmNHN1JBaGhMWU9CZmZvMCIsIm9yaWdpbiI6Imh0dHBzOi8vcG9ydGZvbGlvLXQwOC52ZXJjZWwuYXBwIiwiY3Jvc3NPcmlnaW4iOmZhbHNlLCJvdGhlcl9rZXlzX2Nhbl9iZV9hZGRlZF9oZXJlIjoiZG8gbm90IGNvbXBhcmUgY2xpZW50RGF0YUpTT04gYWdhaW5zdCBhIHRlbXBsYXRlLiBTZWUgaHR0cHM6Ly9nb28uZ2wveWFiUGV4In0","signature":"MEQCIHveth1GK4ZqjPZ1oullKH_kL6Pz4qGqZuc4JLF3EdRSAiAk6t1nXpifiSlD0Ihbd7EBc3rRkY1wlAmJHvAflzJg5g","userHandle":"ZWFjYjUxNWQtMDczOS00MmIyLThhZGYtYzg2MzlmNmYwN2Y0"},"type":"public-key","clientExtensionResults":{},"authenticatorAttachment":"platform"}}

→ HTTP 401
{"error":{"code":"SIGNATURE_REJECTED","message":"서명을 확인하지 못했습니다."}}
```

**거절: 위에서 성공한 요청을 그대로 다시 보냄(사용한 챌린지)**

```http
POST /api/login/verify
Cookie: __Host-flow=(가림)
{"response":{"id":"Y4f9Mvo48DZqRfhIWaSPCKAirApsbuUykM2--f8AqBU","rawId":"Y4f9Mvo48DZqRfhIWaSPCKAirApsbuUykM2--f8AqBU","response":{"authenticatorData":"FEeSm2zozDxMXL7DvpxDf-c0FCzIYPhd7qjSOrNcJnQFAAAAAw","clientDataJSON":"eyJ0eXBlIjoid2ViYXV0aG4uZ2V0IiwiY2hhbGxlbmdlIjoidXpvMDAzejZrQXp2UnBCMVZyS09SNllCaVVnN2ZKeWw3Y0xMZWM3SU8tayIsIm9yaWdpbiI6Imh0dHBzOi8vcG9ydGZvbGlvLXQwOC52ZXJjZWwuYXBwIiwiY3Jvc3NPcmlnaW4iOmZhbHNlfQ","signature":"MEQCIHhR6iS4qiq0NdsB40U8xULp7ar7DVVByNrxs51x1nBZAiBp7OMo6SouPFD3t-CDt48ibNWhRyJGVPRY6p035GRFLQ","userHandle":"ZWFjYjUxNWQtMDczOS00MmIyLThhZGYtYzg2MzlmNmYwN2Y0"},"type":"public-key","clientExtensionResults":{},"authenticatorAttachment":"platform"}}

→ HTTP 401
{"error":{"code":"CHALLENGE_USED","message":"이미 사용한 챌린지입니다. 처음부터 다시 시도해 주세요."}}
```

**거절: 새 챌린지를 받고 예전 서명을 끼워 보냄**

```http
POST /api/login/verify
Cookie: __Host-flow=(가림)
{"response":{"id":"Y4f9Mvo48DZqRfhIWaSPCKAirApsbuUykM2--f8AqBU","rawId":"Y4f9Mvo48DZqRfhIWaSPCKAirApsbuUykM2--f8AqBU","response":{"authenticatorData":"FEeSm2zozDxMXL7DvpxDf-c0FCzIYPhd7qjSOrNcJnQFAAAAAw","clientDataJSON":"eyJ0eXBlIjoid2ViYXV0aG4uZ2V0IiwiY2hhbGxlbmdlIjoidXpvMDAzejZrQXp2UnBCMVZyS09SNllCaVVnN2ZKeWw3Y0xMZWM3SU8tayIsIm9yaWdpbiI6Imh0dHBzOi8vcG9ydGZvbGlvLXQwOC52ZXJjZWwuYXBwIiwiY3Jvc3NPcmlnaW4iOmZhbHNlfQ","signature":"MEQCIHhR6iS4qiq0NdsB40U8xULp7ar7DVVByNrxs51x1nBZAiBp7OMo6SouPFD3t-CDt48ibNWhRyJGVPRY6p035GRFLQ","userHandle":"ZWFjYjUxNWQtMDczOS00MmIyLThhZGYtYzg2MzlmNmYwN2Y0"},"type":"public-key","clientExtensionResults":{},"authenticatorAttachment":"platform"}}

→ HTTP 401
{"error":{"code":"SIGNATURE_REJECTED","message":"서명을 확인하지 못했습니다."}}
```

로그인 상태는 서버 세션으로 기억합니다. 쿠키에는 무작위 값만 있고 서버에는 그 값의 SHA-256 해시만 있습니다. 쿠키 값은 모두 가렸습니다.

**성공: 로그아웃하기 전**

```http
GET /api/notes
Cookie: __Host-session=(가림)

→ HTTP 200
{"account":"예시 계정 A","count":3,"notes":[{"id":"0d679b5f-755e-43d9-aee8-37a0b61ca528","category":"준비 중인 프로젝트","title":"동네 빵집 재고 예측","body":"가상의 빵집 '아침결'의 판매 기록을 만들어 요일별 수요를 예측해 본다."},{"id":"72a9aea3-810e-4029-af48-5b7285f4e30d","category":"지원하려는 곳","title":"가상 회사 '물결은행' 데이터팀","body":"가상의 회사다. 포트폴리오 첫 장을 심사 기준 이야기로 바꾼다."},{"id":"c802c979-d43d-4a9f-b286-a63508804776","category":"개인 회고","title":"발표 연습에서 배운 것","body":"결론을 먼저 말하니 질문이 줄었다. 지어낸 회고다."}]}
```

**로그아웃**

```http
POST /api/logout
Cookie: __Host-session=(가림)
{}

→ HTTP 200
{"loggedOut":true}
```

**거절: 로그아웃한 뒤 같은 쿠키 값으로 다시 요청**

```http
GET /api/notes
Cookie: __Host-session=(가림)

→ HTTP 401
{"error":{"code":"UNAUTHENTICATED","message":"패스키로 들어와야 볼 수 있습니다."}}
```


## 4. 다른 계정의 패스키로 열기 (C36~C41)

**성공: A의 패스키로 A의 자료**

```http
GET /api/notes/0d679b5f-755e-43d9-aee8-37a0b61ca528
Cookie: __Host-session=(가림)

→ HTTP 200
{"id":"0d679b5f-755e-43d9-aee8-37a0b61ca528","category":"준비 중인 프로젝트","title":"동네 빵집 재고 예측","body":"가상의 빵집 '아침결'의 판매 기록을 만들어 요일별 수요를 예측해 본다."}
```

**거절: A의 패스키로 B의 자료**

```http
GET /api/notes/abc48eb1-df35-4f40-b411-424d99a2f3f8
Cookie: __Host-session=(가림)

→ HTTP 403
{"error":{"code":"NOT_YOURS","message":"내 자료가 아니거나 없는 자료입니다."}}
```

B의 자료 건수: 거절 전 4건, 거절 뒤 4건

**성공: B의 패스키로 B의 자료**

```http
GET /api/notes/abc48eb1-df35-4f40-b411-424d99a2f3f8
Cookie: __Host-session=(가림)

→ HTTP 200
{"id":"abc48eb1-df35-4f40-b411-424d99a2f3f8","category":"준비 중인 프로젝트","title":"가상 도서관 좌석 지도","body":"가상의 '솔숲도서관' 좌석 이용 기록으로 빈자리 지도를 그린다."}
```

**거절: B의 패스키로 A의 자료**

```http
GET /api/notes/0d679b5f-755e-43d9-aee8-37a0b61ca528
Cookie: __Host-session=(가림)

→ HTTP 403
{"error":{"code":"NOT_YOURS","message":"내 자료가 아니거나 없는 자료입니다."}}
```

A의 자료 건수: 거절 전 3건, 거절 뒤 3건

**주소에 B를 적어 보낸 A의 요청: A의 자료만 돌아옴**

```http
GET /api/notes?account=example-b&slug=example-b
Cookie: __Host-session=(가림)

→ HTTP 200
{"account":"예시 계정 A","count":3,"notes":[{"id":"0d679b5f-755e-43d9-aee8-37a0b61ca528","category":"준비 중인 프로젝트","title":"동네 빵집 재고 예측","body":"가상의 빵집 '아침결'의 판매 기록을 만들어 요일별 수요를 예측해 본다."},{"id":"72a9aea3-810e-4029-af48-5b7285f4e30d","category":"지원하려는 곳","title":"가상 회사 '물결은행' 데이터팀","body":"가상의 회사다. 포트폴리오 첫 장을 심사 기준 이야기로 바꾼다."},{"id":"c802c979-d43d-4a9f-b286-a63508804776","category":"개인 회고","title":"발표 연습에서 배운 것","body":"결론을 먼저 말하니 질문이 줄었다. 지어낸 회고다."}]}
```

**거절: A가 B의 패스키를 지우려 함**

```http
DELETE /api/passkeys/qka0u9cSW3JUbJtbIzzbnIgyhJmH_6QKxF_GZ8baJVI
Cookie: __Host-session=(가림)

→ HTTP 403
{"error":{"code":"NOT_YOURS","message":"내 패스키가 아니거나 없는 패스키입니다."}}
```


## 5. 패스키 두 개와 삭제 (C42~C46)

**패스키 두 개가 보이는 목록**

```http
GET /api/passkeys

→ HTTP 200
{"passkeys":[{"id":"Y4f9Mvo48DZqRfhIWaSPCKAirApsbuUykM2--f8AqBU","name":"노트북","store":"기기 자체","createdAt":"2026-12-20T05:51:36.348Z","lastUsedAt":"2026-12-20T05:51:50.427Z","current":true},{"id":"xTJM6XObXWMgyVUK1mbZDHvn_tYuPdGcXewnFNumV7M","name":"보안 키","store":"보안 키","createdAt":"2026-12-20T05:51:57.393Z","lastUsedAt":null,"current":false}]}
```

**‘노트북’ 패스키 삭제**

```http
DELETE /api/passkeys/Y4f9Mvo48DZqRfhIWaSPCKAirApsbuUykM2--f8AqBU

→ HTTP 200
{"deleted":true,"left":1,"loggedOut":true}
```

**거절: 지운 ‘노트북’ 패스키로 로그인**

```http
POST /api/login/verify
{"response":{"id":"Y4f9Mvo48DZqRfhIWaSPCKAirApsbuUykM2--f8AqBU","rawId":"Y4f9Mvo48DZqRfhIWaSPCKAirApsbuUykM2--f8AqBU","response":{"authenticatorData":"FEeSm2zozDxMXL7DvpxDf-c0FCzIYPhd7qjSOrNcJnQFAAAABw","clientDataJSON":"eyJ0eXBlIjoid2ViYXV0aG4uZ2V0IiwiY2hhbGxlbmdlIjoiQUR0dml6VW5vZlB2SDgtMEFqbnY3TEpFZkRWWU1OaVg4TGdIUDZpczdhWSIsIm9yaWdpbiI6Imh0dHBzOi8vcG9ydGZvbGlvLXQwOC52ZXJjZWwuYXBwIiwiY3Jvc3NPcmlnaW4iOmZhbHNlfQ","signature":"MEYCIQDyU3Zu8N69cL_EHN-cmoG7XmKAfri4sKDACR2UDHg8bAIhAKXoRRteXs4SN5eYNBe2mw0YCtTgXIJ79kyzdKr1WtJT","userHandle":"ZWFjYjUxNWQtMDczOS00MmIyLThhZGYtYzg2MzlmNmYwN2Y0"},"type":"public-key","clientExtensionResults":{},"authenticatorAttachment":"platform"}}

→ HTTP 401
{"error":{"code":"PASSKEY_UNKNOWN","message":"등록되지 않았거나 삭제된 패스키입니다."}}
```

**성공: 남은 ‘보안 키’ 패스키로 로그인**

```http
POST /api/login/verify
{"response":{"id":"xTJM6XObXWMgyVUK1mbZDHvn_tYuPdGcXewnFNumV7M","rawId":"xTJM6XObXWMgyVUK1mbZDHvn_tYuPdGcXewnFNumV7M","response":{"authenticatorData":"FEeSm2zozDxMXL7DvpxDf-c0FCzIYPhd7qjSOrNcJnQFAAAAAg","clientDataJSON":"eyJ0eXBlIjoid2ViYXV0aG4uZ2V0IiwiY2hhbGxlbmdlIjoicUF0aDNtUjdwR3YtaUNfWUowVDhPV3Q5RHBhLTRpMko2ZVpPbFNVN2kxNCIsIm9yaWdpbiI6Imh0dHBzOi8vcG9ydGZvbGlvLXQwOC52ZXJjZWwuYXBwIiwiY3Jvc3NPcmlnaW4iOmZhbHNlLCJvdGhlcl9rZXlzX2Nhbl9iZV9hZGRlZF9oZXJlIjoiZG8gbm90IGNvbXBhcmUgY2xpZW50RGF0YUpTT04gYWdhaW5zdCBhIHRlbXBsYXRlLiBTZWUgaHR0cHM6Ly9nb28uZ2wveWFiUGV4In0","signature":"MEUCIEix2d6SyNxCxxbWi3AsRDTKCMf49QhpkkVWoPI6Pr6yAiEAhxc2S0PfStG-b3N0oxFXqLT6KR4uPfcuBfKpQ2tlhXs","userHandle":"ZWFjYjUxNWQtMDczOS00MmIyLThhZGYtYzg2MzlmNmYwN2Y0"},"type":"public-key","clientExtensionResults":{},"authenticatorAttachment":"cross-platform"}}

→ HTTP 200
{"loggedIn":true}
```

**거절: 마지막 패스키 삭제**

```http
DELETE /api/passkeys/xTJM6XObXWMgyVUK1mbZDHvn_tYuPdGcXewnFNumV7M
Cookie: __Host-session=(가림)

→ HTTP 409
{"error":{"code":"LAST_PASSKEY","message":"마지막 패스키는 지울 수 없습니다. 먼저 다른 패스키를 등록해 주세요."}}
```
