# API
All routes need the session cookie and are limited to the signed-in user's organization (otherwise 401 or 404).

| Method | Route | Returns |
|---|---|---|
| GET | `/api/versions/{id}/export?format=xlsx|pdf` | Export file |
| GET | `/api/versions/{id}/file` | Original upload |
| GET | `/api/versions/{id}/status` | `{ status }`: UPLOADED, EXTRACTING, REVIEW, FAILED, APPROVED |
| GET | `/api/report/{key}?format=xlsx|pdf&buyerId=&from=&to=` | Report: order-status, buyer-performance, style-costing, cost-variance, profitability, daily-actions, fabric-consumption, materials, shipment, productivity, approvals |
| GET | `/api/report/order?id={orderId}&format=xlsx|pdf` | Order summary |
| GET | `/api/costing/{id}?format=xlsx|pdf` | Costing export |
| GET | `/api/calc/{id}?format=xlsx|pdf` | Saved calculation |
| GET | `/api/excel/{id}` | Workbook export |
| GET | `/api/documents/{id}` | File (manager-only files: 404 for others) |
| GET | `/api/email/{id}` | Saved draft as .eml |
| GET | `/api/search?q=` | Search results (JSON) |

Changes go through Next.js server actions in `src/app/actions.ts` (not a public REST API). Module actions are in `src/app/mod/actions.ts`. Each checks permission, organization and input, and writes the audit log.

| Action | Permission |
|---|---|
| uploadTechPack, analyzeVersion | upload |
| reviewItem, confirmVerified, addItem, resolveIssue, saveQuestion | review |
| generateBom, saveBomLine, setOrderQty | editBom (approve/reject a line: approve) |
| setApproval | approve |
| addUser, toggleUser | manageUsers |
| saveRecord, duplicateOrder, saveTemplate, generateTna, saveActivity, createSheet, saveCostVersion, costStatus (approve/reject: approve), saveCalculation, emailAi, saveEmail, sendChat, cleanWorkbook, excelAi | edit |
| uploadDocument, uploadWorkbook | upload |
| deleteRecord, saveSettings | approve |
| saveReminder, changePassword | any signed-in user |

Rate limits: 8 sign-in attempts per email and address per 15 minutes; 20 analyses and 120 other AI requests per organization per hour.
