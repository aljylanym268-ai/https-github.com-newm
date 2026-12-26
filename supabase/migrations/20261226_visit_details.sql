-- =====================================================================
-- MISAR — سجل تفاصيل الزيارات (مين فتح، كام مرة، من فين، إيه صفحة)
-- يُشغَّل في Supabase Dashboard → SQL Editor
-- =====================================================================

create table if not exists public.visit_details (
    id          bigint generated always as identity primary key,
    user_id     uuid references auth.users(id) on delete set null,
    name        text,
    account_type text,
    phone       text,
    governorate text,
    center      text,
    page        text,
    ip_address  text,
    user_agent  text,
    device      text,
    created_at  timestamptz not null default now()
);

create index if not exists idx_visit_details_created_at on public.visit_details (created_at desc);
create index if not exists idx_visit_details_user_id on public.visit_details (user_id);
create index if not exists idx_visit_details_phone on public.visit_details (phone);
create index if not exists idx_visit_details_ip on public.visit_details (ip_address);

-- حماية: القراءة للمؤسس فقط، والكتابة عبر service role (Edge Function) فقط
alter table public.visit_details enable row level security;

drop policy if exists "founder_read_visit_details" on public.visit_details;
create policy "founder_read_visit_details"
    on public.visit_details for select
    to authenticated
    using (
        exists (
            select 1 from public.user_data ud
            where ud.id = auth.uid() and ud.account_type = 'founder'
        )
    );

-- لا سياسات insert/update/delete: الكتابة فقط عبر Edge Function (service role)

-- حذف الكل (للمؤسس) يتم عبر Edge Function misar-visit-counter
