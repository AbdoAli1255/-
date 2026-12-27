# Security Specification — Pharmacy Accounting Sync

## Data Invariants
1. Every document inside `/workspaces/{workspaceId}` and its subcollections belongs exclusively to the verified Google account whose `request.auth.uid` matches `workspace.ownerId` and `doc.ownerId`.
2. Unauthenticated users and users with `email_verified == false` receive `PERMISSION_DENIED` on all reads and writes.
3. No shadow fields are permitted: every `create` enforces `hasAll` + `hasOnly`, and every `update` enforces `affectedKeys().hasOnly(...)` combined with `isValid[Entity]()`.
4. All IDs (`workspaceId`, `branchId`, `medicineId`, etc.) must satisfy `^[a-zA-Z0-9_\-]+$` and length `<= 128`.
5. All strings are size-bounded; all numeric totals/prices/stocks are validated as numbers within sane non-negative (or bounded signed balance) ranges.
6. All `createdAt` and `updatedAt` timestamps must equal `request.time`.
7. Once an `InsuranceClaim` reaches `status == 'collected'`, terminal state locking prevents reverting it back to `pending` or `submitted`.
8. Customer phone numbers and notes (PII) are strictly isolated to the workspace owner only (`isOwnerOfWorkspace(workspaceId)`).

## Dirty Dozen Adversarial Payloads
1. Unauthenticated read on `/workspaces/ws1/customers/c1` -> DENIED
2. Unverified email (`email_verified: false`) create on `/workspaces/ws1` -> DENIED
3. Cross-tenant write where `ownerId != request.auth.uid` -> DENIED
4. Shadow field injection (`isAdmin: true`) during Medicine create -> DENIED
5. ID poisoning (`medicineId` with 200 chars or spaces/slashes) -> DENIED
6. Client-spoofed `createdAt` timestamp not equal to `request.time` -> DENIED
7. Negative `priceSyp` or `stock` on Medicine create/update -> DENIED
8. Reverting a `collected` InsuranceClaim back to `pending` -> DENIED
9. Oversized `itemsSummary` (> 600 chars) on Sale create -> DENIED
10. Invalid `currency` enum (`EUR`) on Sale create -> DENIED
11. Mutating immutable `ownerId` during Workspace update -> DENIED
12. Blanket list query on `/workspaces` without `ownerId == request.auth.uid` -> DENIED
