Product scope
I would divide the application into four main experiences.

No authentication required. Visitors can browse available tools, but cannot see their owners or request anything.

Includes a LendLoop logo/wordmark, tagline, available tools grid, category labels, and a prominent Clerk sign-in button.

B. Authenticated dashboard

The main workspace after authentication.

Includes tool discovery, category filters, availability indicators, tool listing creation, and navigation to My Listings, My Requests and Incoming Requests.

C. Tool detail and borrowing
Each tool has a detail page with condition, description, availability, and a date-range borrowing request.

D. Request management
Lenders can approve or decline incoming requests. Borrowers can view their request status. Active loans can be marked returned.

2. Functional requirements
Feature	Scope	Priority
Clerk authentication	Sign in / sign out	P0
Public tool discovery	Read-only tool catalogue	P0
Create listing	Name, category, condition, description	P0
Edit/delete listing	Owner-only	P0
Category filtering	Filter available tools	P0
Borrow requests	Select start and end dates	P0
Approve/decline	Lender-only	P0
Loan lifecycle	Track active and returned loans	P0
My Listings	Own listed tools	P0
My Requests	Requests created by user	P0
Incoming Requests	Requests on own tools	P0
Admin dashboard	Global moderation and management	P0
Trusted Lender	Admin-controlled designation	P0
Request notifications	n8n webhook	P0
Overdue reminders	Daily n8n schedule	P0
Automation activity	Reminder and notification history	P1

Important product decisions:

A pending request does not reserve a tool. Only an approved loan blocks overlapping date ranges.

Two approved loans must never overlap for the same tool. This check must happen inside a Convex mutation, not just in the UI.

A user cannot request their own tool. A user cannot delete a listing that has an active loan.

For the MVP, the lender marks a loan as returned. The borrower can see the updated status.
3. Architecture








clerk.com


Component	Responsibility
Next.js App Router	UI, routes, server/client components
Clerk	Identity and authentication
Convex	Database, queries, mutations, authorization
n8n	Notifications, scheduled reminders, retries
Docker	Local n8n infrastructure

Architectural rule
The flow should look like this:
1. User interacts with Next.js.
2. Clerk authenticates the user.
3. Convex verifies identity and application permissions.
4. Convex processes the business operation.
5. Convex creates an automation event.
6. A Convex action delivers a signed webhook to n8n.
7. n8n processes the event and sends the notification.
8. n8n calls back to Convex for reminder updates and automation activity.
Do not let n8n directly manipulate application tables or bypass business logic.
4. Convex data model
Keep the schema relatively small.
Table	Important fields
users	clerkId, email, name, role, isTrustedLender
tools	ownerId, name, category, condition, description, createdAt
requests	toolId, borrowerId, lenderId, startDate, endDate, status
loans	requestId, toolId, borrowerId, lenderId, startDate, endDate, status, returnedAt
automationEvents	eventId, type, payload, status, attempts, createdAt
reminderLogs	idempotencyKey, loanId, borrowerId, sentAt, status

Suggested enums:
type UserRole = "admin" | "user";

type RequestStatus =
  | "pending"
  | "approved"
  | "declined"
  | "cancelled";

type LoanStatus =
  | "active"
  | "returned";

type ToolCategory =
  | "power_tools"
  | "garden"
  | "kitchen"
  | "camping"
  | "automotive"
  | "other";

type ToolCondition =
  | "new"
  | "like_new"
  | "good"
  | "fair";


Use indexed queries for ownership, tool lookups, requests, and overdue loans.

Use date-only strings in YYYY-MM-DD format for borrowing dates. Treat the end date as exclusive when checking overlaps, so adjacent bookings do not conflict.
5. Role-based access control
This is one of the most important evaluation criteria.

Never trust the frontend to enforce permissions.
Action	User	Admin
Browse tools	Yes	Yes
Create listing	Yes	Yes
Edit own listing	Yes	Yes
Edit another user's listing	No	Yes
Delete own listing	Yes	Yes
Delete any listing	No	Yes
Request a tool	Yes	Yes
Approve own incoming requests	Yes	Yes
View own loans	Yes	Yes
View all loans	No	Yes
Mark own loan returned	Yes	Yes
Designate Trusted Lender	No	Yes

Implementation requirements:
- Read authenticated identity from Convex's verified Clerk identity.
- Never accept userId, role, or ownerId from the client as proof of authorization.
- Resolve the user's application role from the Convex users table.
- Create a reusable requireUser() helper.
- Create a reusable requireAdmin() helper.
- Check resource ownership inside every relevant mutation.
- Prevent users from modifying their own role or trusted status.
- Bootstrap the initial admin through a server-side environment variable allowlist, never through a public mutation.
6. n8n automation design
I would implement three workflows, even though only two are mandatory.
Workflow 1 — Request notifications

P0

TRIGGER: Convex signed webhook
Convex event

Request created / approved / declined

Webhook receives payload

Verify HMAC signature

Check event idempotency

Send notification

Email or mock notification

Record execution result

Notify the lender when a request arrives. Notify the borrower when it is approved or declined.

The webhook should receive only the recipient, relevant tool name, request ID, event type, and necessary date information.

Workflow 2 — Overdue reminders

P0

TRIGGER: Daily schedule, e.g. 9 AM
Daily schedule

