// Public Supabase connection settings for the deployed site.
// This file is intentionally public: the publishable (or legacy anon) key is
// designed to be shared in client code. Access control is enforced by Row
// Level Security in supabase/schema.sql. NEVER put a secret/service_role key here.
//
// When your Supabase project is ready, replace the two empty values below and
// set provider to 'supabase'. Then every visitor and admin device picks up the
// same connection automatically, with no manual setup needed.
window.PortfolioSiteConfig = {
  provider: 'supabase',
  projectUrl: 'https://xtqqhxgonuxhwkjuknvh.supabase.co',
  anonKey: 'sb_publishable_eCY6p9hPu6yMliC_96YQWQ_vLlWDbEi',
  adminEmail: 'rafidimranmahaddi@gmail.com',
};
