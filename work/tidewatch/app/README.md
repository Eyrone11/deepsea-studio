# Tidewatch — setup

Tidewatch has two pages:

- **index.html** — the diver app: today's conditions, tides, dive sites, and a personal dive log (needs a free account).
- **crew.html** — the crew dashboard: post the morning's conditions and tide times, and open/close dive sites.

The app stores its data in **Supabase** (free plan is enough). Setup takes about 10 minutes.

## 1. Create the database

1. Sign up at supabase.com and click **New project**. Pick a region close to the dive shop and save the database password somewhere safe.
2. When the project is ready, open **SQL Editor → New query**, paste everything from `schema.sql`, and click **Run**. It should say "Success".

## 2. Connect the app

1. In Supabase, open **Project Settings → API**.
2. Copy the **Project URL** and the **anon public** key into `config.js`:

   ```js
   export const SUPABASE_URL = "https://xxxx.supabase.co";
   export const SUPABASE_ANON_KEY = "eyJ...";
   ```

   The anon key is meant to be public. **Never** paste the `service_role` key anywhere in the website.
3. Change the shop name and place in `config.js` if you like.

## 3. Set the web address for sign-up emails

In Supabase, open **Authentication → URL Configuration** and set **Site URL** to:

```
https://deepsea-studio.netlify.app/work/tidewatch/app/
```

(New accounts get a confirmation email; the link in it goes here.)

## 4. Put it online

Upload the whole `my-website` folder to Netlify again (drag it onto your site's **Deploys** page). The app is then at `deepsea-studio.netlify.app/work/tidewatch/app/`.

> The app won't work if you open the file straight from your computer (double-clicking `index.html`) — browsers block it. It works once it's online.

## 5. Make yourself crew

1. Open the app online and **create an account** (My dives → Create an account). Confirm the email.
2. In Supabase **SQL Editor**, run (with your email):

   ```sql
   update public.profiles set role = 'crew'
   where id = (select id from auth.users where email = 'you@example.com');
   ```

3. Sign out and back in. A **Crew** button appears in the top bar — that's your dashboard. Repeat step 2 for each crew member.

## Who can do what

| | Not signed in | Diver | Crew |
|---|---|---|---|
| See conditions, tides, sites | ✓ | ✓ | ✓ |
| Keep a personal dive log | | ✓ (only sees their own) | ✓ (only sees their own) |
| Post conditions, change sites | | | ✓ |

These rules are enforced by the database itself, not just the page, so they can't be bypassed.
