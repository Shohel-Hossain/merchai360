# API
All routes need the session cookie and are limited to the signed-in user's organization (otherwise 401 or 404).

| Method | Route | Returns |
|---|---|---|
| GET | `/api/versions/{id}/export?format=xlsx|pdf` | Export file |
| GET | `/api/versions/{id}/file` | Original upload |
| GET | `/api/versions/{id}/status` | `{ status }`: UPLOADED, EXTRACTING, REVIEW, FAILED, APPROVED |

Changes go through Next.js server actions in `src/app/actions.ts` (not a public REST API). Each checks permission, organization and input, and writes the audit log.

| Action | Permission |
|---|---|
| uploadTechPack, analyzeVersion | upload |
| reviewItem, confirmVerified, addItem, resolveIssue, saveQuestion | review |
| generateBom, saveBomLine, setOrderQty | editBom (approve/reject a line: approve) |
| setApproval | approve |
| addUser, toggleUser | manageUsers |

Rate limits: 8 sign-in attempts per email and address per 15 minutes; 20 analyses per organization per hour.
