-- =====================================================================
-- 3학년 8반 사이트 · Supabase 설정 v2 (SQL Editor에 통째로 붙여넣고 Run)
--  · 처음 설치 / 예전 버전(v1)에서 업그레이드 모두 이 파일 하나로 돼요. 여러 번 실행해도 안전해요.
--  · 맨 아래 [1] 반 코드, [2] 개발자 코드의 'CHANGE-ME-...' 를 바꿔주세요.
--    (바꾸지 않은 칸은 건너뛰어요. 처음 설치라면 둘 다 꼭 바꾸세요)
--  · 사전 작업: Authentication > Sign In / Providers 에서 "Allow anonymous sign-ins" 켜기
--
--  권한 구조
--    비회원(anon)    : 아무것도 못 해요
--    member(반 친구) : 반 코드로 입장. 자기 기록은 자기만 보고, 사진·롤링페이퍼는 반 친구끼리 봐요
--    developer(개발자): member + 모든 사진·롤링페이퍼 삭제, 멤버 차단/해제, 활동 기록 보기
--    (역할은 서버 함수로만 바뀌고, 사용자가 테이블을 직접 고칠 수 없어요)
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------- 테이블 ----------
create table if not exists public.class_secret (
  id        int primary key default 1 check (id = 1),
  code_hash text not null
);
create table if not exists public.dev_secret (
  id        int primary key default 1 check (id = 1),
  code_hash text not null
);

create table if not exists public.members (
  user_id   uuid primary key references auth.users(id) on delete cascade,
  nickname  text not null check (char_length(nickname) between 1 and 12),
  joined_at timestamptz not null default now()
);
alter table public.members add column if not exists role   text    not null default 'member';
alter table public.members add column if not exists banned boolean not null default false;
alter table public.members drop constraint if exists members_role_chk;
alter table public.members add constraint members_role_chk check (role in ('member','developer'));

create table if not exists public.join_attempts (
  id      bigint generated always as identity primary key,
  user_id uuid not null,
  at      timestamptz not null default now()
);
alter table public.join_attempts add column if not exists kind text not null default 'class';

create table if not exists public.photos (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  path       text not null unique,
  caption    text not null default '' check (char_length(caption) <= 60),
  created_at timestamptz not null default now(),
  check (path like user_id::text || '/%')
);

-- v1 → v2: 사진 승인 절차 제거 (정책이 status 를 쓰고 있으니 정책부터 지워요)
drop policy if exists photos_select on public.photos;
drop policy if exists photos_insert on public.photos;
drop policy if exists photos_delete on public.photos;
drop policy if exists cp_select on storage.objects;
alter table public.photos drop column if exists status;
alter table public.photos drop constraint if exists photos_path_fmt;
alter table public.photos add constraint photos_path_fmt check (
  path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg)$'
) not valid;   -- not valid = 예전 사진은 그대로 두고 새로 올리는 것만 검사
create index if not exists photos_created on public.photos (created_at desc);
create index if not exists photos_user    on public.photos (user_id);

-- 추억 기록장 (본인만)
create table if not exists public.memories (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day        date not null,
  tag        text not null check (tag in ('수업','행사','친구','급식','웃긴 일','기타')),
  title      text not null check (char_length(title) between 1 and 40),
  body       text not null default '' check (char_length(body) <= 400),
  created_at timestamptz not null default now()
);
create index if not exists memories_user_day on public.memories (user_id, day desc);

-- 타임캡슐 (본인만, 열 날짜 전에는 서버가 내용을 주지 않아요)
create table if not exists public.capsules (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  open_at    date not null,
  body       text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists capsules_user on public.capsules (user_id, open_at);

-- 롤링페이퍼 (반 친구끼리 공유)
create table if not exists public.rolling_notes (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  signer     text not null default '' check (char_length(signer) <= 10),
  body       text not null check (char_length(body) between 1 and 80),
  created_at timestamptz not null default now()
);
create index if not exists rolling_created on public.rolling_notes (created_at desc);
create index if not exists rolling_user    on public.rolling_notes (user_id);

-- 개인 설정: 메모 / 졸업 준비 체크 / 반응속도 최고 기록 (한 사람당 한 줄)
create table if not exists public.user_state (
  user_id    uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  memo       text  not null default '' check (char_length(memo) <= 5000),
  todo       jsonb not null default '{"done":{},"custom":[]}'::jsonb
             check (jsonb_typeof(todo) = 'object' and octet_length(todo::text) <= 6000),
  react_best int   check (react_best between 1 and 10000),
  updated_at timestamptz not null default now()
);

-- 개발자 활동 기록 (서버 함수·트리거만 기록)
create table if not exists public.dev_audit (
  id     bigint generated always as identity primary key,
  at     timestamptz not null default now(),
  actor  uuid,
  action text not null,
  target uuid,
  detail text
);

-- ---------- RLS 켜기 + 기본 권한 전부 회수 ----------
alter table public.class_secret   enable row level security;
alter table public.dev_secret     enable row level security;
alter table public.members        enable row level security;
alter table public.join_attempts  enable row level security;
alter table public.photos         enable row level security;
alter table public.memories       enable row level security;
alter table public.capsules       enable row level security;
alter table public.rolling_notes  enable row level security;
alter table public.user_state     enable row level security;
alter table public.dev_audit      enable row level security;

revoke all on public.class_secret, public.dev_secret, public.join_attempts,
              public.members, public.photos, public.memories, public.capsules,
              public.rolling_notes, public.user_state, public.dev_audit
  from anon, authenticated;
-- class_secret, dev_secret, join_attempts : 정책 없음 = 클라이언트에서 접근 불가

-- ---------- 역할 확인 함수 ----------
create or replace function public.is_member()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where user_id = auth.uid() and not banned);
$$;
create or replace function public.is_developer()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members
                  where user_id = auth.uid() and role = 'developer' and not banned);
