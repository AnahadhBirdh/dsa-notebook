# Batch join codes

Run the batch-code migration before opening the join form. A batch administrator chooses the batch and uses the Supabase SQL Editor to issue a code. Share it privately with the intended batch. The app stores only a digest and an expiry, and joining leaves score sharing up to each student.

The following creates a random reusable code for 25B2, valid for seven days. Running it again replaces the previous code for new joins. Existing memberships remain active.

```sql
with new_code as materialized (
  select replace(gen_random_uuid()::text, '-', '') as code
), saved as (
  insert into public.batch_join_codes (batch_code, code_digest, expires_at)
  select '25B2', sha256(convert_to(code, 'UTF8')), now() + interval '7 days'
  from new_code
  on conflict (batch_code) do update
    set code_digest = excluded.code_digest, expires_at = excluded.expires_at
  returning batch_code, expires_at
)
select saved.batch_code, new_code.code as join_code, saved.expires_at
from saved cross join new_code;
```

To stop new joins without affecting enrolled members, set that batch code's expiry to the current time from the SQL Editor. A code may be reused by multiple classmates while valid. It cannot move someone out of an existing batch.

Custom codes may contain 8–32 ASCII letters or digits and are case insensitive. Store the digest of the lowercase code. Pick a code that is unrelated to the batch name. Attempts are limited to five submissions per signed-in account per 15-minute window. Rotating a code does not remove members.
