# Q-Less — Database Schema (Supabase / PostgreSQL)

## Technology Decision
Supabase over Firebase because:
- PostgreSQL gives us typed relations and Row-Level Security (RLS) out of the box
- Supabase Realtime runs directly on DB changes — no separate pub/sub needed
- SQL migrations are versionable (supabase/migrations/)

---

## Tables

### providers
```sql
CREATE TABLE providers (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          TEXT NOT NULL,
  address       TEXT,
  qr_token      TEXT UNIQUE NOT NULL,   -- immutable, used for QR code URL
  plan_type     TEXT CHECK (plan_type IN ('free', 'basic', 'premium')) DEFAULT 'free',
  created_at    TIMESTAMPTZ DEFAULT now()
);
```

### services
Belongs to a provider. Defines the service catalog.
```sql
CREATE TABLE services (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id   UUID NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
  name          TEXT NOT NULL,           -- e.g. "Short Haircut"
  duration_min  INTEGER NOT NULL,        -- e.g. 20
  buffer_min    INTEGER DEFAULT 0,       -- break after service
  is_active     BOOLEAN DEFAULT true,
  created_at    TIMESTAMPTZ DEFAULT now()
);
```

### queue_entries
Core table. One row per customer currently in queue.
```sql
CREATE TABLE queue_entries (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id     UUID NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
  service_id      UUID NOT NULL REFERENCES services(id),
  customer_token  TEXT NOT NULL,         -- anonymous, stored in localStorage + URL
  position        INTEGER NOT NULL,      -- order of arrival, NEVER write from client. Shown place comes from plan_queue()
  status          TEXT CHECK (status IN ('waiting', 'in_service', 'done', 'cancelled')) DEFAULT 'waiting',
  checked_in_at   TIMESTAMPTZ DEFAULT now(),
  called_at       TIMESTAMPTZ,           -- nullable, set when provider hits "Next"
  geo_lat         FLOAT,                 -- nullable, last known GPS position
  geo_lng         FLOAT,                 -- nullable
  geo_updated_at  TIMESTAMPTZ,           -- nullable, used for staleness check
  alert_sent      BOOLEAN DEFAULT false,
  staff_id        UUID REFERENCES staff(id) ON DELETE SET NULL,  -- NULL = "Egal"
  completed_at    TIMESTAMPTZ,
  scheduled_at    TIMESTAMPTZ,           -- set = appointment, NULL = walk-in
  cancelled_at    TIMESTAMPTZ,
  cancelled_by    TEXT,                  -- 'customer' | 'salon'. Walk-in removed by the salon = no-show
  customer_name   TEXT                   -- appointments only, never visible to other customers
);
```

### catalog_templates
Premium feature. Q-Less-managed templates per industry.
```sql
CREATE TABLE catalog_templates (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category      TEXT NOT NULL,           -- e.g. "Barbershop", "Auto Repair"
  name          TEXT NOT NULL,           -- e.g. "Standard Haircut"
  duration_min  INTEGER NOT NULL
);
```

---

## DB Functions (Server-Side Only)

Source of truth: `supabase/migrations/010_wait_time_and_appointments.sql`, `pick_next_entry` in `011_arrival_order.sql`, everything about profiles, experts and load (incl. `plan_queue`, `advance_queue`, `check_in_customer`, `get_customer_entry`) in `012_profiles_experts_load.sql`. The latest version of a function is always in the highest migration that defines it: access checks, licences, support in `014_admin_support_nearby.sql`, general queue per staff, calendar, customer accounts in `015_pool_calendar_customers.sql`. Who may do what: `docs/roles.md`.

| Function | Who | What |
|---|---|---|
| `pick_next_entry` | internal | The one place that decides who is next in a lane |
| `plan_queue` | internal | Plays the rest of the day through: lane, start time, place, wait_min per entry |
| `advance_queue` | owner, own lane for staff | Finishes the current customer, calls the next. Returns NULL if nobody fits |
| `call_queue_entry` | owner, own lane for staff | Calls one specific customer (appointment arrived early) |
| `create_appointment` | owner, staff for themselves | Rejects overlaps, past times, missing name |
| `get_queue_board`, `get_appointments` | owner, staff | Today's queue / appointments of one day |
| `check_in_customer`, `get_customer_entry` | anyone with QR / token | Join the queue / own ticket with place, wait_min, bars of the customers ahead (never what is done) |
| `get_public_services` | anyone with QR | Active services of one salon |
| `get_salon_load` | anyone with QR | Queue per staff member as numbers and times, no customer data |
| `get_stats`, `get_history` | owner, staff only for themselves | Numbers of a period / finished entries of one day (`013_stats_history.sql`) |
| `can_manage_salon`, `my_support_salon` | internal, RLS | Owner of the salon, or platform admin with a running support access. Use this instead of comparing with `auth.uid()` |
| `create_support_code`, `get_support_status`, `end_support_access`, `set_my_staff_card` | owner | Support access, link the own staff card |
| `delete_my_salon` | owner, never support | Deletes the salon, team logins and own login. Needs a password sign-in within 5 minutes, the salon name, and no files left in storage (`016_delete_salon.sql`) |
| `admin_list_salons`, `admin_update_license`, `redeem_support_code` | platform admin | Admin portal |
| `create_staff_code`, `redeem_staff_code`, `unlink_staff_account` | owner / customer / both | A person links the own account to a staff card, and ends it (`021_staff_code.sql`) |
| `check_invite_code` | anyone | True if the invite code is usable right now |
| `is_invited` | any login, RLS | Person is in already or has redeemed a code. Needed to create a profile or a salon (`022_invites.sql`) |
| `get_my_invite`, `create_my_invite_code` | promoter | Own code, number of invited people, coins (sum of `coin_log`) |
| `admin_list_invites`, `admin_create_invite`, `admin_delete_invite`, `admin_set_promoter` | platform admin | Invite codes, and who may invite |
| `second_factor_ok` | internal, RLS | False if the person has a second factor but this session has not confirmed it (`020_second_factor.sql`) |
| `admin_approve_salon` | platform admin | Releases a new salon, or confirms a new name (`019_approve_salons.sql`) |
| `search_salons` | any login | Salons by name or place, from 3 characters, at most 10 (`017_search_salons.sql`) |
| `get_salons_nearby` | anyone | Salons within 10 km, empty below two |
| `set_my_pool` | staff if allowed | Take customers from the general queue or not |
| `get_appointment_counts` | owner, staff | Appointments per day for the calendar |
| `get_my_customer`, `save_my_customer`, `set_my_favorite`, `delete_my_customer` | any login, own data | Customer profile |
| `update_my_staff_profile` | staff | Own name, bio, photo, top skills |

