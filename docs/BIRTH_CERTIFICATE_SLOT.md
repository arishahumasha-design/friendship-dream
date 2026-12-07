# Nominee identity proof (birth certificate / passport / NID) — DONE

Status: applied on 2026-12-07. Ibrahim ran the SQL on production; the app code follows it.

## The rule

- The nominee needs **one** identity proof:
  nominee NID **front and back**, **or** nominee passport, **or** nominee birth registration certificate.
  (A nominee is often a child with no NID or passport.)
- If none is complete, the "missing items" list shows **one** item ("Nominee ID proof … any one").
  An NID with only the front side does not count.
- The member's own NID (front + back) is still required exactly as before.
- Nominee text fields: the number field takes an NID, passport or birth registration number;
  nominee phone is optional.

## Database (already run)

`supabase/migrations/015_nominee_id_proof.sql`:

```sql
alter type public.doc_kind add value if not exists 'nominee_nid_back'          after 'nominee_nid';
alter type public.doc_kind add value if not exists 'nominee_passport'          after 'nominee_nid_back';
alter type public.doc_kind add value if not exists 'nominee_birth_certificate' after 'nominee_passport';
```

The `create type public.doc_kind` line in `schema.sql` and `production_setup.sql` lists the same values,
so a fresh setup matches. No RLS, storage policy or constraint change: those do not look at the kind.
The existing `nominee_nid` rows are the front side; nothing was renamed or moved.

## App

- `src/lib/members.ts`: new kinds in `DOC_KINDS`; `nominee_nid` removed from `REQUIRED_FILES`;
  `NOMINEE_ID_PROOF_SLOTS` + `hasNomineeIdProof()`; missing item `nominee_id_proof`;
  `NOMINEE_REQUIRED` without phone; PDF also for nominee passport and birth certificate.
- `src/lib/upload.ts`: crop for nominee NID back (ID card shape) and the birth certificate
  (portrait 1:1.414 → 1000x1414 WebP, q 0.8). Nominee passport: no crop. PDFs: never cropped.
- `src/components/ProfileForm.tsx`: nominee photo, then an "ID proof" group with a hint and four slots;
  number field accepts NID (10/13/17 digits), birth registration (17 digits) or passport (e.g. A01234567).
- Admin pages show the new files and the new missing item automatically.