$$;
revoke all on function public.is_member(), public.is_developer() from public, anon;
grant execute on function public.is_member(), public.is_developer() to authenticated;

-- ---------- 반 코드 검사 (서버에서만 비교, 5회 실패 시 10분 잠금) ----------
create or replace function public.join_class(p_code text, p_nick text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  uid   uuid := auth.uid();
  fails int;
  ok    boolean;
begin
  if uid is null then raise exception 'not signed in'; end if;
  if char_length(coalesce(p_code,'')) > 100 then return false; end if;
  if exists (select 1 from public.members where user_id = uid and banned) then
    raise exception 'banned';
  end if;

  delete from public.join_attempts where at < now() - interval '1 day';

  select count(*) into fails from public.join_attempts
   where user_id = uid and kind = 'class' and at > now() - interval '10 minutes';
  if fails >= 5 then raise exception 'too many attempts'; end if;

  -- 새 익명 계정을 계속 만들어 코드를 찍어 보는 공격 방어: 전체 실패가 10분에 25번이면 모두 잠시 잠가요
  select count(*) into fails from public.join_attempts
   where kind = 'class' and at > now() - interval '10 minutes';
  if fails >= 25 then raise exception 'locked'; end if;

  select (code_hash = extensions.crypt(p_code, code_hash)) into ok
    from public.class_secret where id = 1;

  if not coalesce(ok, false) then
    insert into public.join_attempts(user_id, kind) values (uid, 'class');
    return false;
  end if;

  -- 정원: 코드가 새도 외부인이 무한정 들어올 수 없게 (학생 33명 + 선생님·개발자 여유)
  if not exists (select 1 from public.members where user_id = uid)
     and (select count(*) from public.members) >= 40 then
    raise exception 'full';
  end if;

  insert into public.members(user_id, nickname)
  values (uid, left(coalesce(nullif(btrim(p_nick), ''), '익명'), 12))
  on conflict (user_id) do update set nickname = excluded.nickname;   -- role·banned 는 건드리지 않아요
  return true;
end $$;
revoke all on function public.join_class(text, text) from public, anon;
grant execute on function public.join_class(text, text) to authenticated;

-- ---------- 개발자 권한 ----------
-- 개발자 코드는 반 코드와 별개예요. 3회 실패하면 60분 잠겨요.
create or replace function public.become_developer(p_code text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  uid   uuid := auth.uid();
  fails int;
  ok    boolean;
begin
  if uid is null or not public.is_member() then raise exception 'not a member'; end if;
  if char_length(coalesce(p_code,'')) > 100 then return false; end if;

  select count(*) into fails from public.join_attempts
   where user_id = uid and kind = 'developer' and at > now() - interval '60 minutes';
  if fails >= 3 then raise exception 'too many attempts'; end if;
  select count(*) into fails from public.join_attempts
   where kind = 'developer' and at > now() - interval '60 minutes';
  if fails >= 9 then raise exception 'locked'; end if;   -- 계정을 바꿔가며 찍는 공격 방어

  select (code_hash = extensions.crypt(p_code, code_hash)) into ok
    from public.dev_secret where id = 1;

  if not coalesce(ok, false) then
    insert into public.join_attempts(user_id, kind) values (uid, 'developer');
    return false;
  end if;

  -- 개발자는 최대 3명 (권한을 최소로)
  if (select count(*) from public.members where role = 'developer' and user_id <> uid) >= 3 then
    raise exception 'limit';
  end if;
  update public.members set role = 'developer' where user_id = uid;
  insert into public.dev_audit(actor, action, target) values (uid, 'become_developer', uid);
  return true;
end $$;

create or replace function public.leave_developer()
returns void language sql security definer set search_path = '' as $$
  update public.members set role = 'member' where user_id = auth.uid() and role = 'developer';
$$;

create or replace function public.dev_set_ban(p_user uuid, p_banned boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_developer() then raise exception 'forbidden'; end if;
  if p_user = auth.uid() then raise exception 'cannot target self'; end if;
  update public.members set banned = p_banned where user_id = p_user and role <> 'developer';
  if found then
    insert into public.dev_audit(actor, action, target)
    values (auth.uid(), case when p_banned then 'ban' else 'unban' end, p_user);
  end if;
end $$;

revoke all on function public.become_developer(text), public.leave_developer(),
                       public.dev_set_ban(uuid, boolean) from public, anon;
grant execute on function public.become_developer(text), public.leave_developer(),
                          public.dev_set_ban(uuid, boolean) to authenticated;

-- 타임캡슐: 열 날짜(한국 시간)가 되기 전에는 내용(body)을 null 로 줘요
create or replace function public.my_capsules()
returns table (id uuid, open_at date, body text)
language sql stable security definer set search_path = '' as $$
  select c.id, c.open_at,
         case when c.open_at <= (now() at time zone 'Asia/Seoul')::date then c.body end
    from public.capsules c
   where c.user_id = auth.uid() and public.is_member()
   order by c.open_at, c.created_at;
$$;
revoke all on function public.my_capsules() from public, anon;
grant execute on function public.my_capsules() to authenticated;

-- 개발자가 남의 글·사진을 지우면 기록으로 남겨요
create or replace function public.audit_dev_delete()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if public.is_developer() and old.user_id <> auth.uid() then
    insert into public.dev_audit(actor, action, target, detail)
    values (auth.uid(), 'delete_' || tg_table_name, old.user_id, old.id::text);
  end if;
  return old;
end $$;
revoke all on function public.audit_dev_delete() from public, anon, authenticated;

drop trigger if exists trg_audit_photos on public.photos;
create trigger trg_audit_photos after delete on public.photos
  for each row execute function public.audit_dev_delete();
drop trigger if exists trg_audit_rolling on public.rolling_notes;
create trigger trg_audit_rolling after delete on public.rolling_notes
  for each row execute function public.audit_dev_delete();

-- ---------- 정책: members ----------
drop policy if exists members_select_own on public.members;
drop policy if exists members_select on public.members;
create policy members_select on public.members for select to authenticated
  using (user_id = auth.uid() or public.is_developer());
grant select on public.members to authenticated;   -- 추가/수정/삭제는 서버 함수로만

-- ---------- 정책: photos (승인 없이 바로 공개, 반 친구끼리) ----------
create policy photos_select on public.photos for select to authenticated
  using (public.is_member());

create policy photos_insert on public.photos for insert to authenticated
  with check (
    public.is_member()
    and user_id = auth.uid()
    and path like auth.uid()::text || '/%'
    and (select count(*) from public.photos p where p.user_id = auth.uid()) < 20
    and (select count(*) from public.photos p
          where p.user_id = auth.uid() and p.created_at > now() - interval '10 minutes') < 10
  );

create policy photos_delete on public.photos for delete to authenticated
  using (user_id = auth.uid() or public.is_developer());

grant select, insert, delete on public.photos to authenticated;   -- update 없음

-- ---------- 정책: memories (본인만) ----------
drop policy if exists memories_select on public.memories;
drop policy if exists memories_insert on public.memories;
drop policy if exists memories_delete on public.memories;
create policy memories_select on public.memories for select to authenticated
  using (public.is_member() and user_id = auth.uid());
create policy memories_insert on public.memories for insert to authenticated
  with check (
    public.is_member() and user_id = auth.uid()
    and (select count(*) from public.memories m where m.user_id = auth.uid()) < 300
    and (select count(*) from public.memories m
          where m.user_id = auth.uid() and m.created_at > now() - interval '10 minutes') < 20
  );
create policy memories_delete on public.memories for delete to authenticated
  using (user_id = auth.uid());
grant select, insert, delete on public.memories to authenticated;

-- ---------- 정책: capsules (본인만, body 는 직접 읽기 금지) ----------
drop policy if exists capsules_select on public.capsules;
drop policy if exists capsules_insert on public.capsules;
drop policy if exists capsules_delete on public.capsules;
create policy capsules_select on public.capsules for select to authenticated
  using (public.is_member() and user_id = auth.uid());
create policy capsules_insert on public.capsules for insert to authenticated
  with check (
    public.is_member() and user_id = auth.uid()
    and open_at > (now() at time zone 'Asia/Seoul')::date
    and (select count(*) from public.capsules c where c.user_id = auth.uid()) < 30
  );
create policy capsules_delete on public.capsules for delete to authenticated
  using (user_id = auth.uid());
grant select (id, user_id, open_at, created_at) on public.capsules to authenticated;  -- body 열은 제외
grant insert, delete on public.capsules to authenticated;

-- ---------- 정책: rolling_notes ----------
drop policy if exists rolling_select on public.rolling_notes;
drop policy if exists rolling_insert on public.rolling_notes;
drop policy if exists rolling_delete on public.rolling_notes;
create policy rolling_select on public.rolling_notes for select to authenticated
  using (public.is_member());
create policy rolling_insert on public.rolling_notes for insert to authenticated
  with check (
    public.is_member() and user_id = auth.uid()
    and (select count(*) from public.rolling_notes n where n.user_id = auth.uid()) < 30
    and (select count(*) from public.rolling_notes n
          where n.user_id = auth.uid() and n.created_at > now() - interval '10 minutes') < 10
  );
create policy rolling_delete on public.rolling_notes for delete to authenticated
  using (user_id = auth.uid() or public.is_developer());
grant select, insert, delete on public.rolling_notes to authenticated;

-- ---------- 정책: user_state (본인만) ----------
drop policy if exists state_select on public.user_state;
drop policy if exists state_insert on public.user_state;
drop policy if exists state_update on public.user_state;
create policy state_select on public.user_state for select to authenticated
  using (public.is_member() and user_id = auth.uid());
create policy state_insert on public.user_state for insert to authenticated
  with check (public.is_member() and user_id = auth.uid());
create policy state_update on public.user_state for update to authenticated
  using (public.is_member() and user_id = auth.uid())
  with check (public.is_member() and user_id = auth.uid());
grant select, insert, update on public.user_state to authenticated;

-- ---------- 정책: dev_audit (개발자만 읽기) ----------
drop policy if exists audit_select on public.dev_audit;
create policy audit_select on public.dev_audit for select to authenticated
  using (public.is_developer());
grant select on public.dev_audit to authenticated;

-- ---------- 사진 저장소 (비공개 버킷, 512KB, webp/jpeg 만) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('class-photos', 'class-photos', false, 524288, array['image/webp','image/jpeg'])
on conflict (id) do update
  set public = false, file_size_limit = 524288, allowed_mime_types = array['image/webp','image/jpeg'];

drop policy if exists cp_insert on storage.objects;
create policy cp_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'class-photos'
    and public.is_member()
    and (storage.foldername(name))[1] = auth.uid()::text
    and (select count(*) from storage.objects o
          where o.bucket_id = 'class-photos'
            and (storage.foldername(o.name))[1] = auth.uid()::text) < 50   -- 사진 20장 x 2(원본+썸네일) + 여유
  );

create policy cp_select on storage.objects for select to authenticated
  using (bucket_id = 'class-photos' and public.is_member());

drop policy if exists cp_delete on storage.objects;
create policy cp_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'class-photos'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_developer())
  );

