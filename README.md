# One Stop Marketing Solutions — Allied Elite Financial Client Portal

A login-protected reporting site that shows Allied Elite Financial everything One Stop Marketing Solutions has built and manages for them. Hosted on **Netlify**.

## Tabs
- **Business Overview** (admin only) – revenue, expenses, profit, campaign leads and cost per lead by month, plus a "Needs attention" list. Stored separately; the API refuses it to the client login.
- **Summary** – one-page overview for the client: websites built (active/inactive), social accounts managed, posts deployed, total traffic, leads, sales manager pages, plus trend charts. Has a Print / PDF button.
- **Finances** (admin only) – income, expenses and partner payouts line by line, with totals, partner split and what is still to confirm. Stored separately; the API refuses it to the client login.
- **Advisors** – every advisor and manager site in one list, with a page for each person: work by month (with a tag on work the advisor asked for), video links, every post with its status and results, traffic, social engagement, Google rankings, upcoming schedule and communication line by line. The client can see all of it except communication: those lines are removed by the API unless an admin ticks “Show AEF”.
- **Agent Websites** – every agent website with active / in progress / inactive status and a stage note, total count, filter and search.
- **Social Media** – every agent's managed social accounts and posts deployed per agent per month.
- **Analytics** – collective traffic across all sites plus a per-agent drill-down.
- **Sales Manager Pages** – every sales manager page, agents under management, and traffic.
- **Manage Data** (admin only) – add/edit/delete agents and sales managers, monthly quick entry, backup/import, change passwords.

Use the **Month** selector in the header to switch which month the numbers reflect.

## Logins
| Role | Username | Can |
|---|---|---|
| Admin (One Stop Marketing) | `onestop` | view + edit everything |
| Client (Allied Elite Financial) | `alliedelite` | view only |

## Netlify setup (one time)
1. In Netlify: **Add new site → Import from Git →** pick `aefonestopreports`. Build settings are read from `netlify.toml` automatically (build `npm run build`, publish `public`).
2. **Site configuration → Environment variables**, add:
   - `ADMIN_PASSWORD` – first password for `onestop`
   - `CLIENT_PASSWORD` – first password for `alliedelite`
   - *(optional)* `SESSION_SECRET` – if not set, the site generates and stores its own.

   Make sure each variable's **Scopes** include **Functions** (or "All scopes").
3. **Deploys → Trigger deploy** (environment variables only apply to new deploys).

The passwords are used once to create the logins on first sign-in; after that, change them under **Manage Data → Logins** (changing a password signs that user out everywhere).
All portal data and logins are stored in **Netlify Blobs** on the site — no database to set up.

## How to update

**Names and numbers (no code, no redeploy):** sign in as `onestop` → **Manage Data**.
- *Add agent / Add sales manager* – new entries; *Edit* to change websites, status, socials, or monthly numbers.
- *Monthly quick entry* – pick a month and type posts, reach, engagement, visitors, page views and leads for everyone at once. Leave unknown boxes empty.
- Click any **Active/Inactive** badge to flip a status.
- *Advisors → Add work or schedule* – add one item to several advisors at once. Open an advisor to edit their work, rankings and schedule.
- *Open an advisor → Posts or Communication → Edit* – one line per post or message. Tick “Waiting on us” on a message to list it at the bottom of the Advisors tab until it is dealt with. Month totals add up from the post lines once those lines have reach or engagement figures; a total typed for the month wins.
- *Business Overview → Add month* – enter that month's revenue, expenses and campaign numbers. Leave unknown boxes empty.
- *Finances → Add line* – one line per invoice, expense or payout. Use "To confirm" until it matches an invoice or bank statement. Leave the amount empty if unknown.
- *Download backup (JSON)* regularly (includes the business figures and finances, so keep it private); *Import JSON* restores one.
Changes are live for the client immediately.

**Design or features (code):** commit to the GitHub branch Netlify deploys from; Netlify rebuilds automatically in about a minute. Data is not affected by redeploys.

## Logos & colors
- `public/assets/logo.png` – One Stop Marketing Solutions logo; `icon.png` – browser tab icon.
- `public/assets/aef-logo.svg` / `aef-mark.svg` – Allied Elite Financial logo (vector recreation; overwrite with the official SVGs if available).
- Colors are CSS variables at the top of `public/styles.css`.

## Run locally
```bash
npm install
ADMIN_PASSWORD='choose-one' CLIENT_PASSWORD='choose-another' npm run dev
```
Open http://localhost:3000. Local data is stored in `data/local/` (not committed). The first load is seeded from `data/db.sample.json` (placeholder sample agents — use **Clear all data** in Manage Data to start fresh).

## Code layout
- `public/` – the site (HTML/CSS/JS)
- `src/api.mjs` – login, sessions and data API (shared by Netlify and local dev)
- `netlify/functions/api.mjs` – Netlify Function wrapper using Netlify Blobs
- `scripts/dev.mjs` – local preview server

## Private data
This repository is public. Never commit real client names, lead lists or financial figures. Put import files in `data/private/` (ignored by git) and load them through **Manage Data → Import JSON**.
