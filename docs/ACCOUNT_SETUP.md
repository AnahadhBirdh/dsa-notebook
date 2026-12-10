# Account setup

The account route is on the separate accounts branch. It keeps the guest learning experience and uses an owner-only profile while batch membership and leaderboard data are developed.

1. Create or select the project's Supabase instance and apply `supabase/migrations/202612090001_account_profiles.sql` using the SQL Editor or Supabase migrations. For a fresh project, use this migration for the account phase.
2. Enable Google under Authentication → Providers. In Google Cloud, use the Supabase callback URL shown in the provider panel as an authorized redirect URI. Put the Google client secret in Supabase.
3. In Supabase Authentication → URL Configuration, set the preview site's base URL as Site URL. Add the exact frontend callback URLs, for example `http://localhost:5173/?account=1` and `https://your-preview.example/?account=1`.
4. For local testing, put these frontend variables in `.env.local`. For a separate Vercel preview, set equivalent Preview environment variables.
   ```dotenv
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
   ```
   Projects using a legacy anon key can set `VITE_SUPABASE_ANON_KEY` instead. Keep service-role credentials out of all frontend variables.
5. Start the app, visit `/#/profile`, and sign in. Save a name, batch, and optional practice usernames. Reload and confirm the values persist. Toggle the visibility preference, save, and confirm it survives a reload. Sign out and confirm learning still opens. Use a second account to verify it cannot read or modify the first account's row.

Profile fields are the only app data written to Supabase in this slice. Batch is a display value and grants no access. Classmate and leaderboard screens use sample data until verified batch membership and progress sync are implemented. My Notes stays local.
