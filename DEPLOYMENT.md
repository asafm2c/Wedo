# Deployment (not deployed anywhere yet)

Target: Supabase project (EU region; check Israeli data-residency needs with counsel) · rsvp-web on Vercel or similar · workers as a long-running Node service (Fly.io/Railway/Render) or Supabase Edge Functions + pg_cron for ticks · Expo EAS Build for iOS/Android dev builds and store builds.

Steps when the owner approves accounts:
1. Create Supabase project; apply migrations 0001+ (NOT 0000 shim) with the Supabase CLI.
2. Enable Phone auth with an SMS provider; set OTP rate limits.
3. Deploy rsvp-web with anon key (switch lib/db.ts to Supabase RPC); add shared rate limiter.
4. Deploy worker with service-role key; schedule `scheduleReminders` hourly.
5. EAS: `eas build --profile development` for both platforms; real-device testing of contacts permission and swipe.
Nothing here has been executed. No paid accounts were opened.
