-- Image Text Editor Database Schema
-- Run this in your Supabase SQL Editor

-- Enable necessary extensions
create extension if not exists "uuid-ossp";

-- Create projects table
create table if not exists projects (
  project_id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  name text not null default 'Untitled Project',
  status text check (status in ('new','processing','ready','rendering','completed','failed')) default 'new',
  input_images jsonb default '[]'::jsonb,
  output_images jsonb default '[]'::jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  metadata jsonb default '{}'::jsonb
);

-- Create regions table
create table if not exists regions (
  region_id uuid primary key default gen_random_uuid(),
  project_id uuid references projects(project_id) on delete cascade,
  image_url text not null,
  bounding_box jsonb not null, -- {x,y,w,h,rotation, polygon?: [[x,y]...]}
  extracted_text text,
  style_attributes jsonb default '{}'::jsonb, -- {font_family,size_pt,color_hex,alignment,rotation}
  edited_text text,
  status text check (status in ('detected','edited','skipped')) default 'detected',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Create user_quotas table for rate limiting
create table if not exists user_quotas (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan text check (plan in ('free','pro')) default 'free',
  renders_used integer default 0,
  renders_limit integer default 5,
  period_start timestamptz default now(),
  period_end timestamptz default (now() + interval '1 month'),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Create indexes for better performance
create index if not exists idx_projects_user_id on projects(user_id);
create index if not exists idx_projects_status on projects(status);
create index if not exists idx_projects_created_at on projects(created_at desc);
create index if not exists idx_regions_project_id on regions(project_id);
create index if not exists idx_regions_status on regions(status);
create index if not exists idx_user_quotas_user_id on user_quotas(user_id);

-- Create updated_at trigger function
create or replace function update_updated_at_column()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

-- Add triggers for updated_at
drop trigger if exists update_projects_updated_at on projects;
create trigger update_projects_updated_at
  before update on projects
  for each row
  execute function update_updated_at_column();

drop trigger if exists update_regions_updated_at on regions;
create trigger update_regions_updated_at
  before update on regions
  for each row
  execute function update_updated_at_column();

drop trigger if exists update_user_quotas_updated_at on user_quotas;
create trigger update_user_quotas_updated_at
  before update on user_quotas
  for each row
  execute function update_updated_at_column();

-- Row Level Security (RLS) Policies
alter table projects enable row level security;
alter table regions enable row level security;
alter table user_quotas enable row level security;

-- Projects policies
create policy "Users can view their own projects"
  on projects for select
  using (auth.uid() = user_id);

create policy "Users can create their own projects"
  on projects for insert
  with check (auth.uid() = user_id);

create policy "Users can update their own projects"
  on projects for update
  using (auth.uid() = user_id);

create policy "Users can delete their own projects"
  on projects for delete
  using (auth.uid() = user_id);

-- Regions policies (access via project ownership)
create policy "Users can view regions of their projects"
  on regions for select
  using (
    exists (
      select 1 from projects
      where projects.project_id = regions.project_id
      and projects.user_id = auth.uid()
    )
  );

create policy "Users can create regions for their projects"
  on regions for insert
  with check (
    exists (
      select 1 from projects
      where projects.project_id = regions.project_id
      and projects.user_id = auth.uid()
    )
  );

create policy "Users can update regions of their projects"
  on regions for update
  using (
    exists (
      select 1 from projects
      where projects.project_id = regions.project_id
      and projects.user_id = auth.uid()
    )
  );

create policy "Users can delete regions of their projects"
  on regions for delete
  using (
    exists (
      select 1 from projects
      where projects.project_id = regions.project_id
      and projects.user_id = auth.uid()
    )
  );

-- User quotas policies
create policy "Users can view their own quotas"
  on user_quotas for select
  using (auth.uid() = user_id);

create policy "Users can create their own quota record"
  on user_quotas for insert
  with check (auth.uid() = user_id);

create policy "Users can update their own quotas"
  on user_quotas for update
  using (auth.uid() = user_id);

-- Function to reset quotas monthly (call via cron or manually)
create or replace function reset_monthly_quotas()
returns void as $$
begin
  update user_quotas
  set
    renders_used = 0,
    period_start = now(),
    period_end = now() + interval '1 month'
  where period_end < now();
end;
$$ language plpgsql security definer;

-- Function to initialize user quota on signup
create or replace function handle_new_user()
returns trigger as $$
begin
  insert into user_quotas (user_id, plan, renders_limit)
  values (new.id, 'free', 5);
  return new;
end;
$$ language plpgsql security definer;

-- Trigger to auto-create quota record for new users
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function handle_new_user();

-- Storage bucket setup (run these separately in Supabase dashboard or via API)
-- INSTRUCTIONS:
-- 1. Go to Storage in Supabase dashboard
-- 2. Create bucket: 'uploads' (public: false)
-- 3. Create bucket: 'outputs' (public: false)
-- 4. Set up policies for authenticated users to upload/read their own files

-- Example policies for uploads bucket:
-- CREATE POLICY "Authenticated users can upload" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'uploads' AND auth.uid()::text = (storage.foldername(name))[1]);
-- CREATE POLICY "Users can read their own uploads" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'uploads' AND auth.uid()::text = (storage.foldername(name))[1]);

-- Example policies for outputs bucket:
-- CREATE POLICY "Service role can write outputs" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'outputs');
-- CREATE POLICY "Users can read their own outputs" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'outputs' AND auth.uid()::text = (storage.foldername(name))[1]);
