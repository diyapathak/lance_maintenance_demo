// Fictional demo accounts (see supabase/seed.sql). The switcher signs in for real,
// so row-level security and completion attribution behave exactly as in production.
export const DEMO_USERS = [
  { email: 'maya@example.com', name: 'Maya Ortiz', blurb: 'Front desk' },
  { email: 'jordan@example.com', name: 'Jordan Lee', blurb: 'New tech' },
  { email: 'marcus@example.com', name: 'Marcus Reed', blurb: 'Senior tech' },
] as const;

export const DEMO_PASSWORD = import.meta.env.VITE_DEMO_PASSWORD as string | undefined;
