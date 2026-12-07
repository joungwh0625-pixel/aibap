-- R3b S4 — 알러지 성분 DB화 (위스키 GH ⑥). G0 triage #1(implies 관계)·#7(키 라이프사이클).
-- 기존 8키 불변 유지 + 한국 표시대상 신규 14키. implies = 상위 통합키(새우→갑각류 등) — 충돌/제외 비교는 양방향 확장.

create table if not exists public.allergens (
  key        text primary key,
  label      text not null,
  grp        text not null,            -- 온보딩 그룹핑 [#11]
  implies    text[] not null default '{}',
  sort       int not null default 0,
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);

-- key 불변 + 사용 중(아이/레시피) 키 실삭제 금지 [#7]
create or replace function public.allergens_guard()
returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and new.key <> old.key then
    raise exception 'key는 변경할 수 없습니다(데이터 참조 불변)';
  end if;
  if tg_op = 'DELETE' then
    if exists (select 1 from public.children c where c.allergies @> array[old.key])
       or exists (select 1 from public.recipes r where r.allergen_flags @> array[old.key]) then
      raise exception '아이 또는 레시피가 사용 중인 성분은 삭제할 수 없습니다. 비활성화하세요';
    end if;
    return old;
  end if;
  return new;
end $$;
drop trigger if exists trg_allergens_guard on public.allergens;
create trigger trg_allergens_guard before update or delete on public.allergens
  for each row execute function public.allergens_guard();

alter table public.allergens enable row level security;
drop policy if exists allergens_read on public.allergens;
create policy allergens_read on public.allergens for select using (true); -- 표시층은 비활성 포함 전체 로드 [#7]
drop policy if exists allergens_admin_write on public.allergens;
create policy allergens_admin_write on public.allergens
  for all using (public.is_admin()) with check (public.is_admin());

-- add_child_allergen v2 — 등록된 키만 수용 [#7]
create or replace function public.add_child_allergen(p_child_id uuid, p_allergen text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.allergens where key = p_allergen) then
    raise exception '등록되지 않은 알러지 성분입니다: %', p_allergen;
  end if;
  update public.children
     set allergies = (select array(select distinct e from unnest(allergies || array[p_allergen]) e))
   where id = p_child_id and user_id = auth.uid();
end $$;

-- 시드: 한국 식품 표시대상 22종 = 기존 8키 재사용 + 신규 14키 [#1]
insert into public.allergens (key, label, grp, implies, sort) values
  ('wheat',     '밀',       '곡류', '{}', 0),
  ('buckwheat', '메밀',     '곡류', '{}', 1),
  ('egg',       '계란',     '알류·유제품', '{}', 10),
  ('milk',      '우유',     '알류·유제품', '{}', 11),
  ('soy',       '대두',     '콩·견과', '{}', 20),
  ('peanut',    '땅콩',     '콩·견과', '{}', 21),
  ('nut',       '견과(호두·잣 등)', '콩·견과', '{}', 22),
  ('walnut',    '호두',     '콩·견과', '{nut}', 23),
  ('pinenut',   '잣',       '콩·견과', '{nut}', 24),
  ('fish',      '생선',     '해산물', '{}', 30),
  ('mackerel',  '고등어',   '해산물', '{fish}', 31),
  ('crustacean','갑각류',   '해산물', '{}', 32),
  ('shrimp',    '새우',     '해산물', '{crustacean}', 33),
  ('crab',      '게',       '해산물', '{crustacean}', 34),
  ('squid',     '오징어',   '해산물', '{}', 35),
  ('shellfish', '조개류(굴·전복·홍합)', '해산물', '{}', 36),
  ('pork',      '돼지고기', '육류', '{}', 40),
  ('chicken',   '닭고기',   '육류', '{}', 41),
  ('beef',      '쇠고기',   '육류', '{}', 42),
  ('peach',     '복숭아',   '과일·채소', '{}', 50),
  ('tomato',    '토마토',   '과일·채소', '{}', 51),
  ('sulfite',   '아황산류', '기타', '{}', 60)
on conflict (key) do nothing;
