-- 비밀번호를 담는 열은 어느 표에도 없다.
create table if not exists accounts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null
);

-- 패스키: 공개키와 공개 메타데이터만 저장한다. 개인키는 인증기 밖으로 나오지 않는다.
create table if not exists passkeys (
  id text primary key,                 -- 자격 증명 ID (base64url)
  account_id uuid not null references accounts on delete cascade,
  name text not null,                  -- 사람이 알아볼 이름
  public_key bytea not null,           -- COSE 형식 공개키
  counter bigint not null,
  transports text[] not null,
  aaguid text not null,                -- 저장소 종류 식별자
  backed_up boolean not null,          -- 여러 기기에 동기화되는 패스키인지
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

-- 한 번만 발급되는 등록 링크. 원문 대신 해시만 둔다.
create table if not exists enrollments (
  token_hash text primary key,
  account_id uuid not null references accounts on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz
);

-- 일회용 챌린지. 서버가 보관하고, 꺼내는 순간 used_at 을 찍는다.
create table if not exists challenges (
  flow_hash text primary key,
  kind text not null check (kind in ('register', 'login')),
  challenge text not null,
  account_id uuid references accounts on delete cascade,
  enroll_hash text references enrollments on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz
);

-- 로그인 세션. 쿠키 값의 해시만 둔다. 패스키를 지우면 그 패스키로 연 세션도 함께 사라진다.
create table if not exists sessions (
  token_hash text primary key,
  account_id uuid not null references accounts on delete cascade,
  passkey_id text not null references passkeys on delete cascade,
  expires_at timestamptz not null
);

create table if not exists notes (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts on delete cascade,
  position int not null,
  category text not null,
  title text not null,
  body text not null
);

create index if not exists passkeys_account on passkeys (account_id);
create index if not exists notes_account on notes (account_id, position);
