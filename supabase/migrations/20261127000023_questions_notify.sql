-- 2026-11-27 (Sam's voice note 00:42 EET): brief questions carry context and an input type; answers can be files;
-- the scan screen can email the visitor when the brief is ready. Additive only: new nullable columns and one index.

-- Questions: "why we ask" stays in `why`; these add the check it moves, an example answer and the input the page shows.
alter table public.customer_questions add column if not exists check_id text;          -- score check id (score.ts), e.g. 'numbers'
alter table public.customer_questions add column if not exists example text;           -- a concrete example answer
alter table public.customer_questions add column if not exists answer_type text;       -- text | number | url | file | yes_no | choice
alter table public.customer_questions add column if not exists unit text;              -- for number questions: customers, EUR, downloads...
alter table public.customer_questions add column if not exists answer_file_id uuid;    -- scan_files row when the answer is a file
do $$ begin
  alter table public.customer_questions add constraint customer_questions_answer_type_check
    check (answer_type is null or answer_type in ('text','number','url','file','yes_no','choice'));
exception when duplicate_object then null; end $$;

-- A file given as an answer (proof, a photo) lives with the scan's other files, linked to its question.
alter table public.scan_files add column if not exists question_id uuid references public.customer_questions(id) on delete set null;

-- "Email me when it's ready": one address per scan, one email, a single-use claim nonce (hash only) for the magic link.
alter table public.scans add column if not exists notify_email text check (notify_email is null or char_length(notify_email) <= 254);
alter table public.scans add column if not exists notify_requested_at timestamptz;
alter table public.scans add column if not exists notify_sent_at timestamptz;
alter table public.scans add column if not exists notify_claim_hash text;
create index if not exists scans_notify_pending_idx on public.scans (notify_requested_at) where notify_email is not null and notify_sent_at is null;

notify pgrst, 'reload schema';
