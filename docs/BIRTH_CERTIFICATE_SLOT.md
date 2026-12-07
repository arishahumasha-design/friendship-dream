# Plan: birth registration certificate upload slot (NOT applied yet)

Status: proposal only. Nothing below has been run on the database. Ibrahim decides first.

## How file slots work today

- `src/lib/members.ts` → `DOC_KINDS` lists the document kinds; `FileSlot = "photo" | DocKind`.
  `REQUIRED_FILES` = what must exist before an admin can approve; `PDF_SLOTS` = slots that also accept PDF.
- `ProfileForm.tsx` renders one upload box per slot (`MEMBER_SLOTS`, `NOMINEE_SLOTS`).
- Upload: the file goes to the private `documents` bucket at `<user-id>/<slot>-<time>.<ext>`, then one row is
  inserted into `public.member_documents (member_id, kind, storage_path)`. The newest row per kind is the current file.
- Database: `member_documents.kind` has type `public.doc_kind`, an enum:
  `('nid_front','nid_back','signature','passport','nominee_photo','nominee_nid','other')`.
  Inserting `kind = 'birth_certificate'` fails today with "invalid input value for enum".
- Storage policies (`documents upload` → `storage_upload_ok()`) only check the bucket, the folder (= own user id,
  or admin), the file name pattern `[A-Za-z0-9_-]{8,64}.(jpg|jpeg|png|webp|pdf)` and a cap of 40 files per member.
  They do not look at the kind. `birth_certificate-1733550000000.webp` already passes. **No storage policy change needed.**
- `member_documents` RLS (`docs_select/docs_insert/docs_delete`) is also kind-agnostic. **No RLS change needed.**

## What is needed

### 1. Migration (one line; shown, not applied)

`supabase/migrations/015_birth_certificate.sql`:

```sql
-- 015: allow a birth registration certificate as a member document.
-- Only adds a new enum value. No RLS, storage policy or money change.
alter type public.doc_kind add value if not exists 'birth_certificate' after 'passport';
```

(`ALTER TYPE ... ADD VALUE` cannot be undone with a simple statement, but an unused enum value is harmless.)
`production_setup.sql` / `schema.sql` would get the same value in the `create type` line so a fresh setup matches.

### 2. App changes (after the migration has run)

- `src/lib/members.ts`: add `"birth_certificate"` to `DOC_KINDS`; add it to `PDF_SLOTS`
  (online BDRIS certificates are often PDFs). Add to `REQUIRED_FILES` only if Ibrahim wants it required.
- `src/lib/upload.ts`: add the crop spec
  `birth_certificate: { aspect: 1 / 1.414, width: 1000, height: 1414, quality: 0.8, minQuality: 0.7, targetBytes: 250 * 1024 }`.
  Photos of the paper get the crop screen; PDFs upload as they are.
- `src/components/ProfileForm.tsx`: add `"birth_certificate"` to `MEMBER_SLOTS`; mark it optional like passport if not required.
- `src/lib/i18n/en.ts` / `bn.ts`: `files.birth_certificate` = "Birth certificate" / "জন্ম নিবন্ধন সনদ".
- Admin member page picks it up automatically (it loops over `DOC_KINDS`).

### Questions for Ibrahim

1. Required for approval, or optional (like passport)?
2. For the member only, or for the nominee too?