---

## Row-Level Security (RLS) Policies

Enable RLS on all tables. Key rules:

```sql
-- Providers can only see and edit their own data
ALTER TABLE queue_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Provider sees own queue"
  ON queue_entries FOR SELECT
  USING (provider_id = auth.uid());

-- Customers can only read/update their own entry via token
CREATE POLICY "Customer sees own entry"
  ON queue_entries FOR SELECT
  USING (customer_token = current_setting('app.customer_token', true));

CREATE POLICY "Customer updates own geo"
  ON queue_entries FOR UPDATE
  USING (customer_token = current_setting('app.customer_token', true))
  WITH CHECK (customer_token = current_setting('app.customer_token', true));
```

---

## Realtime Subscriptions

Enable Realtime on queue_entries for live queue updates.
In Supabase dashboard: Table Editor → queue_entries → Enable Realtime.

Or via SQL:
```sql
ALTER PUBLICATION supabase_realtime ADD TABLE queue_entries;
```

Frontend subscribes in useQueue.js:

channel: queue_entries
filter:  provider_id=eq.{providerId}
events:  INSERT, UPDATE

---

## Wait Time Calculation Logic
Calculated only on the server (`plan_queue`), tested in `tests/queue-plan.test.js` (`npm test`).

1. A due appointment goes before walk-ins.
2. A walk-in is called only if duration + buffer fits before the next appointment. A shorter service may fill the gap.
3. Among walk-ins only the order of arrival counts, whether they chose this staff member or "Egal".
4. Customers of a paused staff member count as "Egal". Their appointments must be reassigned by the owner.
5. A service that overruns counts as one more minute.

6. "Egal wer": if several staff members are free at the same moment, the one with this service as top skill gets the customer. Nobody waits longer for it.
7. "Experte": the customer queues with the expert who gets to them first.

8. `staff.takes_pool = false`: no customers from "Egal wer" or "Experte", unless nobody on duty takes them.

`018_hardening.sql`: owner and staff read only the columns of `queue_entries` that Realtime needs (never the token, GPS position or name of a customer), only `staff_id` can be written. Check-in limits: one waiting ticket per token and salon, 10 per connection in 10 minutes, 100 waiting. Uploads only through `may_upload`. Attacks as tests: `tests/security.test.js`.

`providers.approved_at` NULL = waits for approval: `salon_licensed` is false, so no search, no nearby, no walk-ins. `approved_name` shows a later rename. Neither can be written by the owner.

Tables without direct access, functions only: `check_in_log`, `platform_admins`, `provider_notes`, `support_codes`, `support_sessions`, `support_failures`, `staff_codes`, `staff_code_failures`, `invite_codes`, `invites`, `coin_log`, `customers`, `customer_favorites`, `customer_visits`.
Banner: storage bucket `banners`, path `<provider_id>/<file>.jpg` in `providers.banner_path`.

Top skills = `staff.top_service_ids`, at most 3 services of the salon. Photos: storage bucket `avatars`, path `<provider_id>/<staff_id>/<file>.jpg` in `staff.avatar_path`.
Salon position = `providers.lat/lng`.

GPS path (precise):    notify when travel_time_min >= total_wait - ALERT_THRESHOLD_MIN
Fallback path (no GPS): notify purely time-based at total_wait - ALERT_THRESHOLD_MIN

---

## Migration File
Location: supabase/migrations/001_initial_schema.sql
Contains all CREATE TABLE, DB Functions, and RLS policies above in order:
1. CREATE TABLE providers
2. CREATE TABLE services
3. CREATE TABLE queue_entries
4. CREATE TABLE catalog_templates
5. CREATE FUNCTION advance_queue
6. RLS policies
7. ALTER PUBLICATION (Realtime)