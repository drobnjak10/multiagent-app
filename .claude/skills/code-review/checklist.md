# Review checklist

## Correctness

- [ ] Matches the plan's contract exactly: names, defaults, limits, response shape
- [ ] Edge cases: empty, one item, last page, out-of-range, whitespace, max length
- [ ] Deterministic ordering where results are paged
- [ ] Client and server agree on param names and on serialization (no `status=undefined` in URLs)
- [ ] State resets are correct (changing a filter resets the page)

## TypeScript

- [ ] No `any`, `as unknown as`, non-null `!` or `@ts-ignore` hiding real uncertainty
- [ ] Types derived from shared Zod schemas, not redeclared
- [ ] Exhaustive handling of unions (status and priority)

## Security

- [ ] All external input (body, query, params) validated with bounds
- [ ] No user input compiled into a RegExp without escaping (ReDoS / injection)
- [ ] No internal error details leaked in responses
- [ ] No secrets, tokens or debug logging committed

## Performance

- [ ] Bounded `limit`; no unbounded list returned to the client
- [ ] No N+1 calls or refetch loops; query keys include every param
- [ ] No needless re-renders from unstable objects in deps; `placeholderData` avoids flicker

## Accessibility & UX (client)

- [ ] Controls have labels or accessible names; pagination buttons describe the action
- [ ] Disabled states (Prev on page 1); keyboard reachable
- [ ] Loading, empty and error states distinct and visible
- [ ] Works at 360px width

## Tests & maintainability

- [ ] Each acceptance criterion has a test
- [ ] Tests assert behaviour, not implementation details
- [ ] Changes follow the existing layering (routes → services → repositories; api → hooks → components)
- [ ] No dead code, no duplication of shared logic
