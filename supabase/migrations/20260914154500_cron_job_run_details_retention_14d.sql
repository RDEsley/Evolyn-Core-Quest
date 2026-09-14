-- Retain only 14 days of pg_cron execution history. Scheduling by a stable
-- job name is idempotent and does not change the reminder dispatcher.
select cron.schedule(
  'evolyn-cron-job-run-details-retention',
  '17 4 * * *',
  $$delete from cron.job_run_details
    where coalesce(end_time, start_time) < (now() - interval '14 days');$$
);