Fetch overdue loans

Signed Convex HTTP request

Check reminder idempotency

Send borrower reminder

Write reminder status to Convex

Update automation activity

Only active loans whose end date has passed are overdue.

Workflow 3 — Automation error handler

P0

Capture failed executions, log error details, and make failed events visible. Configure retries with backoff and ensure permanent failures can be inspected and replayed.

Security requirements for automation
Use HMAC-SHA256 signatures.

For outbound requests:

X-LendLoop-Timestamp

X-LendLoop-Signature

Sign the timestamp concatenated with the exact raw request body. Verify signatures using constant-time comparison and reject stale timestamps.

For inbound n8n-to-Convex requests, use the same approach with a separate integration secret.

Secrets should live in environment variables and n8n credentials. Never commit secrets into workflow exports.

Idempotency:

A reminder should have a deterministic key such as:
overdue:{loanId}:{dueDate}


Use a unique Convex index and an atomic claim/update operation to prevent duplicate reminders during retries or concurrent executions.

For request notifications, use the Convex event ID as the idempotency key.
7. Suggested repository structure
lendloop/
│
├── app/
│   ├── (public)/
│   │   └── page.tsx
│   ├── (authenticated)/
│   │   ├── dashboard/
│   │   ├── tools/
│   │   ├── my-listings/
│   │   ├── my-requests/
│   │   ├── incoming-requests/
│   │   └── admin/
│   ├── layout.tsx
│   └── globals.css
│
├── components/
│   ├── ui/
│   ├── tools/
│   ├── requests/
│   └── dashboard/
│
├── convex/
│   ├── schema.ts
│   ├── auth.config.ts
│   ├── users.ts
│   ├── tools.ts
│   ├── requests.ts
│   ├── loans.ts
│   ├── admin.ts
│   ├── automation.ts
│   ├── http.ts
│   └── lib/
│       ├── auth.ts
│       ├── permissions.ts
│       └── validation.ts
│
├── n8n/
│   ├── workflows/
│   │   ├── request-notifications.json
│   │   ├── overdue-reminders.json
│   │   └── error-handler.json
│   └── README.md
│
├── docker-compose.yml
├── .env.example
├── README.md
└── package.json


This is a suggested structure, not a requirement to create empty abstractions. Keep modules small and cohesive.
8. Development phases
I would explicitly instruct Codex to build in phases rather than ask it to generate the entire product in one shot.
1. Phase 1 — Foundation
   
   Initialize Next.js, TypeScript, Clerk and Convex. Configure authentication, user synchronization, schema and role helpers.
   Must work before continuing
2. Phase 2 — Core application
   
   Build public catalogue, authenticated dashboard, tool CRUD, category filters and request management.
3. Phase 3 — Loan lifecycle
   
   Implement approvals, declines, overlapping date validation, loan creation, return functionality and status tracking.
4. Phase 4 — Admin and authorization
   
   Implement admin controls, trusted lender designation, global loan access and negative permission tests.
5. Phase 5 — n8n integration
   
   Implement signed webhook delivery, notification workflow, overdue reminder workflow, writebacks, retries and error handling.
6. Phase 6 — Polish and documentation
   
   Add automation activity, loading/empty/error states, responsive UI, tests, Docker Compose and README.
9. Testing and acceptance criteria
Codex should not consider the project complete merely because the pages render.
Test	Expected result
Anonymous user visits landing page	Can browse tools
Anonymous user attempts to create listing	Rejected
User edits another user's tool	Rejected
User approves another lender's request	Rejected
Admin deletes another user's listing	Allowed
User requests own tool	Rejected
Two users request overlapping approved dates	Second approval rejected
Request is created	Signed n8n event delivered
Invalid webhook signature	Request rejected
Same event is retried	No duplicate notification
Overdue loan detected	Borrower reminded
Same reminder runs twice	Only one reminder recorded
n8n execution fails	Failure visible and retryable
Loan returned	No longer considered overdue

Include unit tests for business logic and integration tests for authorization and webhook flows.
10. Environment variables
Your .env.example should document at least:
# Next.js
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=
CLERK_SECRET_KEY=
NEXT_PUBLIC_CONVEX_URL=
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up

# Convex
CLERK_JWT_ISSUER_DOMAIN=
ADMIN_EMAILS=
N8N_WEBHOOK_URL=
N8N_WEBHOOK_SECRET=
N8N_API_SECRET=

# n8n
N8N_ENCRYPTION_KEY=
N8N_WEBHOOK_SECRET=
N8N_API_SECRET=


Use actual Clerk/Convex integration configuration appropriate to the installed package versions. Keep server-only variables out of NEXT_PUBLIC_ variables.
11. README and production considerations
The README must explain how to:
- Install dependencies and run Next.js.
- Create and configure Clerk.
- Deploy or run Convex locally.
- Start n8n with Docker Compose.
- Import the three workflows.
- Configure n8n credentials.
- Configure webhook secrets.
- Test request notifications and overdue reminders.
- Bootstrap an admin account.
- Run tests and troubleshoot failures.
For the production note, discuss rate limiting, email provider integration, monitoring, secret rotation, data retention, backups, abuse prevention, webhook replay protection, and multi-instance n8n reliability.