-- ---------- [1] 반 코드 설정 (여기만 고치세요) ----------
do $$
declare v text := 'CHANGE-ME-길고-어려운-반-코드';
begin
  if v like 'CHANGE-ME%' then
    raise notice '[1] 반 코드가 그대로라서 건너뛰었어요 (이미 설정했다면 괜찮아요)';
  elsif char_length(v) < 14 then
    raise exception '반 코드는 14자 이상이어야 해요';
  else
    insert into public.class_secret (id, code_hash) values (1, extensions.crypt(v, extensions.gen_salt('bf')))
    on conflict (id) do update set code_hash = excluded.code_hash;
  end if;
end $$;

-- ---------- [2] 개발자 코드 설정 (반 코드와 다르게, 여기만 고치세요) ----------
do $$
declare v text := 'CHANGE-ME-개발자-전용-코드-따로';
begin
  if v like 'CHANGE-ME%' then
    raise notice '[2] 개발자 코드가 그대로라서 건너뛰었어요 (설정 전에는 아무도 개발자가 될 수 없어요)';
  elsif char_length(v) < 14 then
    raise exception '개발자 코드는 14자 이상이어야 해요';
  else
    insert into public.dev_secret (id, code_hash) values (1, extensions.crypt(v, extensions.gen_salt('bf')))
    on conflict (id) do update set code_hash = excluded.code_hash;
  end if;
end $$;

-- ---------- [3] SQL 로 직접 개발자 지정/해제 (코드 없이, 필요할 때만) ----------
-- update public.members set role = 'developer' where user_id = '여기에-user-id';
-- update public.members set role = 'member'    where user_id = '여기에-user-id';

notify pgrst, 'reload schema';
