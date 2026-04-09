-- Categories table
create table if not exists categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  icon text not null default '◆',
  color text not null default '#6366F1',
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

-- Tasks table
create table if not exists tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  source text not null default 'Manual',
  source_account text,
  category_id uuid references categories(id) on delete set null,
  done boolean not null default false,
  date date not null default current_date,
  source_ref text,
  created_at timestamptz not null default now()
);

-- Connected accounts table
create table if not exists connected_accounts (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  email text,
  label text,
  access_token text not null,
  refresh_token text,
  token_expires_at timestamptz,
  scopes text,
  created_at timestamptz not null default now()
);

-- Sync log table
create table if not exists sync_log (
  id uuid primary key default gen_random_uuid(),
  source text not null,
  account_id uuid references connected_accounts(id) on delete set null,
  status text not null,
  tasks_found integer default 0,
  tasks_added integer default 0,
  error_message text,
  synced_at timestamptz not null default now()
);

-- Seed default categories (only if empty)
insert into categories (name, icon, color, sort_order)
select * from (values
  ('Work', '◆', '#3B82F6', 0),
  ('Personal', '●', '#22C55E', 1),
  ('Urgent', '▲', '#EF4444', 2),
  ('Follow-up', '→', '#8B5CF6', 3),
  ('Someday', '◇', '#94A3B8', 4)
) as v(name, icon, color, sort_order)
where not exists (select 1 from categories);
