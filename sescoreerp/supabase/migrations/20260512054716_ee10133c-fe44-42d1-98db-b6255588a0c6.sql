create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('reports-run-every-5min') where exists (select 1 from cron.job where jobname='reports-run-every-5min');

select cron.schedule(
  'reports-run-every-5min',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := 'https://project--0d68d65b-2769-4d5a-be73-c89bf5b55417.lovable.app/api/public/hooks/reports-run',
    headers := jsonb_build_object(
      'Content-Type','application/json',
      'apikey','eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlqeXppZG1pb3pldXhlbWZmcmZmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzgyNTc5MjEsImV4cCI6MjA5MzgzMzkyMX0.8q3EzT62J4NS1xH-uUdh5mn4KwHTSjZTxVW9Bn3Xc5Y'
    ),
    body := '{}'::jsonb
  );
  $$
);
