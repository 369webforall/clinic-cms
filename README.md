# Clinic CMS

Paperless clinic for **Orthopedic + GP** — Phases 1–6 + integrations.

## Features

- Frontdesk, Doctor SOAP/ortho, Lab, Pharmacy, Billing, Agentic AI
- Doctor prescriptions support inventory medicine search, free-text entries, and reusable prescriber-specific templates
- Optional plain-language prescription shortcuts append editable instructions; clinicians must review them for suitability and conflicts
- Pharmacy staff search and explicitly match unlinked prescriptions to inventory before dispensing
- Doctor patient-history search by name or MRN, with paginated visit and appointment history
- Before-and-after clinical edit snapshots in the audit log
- **Print / PDF** — invoices, prescriptions, lab reports
- **SMS reminders** — console (dev), Twilio, or Sparrow SMS (Nepal)
- **Remote access** — Cloudflare Tunnel or Tailscale (see `deploy/`)

## Routes

| URL | Module |
|-----|--------|
| `/frontdesk` | Queue, SMS, triage |
| `/frontdesk/leads` | Consented website leads (front desk, nurses, administrators) |
| `/doctor` | Doctor workspace and patient-history search |
| `/doctor/patients/[id]` | Paginated patient visits and appointments |
| `/lab` | Laboratory |
| `/pharmacy` | Dispense + inventory |
| `/billing` | Invoices |
| `/admin/agents` | AI console |
| `/print/invoice/[id]` | Print invoice |
| `/print/prescription/[encounterId]` | Print Rx |
| `/print/lab/[id]` | Print lab report |

## Setup

```bash
pnpm install
cp .env.example .env
# DATABASE_URL + AUTH_SECRET
pnpm db:generate
# Review schema changes and back up existing data before syncing the database:
pnpm db:push
# Initialize the online scheduling setting after syncing the schema:
pnpm exec prisma db execute --schema prisma/schema.prisma --file prisma/online-scheduling.sql
pnpm db:seed
pnpm dev
```

**Warning:** `pnpm db:seed` deletes existing users and clinic data. Use it only
with a disposable development database, never on a database containing real data.

### Vercel login

Login accounts are stored in the database identified by `DATABASE_URL`. To use
the same accounts on localhost and Vercel, configure Vercel's `DATABASE_URL` to
point to the same accessible database and schema as the local application.
Do not use a `localhost` database URL on Vercel.

Set a strong `AUTH_SECRET` in Vercel. If `AUTH_URL` is set, ensure it uses the
deployed HTTPS URL rather than localhost. Apply the settings to the appropriate
Vercel environment and redeploy. Existing local account credentials will then
work on Vercel, provided the accounts are active.

The demo accounts below use publicly known passwords and must not be used for
real clinic data. Change their passwords or deactivate them before making the
application publicly accessible.

## Development checks

```bash
pnpm lint
pnpm exec tsc --noEmit
pnpm test
```

Medicine catalog search caches only active item names, generic names, units, and
IDs, with revalidation after 60 seconds. Catalog creation invalidates the cache. Any future
catalog edit or deactivation must also invalidate the `medicine-catalog` tag.
Patient records and live stock are not included in cached results; prescribing
and dispensing check the current item and stock again. Search terms form part
of the cache key, so enter medicine names, not patient information.

## Appointment schedule

Appointment slots run Sunday–Friday from 7:00 to 10:00 AM Nepal time, in
10-minute intervals. Each active doctor account can have one appointment per
slot, with a clinic-wide limit of 50 active appointments per day, including
walk-ins. Unconfirmed website requests do not reserve slots or count toward
capacity. Administrators can assign each doctor working days and hours within
this clinic window. Existing doctors without a saved shift use the default
Sunday–Friday schedule. Slots are not overbooked: the 50-patient limit is a
daily maximum, not a target, so fewer scheduled doctors mean fewer bookable
appointments.

