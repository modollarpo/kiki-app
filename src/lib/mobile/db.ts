// Mobile API Database Connection.
// Mobile tables (mobile_notifications, push_tokens, user_devices, …) are
// created by the shared SCHEMA in src/lib/db/schema.ts, so there is no
// import-time schema side effect here.
import { getDb } from '@/lib/db';

export async function getMobileDb() {
  return getDb();
}