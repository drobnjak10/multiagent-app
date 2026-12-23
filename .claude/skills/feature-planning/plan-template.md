# Plan: <feature title>

- **Slug:** <slug>
- **Request:** <verbatim request>
- **Base commit:** <git rev-parse --short HEAD>

## Summary

<1–3 sentences: what changes and why>

## Assumptions

- <decision made where the request was ambiguous>

## Current state

<What exists today and what the feature touches. Include file paths and current response shapes.>

## Contract changes (`shared/src`)

```ts
// exact new or changed schemas and types
```

<HTTP: method, path, query and body params with defaults, limits and error cases>

## Subtasks

| ID  | Owner              | Description | Files | Depends on |
| --- | ------------------ | ----------- | ----- | ---------- |
| B1  | backend-developer  |             |       | –          |
| F1  | frontend-developer |             |       | B1         |
| T1  | testing            |             |       | B2, F1     |

**Execution waves:** [B1] → [B2 ∥ F1] → [T1] → review

## Acceptance criteria

- [ ] AC1 …
- [ ] AC2 …

## Risks & approvals needed

- <new dependency / breaking change / deletion>, or "None"

## Out of scope

- …
