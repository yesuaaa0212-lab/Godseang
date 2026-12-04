# DAY UP

친구와 함께 하루 습관을 기록하는 React + TypeScript 앱입니다. Supabase Auth, Postgres, Realtime, Storage를 사용합니다.

## 시작하기

1. Supabase 프로젝트를 만들고 SQL Editor에서 `supabase/migrations/20261204000000_day_up.sql`을 실행합니다.
2. 프로젝트의 API URL과 anon/publishable key를 복사합니다.
3. 저장소 루트의 `.env.example`을 `.env`로 복사한 뒤 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`를 입력합니다.
4. `npm install` 후 `npm run dev`를 실행합니다.

Supabase Auth의 이메일 확인 설정이 켜져 있으면 회원가입 후 확인 메일의 링크로 돌아오도록 Site URL을 개발 주소와 배포 주소에 맞게 설정하세요. 초대 링크도 앱 도메인으로 돌아옵니다.

## 제공 기능

- 이메일 회원가입/로그인, 프로필 자동 생성
- 날짜별 7가지 생활 기록 생성·수정·삭제, 기록률 표시
- 인증 사진 업로드, 비공개 Storage 보관 및 친구 관계 기반 접근 제어
- 30일 만료의 1회용 친구 초대 링크, 상호 친구 연결
- 친구 기록 조회 및 Realtime 업데이트
- 반응/댓글과 프로필 설정

데이터베이스 접근은 마이그레이션의 RLS 정책으로 사용자 본인 또는 수락된 친구로 제한됩니다. Supabase 서비스 역할 키는 클라이언트에 넣지 마세요.
