# 11 — Testing and Quality

## Backend tests

Minimum tests:

- User can create/read/update/delete own trip.
- User cannot access another user's trip.
- Timeline items sort correctly with mixed date availability.
- Gap calculation handles be-there-at/start/end/manual order.
- Attachments validate content type and size.
- Attachment download enforces permission.
- Share token can read shared trip.
- Share token cannot mutate data.

## Frontend tests

Minimum tests:

- Trip list renders loading/empty/success states.
- Timeline renders sorted items.
- Gap component renders tight/free/overnight states.
- Forms display API validation errors.
- Ticket/map quick actions render only when available.

## Linting/formatting

Backend:

```txt
ruff
pytest
```

Frontend:

```txt
eslint
prettier
typescript strict mode
```

## API documentation

Add OpenAPI documentation after the MVP endpoints stabilize.

Recommended future tool:

```txt
drf-spectacular
```

## Quality rule

Every phase must keep Docker dev runnable.

Do not build several features and postpone Docker fixes.
