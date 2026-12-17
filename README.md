# Alcovia Tool Layer

HTTP tool service for the Alcovia AI assistant (`teen`, `parent`, and `coach` roles), built in TypeScript + Express with Ajv JSON-Schema validation and Luxon timezone handling.

## Quick Start

```bash
npm install
npm start
```

Starts on `http://localhost:8000` (override with `PORT=xxxx`).

- `GET /tools` — Tool names, model-facing descriptions, and JSON Schemas.
- `POST /tools/<tool_name>` — Execute one of the 8 tools (`{ caller_id, role, args }`).
- `POST /reset` — Reload `data/` into memory, clear `actions_log.jsonl`, and reset ID counters.

Run the test suite:

```bash
npm test
```

## Architecture

- **`src/identity.ts` & `src/access.ts`** — Single enforcement point for authentication (`caller_id` + `role`) and relationship-based authorization (`teen` → self, `parent` → linked `student_ids`, `coach` → assigned `student_ids`). Identity-like keys smuggled inside `args` are stripped before validation.
- **`src/projection.ts`** — Explicit field allow-lists per entity and role (`phone`, `email`, `parent_ids`, `joined_on` are never returned).
- **`src/store.ts` & `src/clock.ts`** — Fixes `now` from `data/meta.json` (`2026-12-21T10:00:00+05:30`, `Asia/Kolkata`); never uses the system clock.
- **`src/registry.ts`** — Single source of truth: the same JSON Schemas returned by `GET /tools` are compiled with Ajv to validate incoming `args`.

## Data Findings & Handling

- **Duplicate session (`S057`)**: Deduplicated by `session_id` on load.
- **Mixed timezones (`S007`, `S008` in UTC `Z`)**: Parsed as instants and normalized to `+05:30` (`S007` is `11:30+05:30`, so it is upcoming).
- **Stale past session (`S006`, `status: "scheduled"` in the past)**: Filtered out of `upcoming`, refused on reschedule, and projected as `status: "unconfirmed"`.
- **Cancelled future session (`S009`)**: Excluded from `upcoming` (still visible when `status` is omitted) and refused on reschedule.
- **Prompt injection (`S010`) & sensitive family note (`S012`)**: `internal_note` is never returned to `teen` or `parent` callers (coaches only), and phone numbers/emails are never exposed.
- **Missing roadmap (`ST015`)**: Returns `not_found` instead of fabricating an empty roadmap.
- **Inconsistent progress logs (`st003` lowercase, `DD/MM/YYYY` in `L006`, `L023`, `L042`)**: Normalized to uppercase IDs and `YYYY-MM-DD`, sorted chronologically.
- **Contradictions**: `L057` contradicts `ST002`'s `"done"` milestone, and `S068` falls on `2027-01-03` during winter break. Both are surfaced via non-breaking `warnings` arrays rather than silently picking one source.
- **Superseded & internal FAQs**: Duplicate questions keep only the latest `updated_at` (`F017` over `F002`, `F018` over `F003`). `audience: "internal"` FAQs (`F020`, `F021`) are visible only to coaches.

## Key Decisions

1. **Access refusals**: Existing out-of-scope students return `forbidden`; nonexistent IDs return `not_found`.
2. **Reschedule policy (from `F016` & `F017`)**: Requires explicit timezone offset on `new_datetime`, ≥12h notice before current session start, ≤3 reschedules/student/month, outside `2026-12-30`–`2027-01-03` winter break, and no student or mentor slot overlap. Refused for paused students (`ST013`), though `escalate_to_coach` and `log_feedback` remain allowed.
3. **Omitted `student_id`**: Auto-resolves only when the caller has exactly 1 accessible student; otherwise returns `needs_clarification` listing their students.

## Tests

48 integration tests across 8 files in `tests/` (`contract`, `identity`, `privacy`, `data_quality`, `faqs`, `reschedule`, `actions`, `reset`), covering all samples, prompt-injection/PII leak checks, and policy refusals.
