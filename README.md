# Digital Queue Token System

### Queue progress and early alerts

My Token shows your current position and progress to the front. The browser remembers the first observed number ahead for each ticket. Progress is the percentage of those places cleared, rounded down. If nobody is ahead, progress is 100%. Wait for a counter call before proceeding.

With exactly one visitor ahead, the customer sees **You’re next** and gets a shorter alert where supported. New background subscriptions also receive a reminder when the queue moves to this position. For a subscription enabled before Stage 10, turn background alerts off and back on. The reminder can be skipped if multiple counters advance the queue quickly. The actual counter call remains separate.

Use **My Token → Test notification** even without joining. This checks the device locally and does not send a server push or change the queue. To demonstrate progress, join the same service in three separate browser profiles. Cancel the first ticket to trigger the third visitor’s reminder. Cancel the second to reach 100%. Leave the test queue afterwards.

### Organisation Settings

Sign in to [Admin](https://myqueuetoken.web.app/#admin), choose **Organisation Settings** and enter a public name (up to 80 characters). The address (up to 160 characters) and logo are optional. Select a PNG, JPEG or WebP file up to 5 MB. Preview the result and choose **Save changes**. **Remove logo** restores the ticket symbol after saving.

The browser resizes the logo to fit within 256 × 256 pixels. A single Supabase row stores all three fields. The shared React component in [Brand.tsx](src/Brand.tsx) listens for changes through Realtime. Updates appear in the customer, staff, admin and display interfaces, login forms and QR poster. Reprint physical posters after changes. The QR destination stays the same. Installed app icons and push notification icons are static assets.

### Background notifications

On Android, open the HTTPS site in a supported browser. On iPhone or iPad with iOS or iPadOS 16.4 or newer, choose **Share → Add to Home Screen** and launch from that icon **before joining**. Safari and the Home Screen app can have separate saved tokens.

Join a queue, then select **My Token → Enable background alerts → Allow**. Repeat for each token you want to follow. The notification may show your token and counter on the lock screen. Turn alerts off from the same card. Joining and foreground alerts still work without push permission.

To test on a phone, enable notifications and lock the phone. Have staff call your test token. Tap the notification to open My Token. Check notification permissions, lock-screen previews, volume, vibration, battery restrictions and Focus or Do Not Disturb if it does not alert as expected.

### Waiting-room screen

Open [Display Screen](https://myqueuetoken.web.app/#display) in a separate browser profile on the TV or projector. No login is needed. Choose **Start display** and then **Full screen**. Move the pointer, tap or press a key to reveal the controls for four seconds. Keyboard controls remain visible while focused. **Mute** silences announcements and **Exit display** returns to the start screen.

The header uses IST and the saved organisation details. The QR opens the same site's Join Queue page. Queue status uses the visitor wait formula for the next arrival. More than four services rotate in groups every ten seconds. Recent calls reset at midnight IST. Demo tokens are excluded.

Both admin links open **Dashboard** after sign-in. Use the sidebar (Menu on phones) for Services, Counters, Staff Management, QR Poster, Display Screen and Sign Out. Display Screen opens in a new tab.

The overview appears only for today's real data. Waiting and serving include ongoing visits from previous days. Called tokens appear at their counters but count as being served only after Start service. Served and no-show counts use the time the visit finished in India. Recalls remove tokens from no-shows. Reports and CSV group visits by their original issue date, so overnight visits can give different totals.

Staff sign in at [My Counter](https://myqueuetoken.web.app/#staff). **Display Screen** opens a separate tab. Choose **Start display** there to enable announcements. **Sign Out** ends the staff session. Waiting and today’s recallable no-shows are shared across the service. Served today counts real tokens completed at this counter since midnight in India. The service timer uses the saved start time so it survives a refresh.

Customers see **Join Queue**, **My Token** and **Display Screen** in the same tab. Choose **Exit display** to bring the navigation back. Personal alerts work across all three sections. The display's Mute control silences public announcements. Personal alerts remain enabled. Standalone TV links have no personal alerts. Opening the home page or scanning the QR code in the same browser automatically shows My Token if a saved token is waiting, called or being served. Select Join Queue to join another service.

A final-year B.Tech ECE project for one organisation with several first-come, first-served queues. Visitors can use a phone browser or ask staff for a walk-in token. The project connects live queue operations with the Erlang C model used in telephone traffic engineering.

**Public site** · [Join](https://myqueuetoken.web.app/#join) · [My token](https://myqueuetoken.web.app/#token) · [Staff](https://myqueuetoken.web.app/#staff) · [Display](https://myqueuetoken.web.app/#display) · [Admin](https://myqueuetoken.web.app/#admin) · [Dashboard](https://myqueuetoken.web.app/#dashboard)

## Run the existing project

The hosted site works with the laptop and development server switched off. Use the public site for the QR demonstration. A phone interprets localhost as the phone itself.

For development, use Node.js 24 and npm. Run these commands in the project directory.

```powershell
npm ci
npm run dev
```

Open the URL Vite prints. To use the original local address, run `npm run dev -- --host 127.0.0.1 --port 5180`. The existing local and hosted builds share a Supabase database. Joining from either one creates a real token. Browser storage is separate for each site, port and browser profile.

The local files `.env.staff.local`, `.env.counters.local` and `.env.admin.local` contain this installation’s private demo logins. Keep them off slides, out of Git and out of any shared zip. The current assignment is shown under Staff Management. Use separate browser profiles for staff and admin because tabs on the same origin share the login. Use accounts with working email addresses and rotate demonstration credentials before real use.

## Set up a fresh installation

Skip this section for the configured project. The numbered scripts are one-time setup scripts.

1. Create an empty Supabase project. In Authentication → Sign In / Providers, disable **Allow new users to sign up**. Leave email/password login available. Visitors never need a Supabase Auth account.
2. In SQL Editor, run these files in order. Keep the private schema out of the exposed Data API schemas.

| File | Purpose |
| --- | --- |
| [01_tables.sql](database/01_tables.sql) | Tables, indexes, grants, row-level security, state trigger and Realtime publication |
| [02_queue.sql](database/02_queue.sql) | Issue, cancel, call and counter functions |
| [03_admin.sql](database/03_admin.sql) | Admin checks, settings and staff assignments |
| [04_demo.sql](database/04_demo.sql) | Fees, Certificates, Enquiry, four usable counters and seven prior IST days of simulated history |
| [05_assignments.sql](database/05_assignments.sql) | Admin-only staff account list and live assignment changes |
| [06_staff_vault.sql](database/06_staff_vault.sql) | Supabase Vault storage, admin-only retrieval and cleanup on password changes or account deletion |
| [07_archive.sql](database/07_archive.sql) | Admin-only service and counter removal with token history preserved |
| [08_push.sql](database/08_push.sql) | Replace the project URL in the script first. Sets up private subscriptions, Vault keys and the pg_net call trigger |
| [09_organisation.sql](database/09_organisation.sql) | Organisation details, admin-only updates and Realtime. After creating an admin and staff account, run [organisation.sql](database/tests/organisation.sql) to verify access in a rolled-back transaction. |
| [10_next.sql](database/10_next.sql) | Replace the project URL as in step 08. Queues a separate reminder at one person ahead. Test with [next.sql](database/tests/next.sql) in SQL Editor. |

3. Create the first administrator privately from Authentication → Users. Use **Add user**, choose email/password and confirm the account. Copy the admin user's UUID and run the following once in SQL Editor with that UUID substituted.

```sql
insert into public.staff (user_id, role, counter_id)
values ('REPLACE_WITH_ADMIN_UUID', 'admin', null);
```

4. Copy `.env.example` to `.env.local` and fill in the project's URL and publishable key from Supabase Connect. Restart Vite after any change. The source zip intentionally excludes private logins and local environment files.

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
```

Only these two browser-safe values are required. Never use a service-role key, secret API key, database password or login password in a VITE_ variable. The frontend bundle exposes those variables.

5. Deploy the server function from the project folder with the Supabase CLI using **supabase login** and **supabase functions deploy create-staff --project-ref YOUR_PROJECT_REF**. The function verifies the bearer token with Auth, checks the admin role and creates a confirmed staff login. The privileged key stays in Supabase. Sign in as admin, open **Staff Management → Create staff account**, enter an email and a unique password of at least eight characters, select a counter and click **Create account**. Use an email controlled by that employee and share the password privately. No invitation is sent. For an existing staff login choose Reset password. Show password reveals only the new value while typing. In Staff Management, Show password fetches one encrypted copy from Supabase Vault. It hides after 30 seconds or on a tab change. Admin-created and reset passwords are saved automatically. Reset any older login without a saved copy. External password changes invalidate the saved copy. An admin or privileged database owner can access these reusable credentials. Use unique passwords for this project and protect the admin account. Update any private offline credential records after a reset. If assignment fails after creation, edit the unassigned account. Choose **Unassigned** to remove counter access. Only the database owner can bootstrap the admin role.
6. Verify the supabase_realtime publication contains services, counters, tokens and staff. The scripts add these tables. Keep token_secrets private. Test a join in a separate browser before printing posters.
7. Update the VAPID subject URL in [token-push](supabase/functions/token-push/index.ts) to your HTTPS site. Run `supabase functions deploy token-push --project-ref YOUR_PROJECT_REF` from the project root using the included supabase/config.toml. GET initializes the key pair in Vault and returns only the public key. POST requires a random, single-use delivery ID generated by the database. Keep the signing key and service role on the server. Run [push.sql](database/tests/push.sql) in SQL Editor to test permissions, delivery IDs and cleanup in a rolled-back transaction.

### Removing a service or counter

In Admin → Services or Counters, choose **Delete**, check the name and confirm. Cancel or Escape makes no changes. Finish any called or serving token before deleting a counter. Its staff keep their logins and become unassigned. Before removing a service, close it to new arrivals, finish its queue and move or delete its counters. Handle any remaining recalls first.

Deletion closes the record and marks it as archived. Names and prefixes stay reserved. Old tickets, reports and CSV exports keep their references. Use **Edit** to close a service or counter temporarily.

### Removing a staff login

In Admin → Staff Management, select **Delete account**. Review the email and assigned counter. Cancel or Escape keeps the account. Confirming **Delete account** permanently removes the Supabase Auth login, assignment and saved Vault password. The desk, active queue and past tokens remain. If that desk needs a replacement, assign another staff member. Any separately saved local password copies must be removed manually. Use **Edit → Unassigned** to suspend counter access while retaining the login.

## Architecture

```text
Phone browser      Staff browser      TV browser      Admin browser
       \                |                 |                /
          React + TypeScript pages served by Firebase Hosting
                                |
                       Supabase JS client
           +--------------------+----------------------+
           |                    |                      |
   Auth and sessions     Data API and RPC        Realtime events
           |                    |                      |
           +----------- PostgreSQL with RLS -----------+
```

Vite builds the static site. Tailwind CSS and plain CSS handle layout. Firebase Hosting serves only the contents of dist over HTTPS. Supabase provides the database, email/password sign-in and change notifications. Hash routes work on a static host without a server router. Recharts and qrcode.react load with the pages that need them.

- [Visitor.tsx](src/Visitor.tsx) and [queue.ts](src/queue.ts) read service availability, waiting counts and the visitor’s saved tokens. Joining stores a random device ID and one token receipt per service in localStorage. The receipt contains the token ID and cancellation secret. The QR contains only the public Join address.
- [Staff.tsx](src/Staff.tsx) and [counter.ts](src/counter.ts) load the authenticated assignment and send actions to database functions. The database derives the counter from the logged-in user.
- [Display.tsx](src/Display.tsx) shows the most recent active call plus today’s five most recently called distinct tokens. **Start display** enables speech. Call again and Recall update called_at, so a new call is announced without duplicating the history row.
- [Admin.tsx](src/Admin.tsx) manages services, counters and assignments. [Poster.tsx](src/Poster.tsx) builds an A4 QR Poster from the current address. Open the hosted Admin page before printing.
- [Dashboard.tsx](src/Dashboard.tsx) loads reports only for admins. [readReport.ts](src/readReport.ts) requests one IST day and one is_demo value in pages of 500. [report.ts](src/report.ts) computes metrics and checks the selected dataset again during CSV export.
- [useLiveData.ts](src/useLiveData.ts) listens for Postgres Changes. A notification triggers a fresh read. The hook also reloads on reconnect and return to the tab, polls every five seconds during outages and periodically reconciles missed events. **Reconnecting** means the visible snapshot may be stale.

## Database and permissions

| Table | Key data | Access |
| --- | --- | --- |
| services | Name, unique prefix, default minutes, admission switch | Public read, admin settings |
| counters | Name, assigned service and open switch | Public read, admin settings, assigned staff can open or close their own desk |
| staff | Auth user ID, role and optional counter | Own row or admin read, admin assignment |
| tokens | Service, counter, daily number, IST date, state, timestamps, is_demo | Public read without personal data, writes via functions only |
| token_secrets | Token ID, random secret, device ID, optional push subscription and one-time job ID | No browser read or write grants |
| organisation | Public name, address and logo for one organisation | Anyone can read. Only admins can update. |

One service can have several counters. Each counter belongs to one service. RLS is enabled on all five tables. A visitor can issue a token through issue_token and cancel a waiting token through cancel_token with the matching secret. A null device ID is reserved for a staff-issued walk-in. The private functions validate permissions and use an empty search path with schema-qualified objects. Staff cannot change settings for another desk or obtain the account list. Admin functions check the caller’s role. Direct browser table writes are revoked.

### Token state diagram

```text
waiting ──call next──► called ──start service──► serving ──complete──► completed
   │                     │   ▲
   │                     │   └──── recall ─────┐
   │                     └──── no-show ──► no_show
   └──── leave queue ──► cancelled
```

The database trigger rejects every other state transition. **Call again** changes the timestamp while the token stays called. A no-show can be recalled on its queue date by a free, open counter serving that service.

### Concurrency, ordering and dates

- Issuance locks the service row while checking the device and choosing the next number. A unique constraint covers service, queue date, number and is_demo. Each service starts at 1 when the India date changes.
- A device may hold one waiting, called or serving token per service. Recall also checks this rule. An earlier day's unfinished queue drains before today's numbers.
- Call next locks the assigned desk, then selects the oldest waiting token in queue-date and number order with **FOR UPDATE SKIP LOCKED**. Another counter skips a row already claimed in an overlapping transaction. A partial unique index prevents two called or serving tokens at one desk.
- Closing a service stops admission but allows staff to drain the queue. Closing a counter stops it taking new calls. A current visitor can still be finished. A busy counter cannot change service.
- All operational reads and actions exclude demo tokens. The demo switch changes reporting only. Demo history is a fixed seven-day sample, so select one of the seeded dates even if the current date is much later.

## Calculations for the viva

### Live wait estimate

[wait.ts](src/wait.ts) uses the following rule.

```text
position = people waiting ahead + 1
minutes = position × average service minutes / open counters
```

The first waiting person has position 1. Before joining, the card uses the position of the next arrival. Count only open counters of that service. Use the mean of the last 20 completed real tokens for that service on today's IST queue date. With fewer than five completions, use the admin's default. Display the five-minute band starting at the estimate rounded down to a multiple of five. For example, position 6 with 4 minutes per visitor and 2 counters gives 12 minutes, displayed as **10 to 15 min**. With zero counters show **Waiting for a counter to open**. This estimate does not track how far a current service has progressed.

### Reporting

The date filter selects tokens by queue date in Asia/Kolkata. Arrivals count all issued tokens, including later cancellations. Hourly bars group by creation time. Service bars compare the number issued. The CSV has one row per selected token. The arrival column uses IST and the other timestamps carry their ISO offsets.

| Metric | Definition |
| --- | --- |
| Average wait | Mean of started_at minus created_at for completed visits |
| Average service time | Mean of finished_at minus started_at for completed visits |
| No-show rate | 100 × no_show / (completed + no_show), excluding waiting, called, serving and cancelled tokens |

A dash means there is no eligible sample. A recalled and completed token counts as a completion. The schema stores the current status and latest call time, so it cannot reconstruct every previous call or missed attempt.

### M/M/c and Erlang C

Select one service and one full IST arrival hour. The first M models independent Poisson arrivals with exponential interarrival times. The second M means exponential service durations. The c represents parallel counters working at the same mean rate. The steady-state model assumes constant rates, one first-come queue and no abandonment. In a telephone exchange, calls are arrivals and operators are servers. Here visitors and counters play the same roles.

```text
λ = all arrivals in the chosen one-hour interval, per hour
μ = 60 / mean completed service minutes, per counter per hour
c = distinct recorded counters for the selected arrivals
a = λ / μ                         (offered load in erlangs)
ρ = λ / (c × μ)                   (utilisation)
```

The app estimates c from the counters that handled the selected group because historical opening hours are not logged. Idle open desks may therefore be missed. A full hour, five or more completed visits, positive mean duration and at least one observed counter are needed. Otherwise the panel says **Not enough data**. The measured wait uses only completed visits in that arrival group.

For ρ ≥ 1, demand equals or exceeds capacity. There is no finite steady-state prediction. For ρ < 1 the [implementation](src/erlang.ts) uses an equivalent recurrence to avoid computing large factorials.

```text
B₀ = 1
Bᵢ = a × Bᵢ₋₁ / (i + a × Bᵢ₋₁)     for i from 1 to c
C = B(c) / (1 − ρ + ρ × B(c))      probability an arrival waits, B(c) is the final B value
Wq = 60 × C / (c × μ − λ)         predicted mean queue wait in minutes
```

The **what if** buttons change only the hypothetical counter count. They keep the observed rates fixed and never change real counter settings. The model predicts a long-run average. An individual visitor's estimate instead uses the current position. Scheduled arrivals, no-shows, varied service durations and small samples can make measured and theoretical waits differ. See the [Erlang C queueing model](https://www.abstractmicro.com/erlang/helppages/mod-c.htm).

## Tests and deployment

```powershell
npm test
npm run build
npm run preview
```

The Node tests cover wait bands, fallback, midnight IST, stable and unstable queues, hourly sampling, averages, data separation and CSV escaping. The build checks TypeScript before bundling. Preview serves the production files locally.

For database tests start Docker Desktop with Linux containers and run the following from PowerShell.

```powershell
.\database\tests\run.ps1
```

The script creates a disposable PostgreSQL 17 container with no network, builds a minimal local Auth substitute, applies the SQL and removes the container afterwards. Docker may need to download postgres:17-alpine first. The tests check an invalid transition, another visitor’s cancellation secret, duplicate devices, permissions, service closure, counter actions, simultaneous joins and simultaneous calls. The two concurrency tests deliberately hold locks in separate sessions. Never run local_only.sql or concurrency.sh against the hosted project.

Manual checks should cover joining from two browser profiles, cancelling the earlier token, refreshing the remaining ticket, going offline and reconnecting, repeat calls and recall, admin-only access, changes to live assignments, the demo switch, CSV row counts, printing and scanning. Use test records and avoid disrupting anyone in an active queue.

### Firebase Hosting

The site uses classic Firebase Hosting. [firebase.json](firebase.json) serves dist, and [.firebaserc](.firebaserc) selects myqueuetoken. The free web.app address includes HTTPS. The site uses no paid custom domain. Firebase and Supabase have separate free-plan quotas. See [Firebase Hosting usage](https://firebase.google.com/docs/hosting/usage-quotas-pricing).

To update this installation with the authorised Firebase account, install the Firebase CLI if necessary and run the following commands.

```powershell
npm install -g firebase-tools
firebase login
npm ci
npm test
npm run build
firebase deploy --only hosting --project myqueuetoken
```

For your own copy, use your own project ID in .firebaserc and the deploy command. Check the domain and the selected Supabase environment before publishing. Only deploy dist. Do not copy .env files into dist or public. Print a new QR Poster if the domain changes.

## Five-minute demonstration

### Before starting the timer

- Use [Admin](https://myqueuetoken.web.app/#admin) in a separate browser profile. Open **QR Poster** and print it or show it on a screen. You can also open the [public-address poster](Digital-Queue-QR.pdf) included with this project. Keep the demo dashboard ready in the same admin profile.
- Open [Staff](https://myqueuetoken.web.app/#staff) in another profile with the Counter 1 account. Make sure the counter is open and free. Rehearse on an empty queue. Existing visitors always go first. Never mark a real visitor absent just to clear the demo.
- Open [Display](https://myqueuetoken.web.app/#display) on the projector. Click **Start display**, check the speaker volume and use fullscreen if helpful. Keep the display visible.
- Use a phone with internet access and an optional second phone or private browser window. Keep the token page in the foreground. Avoid projecting passwords.

**If Fees already has someone waiting**, use an empty queue instead. For example, under Admin → Staff Management, edit the staff login and choose Counter 4 · Enquiry if available. Verify the staff screen shows Counter 4. Substitute Enquiry for Fees during the live steps, use Fees for the historical dashboard exercise and restore the original assignment after the demonstration. Changing an assignment does not change the login email.

| Time | Action and talking point |
| --- | --- |
| 0:00–0:40 | Explain the problem of physical queues. Scan the poster and show Fees, Certificates and Enquiry. No visitor registration is required. |
| 0:40–1:25 | Join Fees. Have a second visitor join the same service. Refresh the second ticket and show that its position survives. Enable sound again if prompted. |
| 1:25–2:10 | Click **Call next**. Show the first phone’s counter instruction, the spoken TV call and the second visitor's position change. Click **Call again**. |
| 2:10–3:00 | Mark your first test token **No-show**, then **Recall** it. Click **Start service** and **Complete**. Have the second visitor leave and confirm. Explain that invalid transitions are blocked in PostgreSQL. |
| 3:00–3:35 | Show the admin’s default service minutes, service switch, counter assignments and QR Poster. Explain how closing admissions still lets staff finish a queue. |
| 3:35–4:40 | Open Dashboard, turn **Demo data** on and choose 28 December 2026, Fees, 09:00–10:00 IST on this installation. Compare the predicted and measured waits. Try one, two and three counters. Explain why one is unstable. |
| 4:40–5:00 | Export the demo CSV, switch back to real data and show that the values change. Summarise the application of queueing theory and mention the limitations below. |

For the original demonstration sample, there were 320 tokens on 28 December 2026. The selected Fees hour had 20 arrivals and 19 completions. Two counters predicted 3.99 minutes versus 3.26 measured. Three predicted 0.53 minutes. A fresh seed uses random durations and dates, so other installations will differ.

**A useful closing line for the viva**  
“PostgreSQL decides who is next. Realtime tells every screen when the queue changes. Erlang C lets us estimate how adding a counter could reduce waiting time before we change the real service.”

## Limitations and troubleshooting

- Foreground alerts need a visible customer tab. After refresh, tap **Enable sound alerts** if shown. Optional background notifications use Web Push and the service worker in public/push.js. Delivery is best effort. The device controls sound and vibration. Push requests expire after 60 seconds and are not retried by the app.
- Call next, Call again and Recall create new push jobs. The database clears subscriptions on cancellation and at service start. A missed call retains its subscription for recall. Old no-show subscriptions remain stored unless removed. Clearing browser data can prevent subsequent access to a token.
- Someone with a photo of the QR code could join from elsewhere. The app does not verify physical presence.
- Clearing browser data or changing browser profiles can bypass device limits. Clearing storage also removes the receipt required to cancel a token. A walk-in token has no visitor receipt.
- If no counter is open, the app cannot estimate a wait. Staff must open a counter for that service. If the display is silent, check that Start display was clicked and an English speech voice is available.
- A demo switch affects reports only. Live visitor and staff actions always create or change real records. Use a dedicated test installation for repeated rehearsals if you need clean reports.
- Free hosting and database quotas, internet access and browser support affect availability. The app is intended for a small organisation and a classroom demonstration. It does not guarantee a call time.




