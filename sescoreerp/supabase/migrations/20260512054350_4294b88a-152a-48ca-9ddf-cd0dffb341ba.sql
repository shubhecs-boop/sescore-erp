insert into storage.buckets (id, name, public) values ('reports', 'reports', false)
on conflict (id) do nothing;

create policy "reports admin read" on storage.objects
  for select to authenticated
  using (bucket_id = 'reports' and (
    public.is_admin(auth.uid()) or public.has_role(auth.uid(),'accounts'::app_role)
  ));

create policy "reports admin write" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'reports' and (
    public.is_admin(auth.uid()) or public.has_role(auth.uid(),'accounts'::app_role)
  ));

create policy "reports admin delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'reports' and public.is_admin(auth.uid()));
