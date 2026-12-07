-- Dec 7 2026: HR picks a shift pattern for each job posting (full, part, part_weekday, office, relief).
alter table job_postings add column if not exists shift_pattern text
  check (shift_pattern is null or shift_pattern in ('full', 'part', 'part_weekday', 'office', 'relief'));
