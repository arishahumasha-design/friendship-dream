-- 015: nominee identity proof can be NID (front + back), passport or birth registration certificate.
-- Adds three enum values only. No RLS, storage policy, constraint or money change.
-- Already run on production by Ibrahim on 2026-12-07; kept here as the record.
-- (ADD VALUE cannot be removed later with one statement, but an unused value is harmless.)
alter type public.doc_kind add value if not exists 'nominee_nid_back'          after 'nominee_nid';
alter type public.doc_kind add value if not exists 'nominee_passport'          after 'nominee_nid_back';
alter type public.doc_kind add value if not exists 'nominee_birth_certificate' after 'nominee_passport';
