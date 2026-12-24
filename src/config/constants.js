export const GPS_POLL_INTERVAL = 30_000          // ms — how often to update geo position
export const GPS_STALE_THRESHOLD = 120_000        // ms — treat geo as stale after 2 min
export const ALERT_THRESHOLD_MIN = 5              // notify customer when ≤ 5 min away
export const QUEUE_REFRESH_INTERVAL = 30_000     // ms — recalculated wait times for owner and staff
export const ROUTE_REFRESH_METERS = 150          // ask Google for a new route after this distance ...
export const ROUTE_REFRESH_INTERVAL = 120_000    // ms — ... or after this time, if the customer moved at all
export const MAX_TOP_SKILLS = 3                   // must match staff_top_services_max in the DB
export const MAX_QUEUE_SIZE = 50                  // hard cap per provider

export const GPS_STATE = {
  PRECISE: 'precise',
  COARSE: 'coarse',
  OFF: 'off',
}

export const QUEUE_STATUS = {
  WAITING: 'waiting',
  IN_SERVICE: 'in_service',
  DONE: 'done',
  CANCELLED: 'cancelled',
}

export const PLAN_TYPE = {
  FREE: 'free',
  BASIC: 'basic',
  PREMIUM: 'premium',
}

export const STAFF_LOGIN_DOMAIN = 'internal.qless.cloud' // must match supabase/functions/invite-staff
export const MIN_PASSWORD_LENGTH = 8
export const SALON_SEARCH_MIN = 3 // must match search_salons in the DB
export const QR_SCAN_INTERVAL = 200 // ms between two looks at the camera picture