Administrators can add doctors from `/admin/doctors`. A newly active doctor is
automatically included in appointment availability and their personal doctor
queue. Share the temporary password securely and ask the doctor to change it
from **Change password** after signing in. Deactivation and password changes
invalidate existing sessions on their next server request.

## Print / PDF

Open any print URL (or use **Print invoice** / **Print Rx** buttons).  
Browser dialog → **Save as PDF** or physical printer. No extra npm package required.

## SMS

Default: `SMS_PROVIDER=console` (logs to terminal).

```env
SMS_PROVIDER=twilio
TWILIO_ACCOUNT_SID=...
TWILIO_AUTH_TOKEN=...
TWILIO_FROM_NUMBER=...
```

Nepal:

```env
SMS_PROVIDER=sparrowsms
SPARROW_TOKEN=...
SPARROW_FROM=ClinicCMS
```

Frontdesk: **SMS** on scheduled rows, **SMS next 24h** batch button.

## Website appointment requests

The public website can submit appointment requests to the CMS. Set the same
long, random `PUBLIC_APPOINTMENT_API_KEY` in both applications. Configure
`CMS_PUBLIC_API_URL` in the website with the CMS origin. Requests appear in
the frontdesk **Website appointment requests** list and must be assigned a
doctor and available time before they enter the live queue.

## Website leads

Set `MARKETING_DATABASE_URL` to the same PostgreSQL database used by the website
for leads, preferably using a database account with only `SELECT` on `leads`.
Apply the website's `database/marketing/001-create-leads.sql` before use.
Front-desk staff, nurses, and administrators can open **Website leads** from
the front desk. This read-only list includes callback and consented booking
follow-up leads, not appointment requests or chat transcripts. Refresh the page
for new leads; no follow-up status is recorded.

For local Docker hosting, see the website repository's local hosting
instructions. The CMS uses its existing `.env` and database; schema changes and
seed data are never applied automatically. If the CMS database is on the Docker
host, use `host.docker.internal` instead of `localhost` in its `DATABASE_URL`.
Keep the CMS and marketing databases separate and use test data for local previews.

The public website chat also uses these key-protected endpoints:

- `GET /api/public/appointments/availability?date=YYYY-MM-DD` lists live slots
  for active doctors in Kathmandu time. An optional `doctorId` filters the list.
- `POST /api/public/appointments/book` accepts a patient name, phone, optional
  email, doctor ID, and exact `YYYY-MM-DDTHH:mm` slot. It rechecks the doctor's
  shift, slot occupancy, and daily capacity inside a serializable transaction,
  then creates a `SCHEDULED` appointment. A request conflict returns HTTP 409.

Both endpoints use the same `x-api-key` and `PUBLIC_APPOINTMENT_API_KEY`
configuration as public appointment requests. The website keeps this key on
the server and does not send it to the browser.

Administrators can turn online scheduling on or off on `/admin`. When off,
public availability, website appointment requests, and chatbot bookings are
blocked; existing appointments and staff scheduling are unchanged. The
website displays a temporary-unavailability message. The database setting is
shared across CMS instances and changes are recorded in the audit log.
For an existing deployment, back up the CMS database and run
`pnpm exec prisma db execute --schema prisma/schema.prisma --file prisma/online-scheduling.sql` before
deploying this code. Missing settings or database failures do not enable
online scheduling.

## Cloudflare Tunnel

See **[deploy/README-TUNNEL.md](deploy/README-TUNNEL.md)**.

```bash
cloudflared tunnel login
cloudflared tunnel create clinic-cms
# configure hostname, then:
./scripts/start-tunnel.sh
```

Set `AUTH_URL=https://your-domain` and `AUTH_TRUST_HOST=true`.

## Demo logins

| Role | Email | Password |
|------|-------|----------|
| Front | front@clinic.local | front123 |
| Doctor | doctor@clinic.local | doctor123 |
| Lab | lab@clinic.local | lab123 |
| Pharmacy | pharm@clinic.local | pharm123 |
| Admin | admin@clinic.local | admin123 |
