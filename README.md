# SkillDesk (Server API)

SkillDesk Server is the REST API powering the SkillDesk workshop booking platform. It provides user synchronization, workshop discovery and management, student bookings, Stripe Checkout payments, and administrator tools.

## Live Links & Repositories
- **Live Server URL:** https://skill-desk-server.vercel.app
- **Live Client URL:** https://skilldesk.netlify.app
- **Server Repository:** https://github.com/Eshtiaque/Skill-desk-server
- **Client Repository:** https://github.com/Eshtiaque/-Skill-desk-client

## Tech Stack

- **Node.js** — JavaScript runtime
- **Express `^5.3.0`** — HTTP API and routing
- **MongoDB + Mongoose `^9.13.6`** — persistence and schemas
- **JSON Web Token (`jsonwebtoken` `^9.0.3`)** — bearer-token authentication
- **Stripe `^23.4.0`** — Checkout sessions and payment verification
- **CORS `^2.8.6`** — configured client-origin access
- **dotenv `^18.0.10`** — environment configuration
- **Nodemon `^3.1.14`** (development) — automatic server restarts

## Roles, Security & Middleware

The API defines three roles: `student`, `instructor`, and `admin`.

- `verifyJWT` requires an `Authorization: Bearer <token>` header, verifies the JWT with `JWT_SECRET`, reloads the account from MongoDB, and rejects missing, invalid, expired, unknown, or blocked accounts.
- `verifyRole(...roles)` limits protected routes to the listed roles. Admin routes apply both middleware checks to every route.
- Workshop updates and deletes check that the authenticated user owns the workshop, except for admins. Booking status updates check the workshop's actual instructor, rather than trusting the booking's instructor field. Booking deletion checks the booking's student owner, except for admins.
- Workshop create/update validates required text fields, dates, prices, and seat counts. Booking status and user-role updates use allowlists. Booking/payment handlers also validate resource IDs and enforce ownership where applicable.

## API Endpoints Overview

Protected endpoints require `Authorization: Bearer <token>`. Ownership rules are enforced in the controller in addition to the route-level role middleware.

### Auth

| Method | Route | Required Role | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/auth/sync` | Public | Create or synchronize a user and issue a JWT. |
| `GET` | `/api/auth/me` | Authenticated | Return the current authenticated user. |

### Workshops

| Method | Route | Required Role | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/workshops` | Public | List workshops; supports search, category, sort, page, and limit query parameters. |
| `GET` | `/api/workshops/mine` | Instructor or admin | List workshops owned by the instructor, or all workshops for an admin. |
| `GET` | `/api/workshops/:id` | Public | Get a workshop by ID. |
| `POST` | `/api/workshops` | Instructor or admin | Create a workshop. |
| `PATCH` | `/api/workshops/:id` | Instructor or admin | Update an owned workshop; admins may update any workshop. |
| `DELETE` | `/api/workshops/:id` | Instructor or admin | Delete an owned workshop; admins may delete any workshop. |

### Bookings

| Method | Route | Required Role | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/bookings` | Student | Create a pending booking for a workshop with available seats. |
| `GET` | `/api/bookings/mine` | Student | List the authenticated student's bookings. |
| `GET` | `/api/bookings/instructor` | Instructor or admin | List bookings for the instructor's workshops, or all bookings for an admin. |
| `PATCH` | `/api/bookings/:id/status` | Instructor or admin | Update a booking status (`pending`, `paid`, `approved`, `completed`, or `cancelled`); instructors must own the associated workshop. |
| `DELETE` | `/api/bookings/:id` | Authenticated owner or admin | Delete an owned pending booking; admins may delete any booking. |

### Payments

| Method | Route | Required Role | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/payments/create-checkout-session` | Student | Create a Stripe Checkout session for the student's pending booking. |
| `POST` | `/api/payments/verify` | Student | Verify a Checkout session against the authenticated student's booking. |

### Admin

All admin routes require the `admin` role.

| Method | Route | Required Role | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/admin/users` | Admin | List users. |
| `PATCH` | `/api/admin/users/:id/role` | Admin | Change a user's role to `student`, `instructor`, or `admin`. |
| `PATCH` | `/api/admin/users/:id/block` | Admin | Toggle a user's blocked state. |
| `GET` | `/api/admin/payments` | Admin | List bookings with payment and related user/workshop details. |
| `GET` | `/api/admin/stats` | Admin | Return user, workshop, booking, and paid-booking revenue totals. |

## Booking & Payment Flow

1. A student creates a booking. The server checks that the workshop exists and has available seats. A database unique index on `(workshop, student)` prevents the same student from booking the same workshop more than once.
2. The student requests a Checkout session for their pending booking. For a paid workshop, the server creates a Stripe Checkout session in BDT and returns its URL. For a free workshop, the server marks the booking paid and decrements `availableSeats` directly.
3. After Checkout, the client sends the returned `sessionId` and `bookingId` to `POST /api/payments/verify`. The server retrieves the session from Stripe and checks its payment status, mode, booking/workshop metadata, currency, and amount before marking the pending booking `Paid` and decrementing `availableSeats`.

Use Stripe test-mode credentials for sandbox testing. A client redirect or client-provided payment status alone does not verify a Stripe Checkout payment.

## Token Storage & Design Decision

`POST /api/auth/sync` returns a JWT signed with `JWT_SECRET` and a seven-day expiry. Protected requests send it as a bearer token. The server verifies the token and reloads the user on each request; client-side persistence should follow the client application's README and must not expose the token in public/shared contexts.

A key backend decision is to verify Stripe session details server-side before applying the payment transition, and to check actual workshop ownership for instructor booking-status updates rather than trusting client-supplied ownership data.

## Local Setup & Environment Variables

1. Install a supported Node.js release and make MongoDB available.
2. From the repository root, install dependencies:

   ```sh
   npm install
   ```

3. Create a `.env` file in the repository root using the template below. Replace every placeholder with your own local/deployment value; never commit real secrets.
4. Start the development server:

   ```sh
   npm run dev
   ```

   Or start it without Nodemon:

   ```sh
   npm start
   ```

The API listens on `PORT` (default `5000`). `GET /` is a health check. `MONGO_URI` and `JWT_SECRET` are needed for normal server operation; `STRIPE_SECRET_KEY` is needed for paid Checkout sessions. `CLIENT_URL` configures CORS and Checkout return URLs (default `http://localhost:3000`).

For Vercel, deploy this repository with the included `vercel.json` and configure the same environment variables in the Vercel project settings. The serverless handler reuses an existing Mongoose connection in warm instances. For Render or another persistent Node.js host, use `npm start`.

```dotenv
MONGO_URI=<MONGODB_CONNECTION_URI>
JWT_SECRET=<LONG_RANDOM_JWT_SECRET>
STRIPE_SECRET_KEY=<STRIPE_TEST_SECRET_KEY>
CLIENT_URL=<CLIENT_ORIGIN_URL>
PORT=<PORT_NUMBER>
```

The database connection code reads `MONGO_URI` (not `MONGODB_URI`).
