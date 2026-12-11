# CashOrbit

Track income, money lent and borrowed, repayments, overdue amounts and bank accounts as living, animated flows.
Next.js 15 PWA with a Supabase backend (Postgres, Auth, Row Level Security). Data loads through Supabase's
**GraphQL** endpoint in one request, with an automatic REST fallback.

## Set up (10 minutes)

1. **Create a Supabase project** at supabase.com.
2. **Create the tables:** open *SQL Editor*, paste all of `supabase/schema.sql`, press *Run*.
3. **GraphQL:** it is on by default (`/graphql/v1`). Nothing to do. If it is ever off, the app uses REST.
4. **Keys:** copy `.env.example` to `.env.local` and fill in *Project URL* and *anon public key* (Project Settings > API).
5. **Sign-in:** the app has one login, set by `APP_EMAIL` and `APP_PASSWORD` in `.env.local` (and in Vercel). They are server-only, so they never reach the browser. Change them any time. In Supabase, go to *Authentication > Providers > Email* and switch off "Confirm email" so the first login can create your user. Once signed in, you stay signed in on that device until you press Sign out (Accounts tab).
   If you later change `APP_EMAIL`, a new Supabase user (with empty data) is created, so keep the email and change only the password if you want to keep your data. For a password change, also update that user's password in Supabase (*Authentication > Users*).
6. Run it:
   ```
   npm install
   npm run dev      # http://localhost:3000
   npm test         # checks the money maths against your spreadsheets
   ```
7. Sign in, then **Accounts > Load my spreadsheet data** to import your two spreadsheets.
   Or do it in SQL: open `supabase/seed.sql`, put your `APP_EMAIL` on the `EDIT ME` line, and run it in the SQL Editor (safe to run twice).

## Install as a real app (no browser bar)

On Android open the site in Chrome, menu (three dots) > **Install app** (not "Add to Home screen"). On iPhone use Share > **Add to Home Screen**.
If you installed an older version, remove that icon first and install again, because the phone caches the app settings from install time.
The app then opens full screen with no address bar. The browser bar only appears when it is opened inside Chrome or from a shortcut.
In development the "N" badge is hidden; for the best test run `npm run build && npm start`.

## Deploy and install

- Push to GitHub, import in **Vercel**, add the two env vars, deploy.
- Open the URL on your phone: Android/Chrome shows **Install CashOrbit**; on iPhone use Share > Add to Home Screen.
- It works offline for the app shell; money data always comes live from Supabase.

## Ask CashOrbit (Groq commands)

Tap the sparkle button in the header and type or say a command, for example:
`Lent 50k to Ravi, due next Friday`, `Suhail Nana paid back 20000`, `Transfer 100000 from cash to Commercial Bank`, `What is overdue?`

- Add `GROQ_API_KEY` to `.env.local` (and Vercel). Optional `GROQ_MODEL` (default `openai/gpt-oss-120b`).
- It is light: no SDK, one request to Groq's tool-calling API from `app/api/command/route.ts`. The tool list is in `lib/commands.ts`.
- It looks things up in your real database before answering (fuzzy name search, open loans, balances), so "settled with suhail nana" finds Suhail Nana even with typos, and works out what is open.
- Groq only proposes actions. You see each one ("Will do: ...") and tap **Confirm** before anything is saved. Deleting also needs that confirm.
- Only signed-in users can call the route, so your Groq key stays private. Amounts like `50k` and `1.5 lakh` are understood.
- To add a new command, add a tool in `lib/commands.ts` and a case in `components/CommandSheet.tsx`.

## Safety

Every table has Row Level Security (`user_id = auth.uid()`), so each signed-in person only ever sees their own rows.
Only the public anon key is used in the browser. Never put the `service_role` key in this project.

## Structure

```
app/          screens (Next.js App Router) and app/api/login
components/   UI pieces: FlowGraph, Sheets, TabBar shell, PWA banners
contexts/     data.tsx (state + Supabase mutations), ui.tsx (toast + sheets)
lib/          model.ts (money maths), format.ts, supabase.ts, graphql.ts
data/         seed.ts (your spreadsheet entries)
types/        shared TypeScript types
styles/       globals.css
public/       manifest, service worker, icons, brand/ logos
scripts/      model-test.ts (npm test)
supabase/     schema.sql
```
