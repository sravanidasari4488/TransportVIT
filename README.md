# VIT-AP Bus Transport Management System
 
## Overview
 
A campus bus transport app for VIT-AP (Vijayawada & Guntur routes). Students view their assigned route, track live bus position on a map, and see stop-level arrival times. Admin/faculty monitor arrivals across all routes, upload student rosters, and manage fee records.
 
**Stack:** React Native (Expo) frontend, Node.js/Express backend, MongoDB (Mongoose), Socket.IO for live arrival events, HTTP polling for GPS position.
 
## Architecture
 
```
[GPS device / external client]
        │  GET/POST /api/gps/update_location  (x-device-key)
        ▼
[Express API + MongoDB]  ──REST──►  [Expo app: students & faculty]
        │
        │  Socket.IO → room `route-{ROUTEID}`
        ▼
[Connected clients in that route room]
```
 
| Layer | Technology | Role |
|-------|------------|------|
| Frontend | Expo, React Native, TypeScript | Mobile UI, maps, Socket.IO client |
| Backend | Express, Socket.IO, Mongoose | REST API, WebSocket server |
| Database | MongoDB | Routes, GPS points, arrivals, users, fees |
 
## Highlights
 
- **Room-based Socket.IO isolation** — clients join `route-{ROUTEID}` rooms so a student watching VV1 never receives VV2 traffic. The faculty dashboard joins every room on one connection to monitor all routes at once.
- **Hybrid real-time model** — arrivals push instantly over Socket.IO; GPS position is pulled via polling (10s map refresh, 30s arrival refresh), since live position tolerates a small lag but arrival events shouldn't be missed.
- **Proximity detection** — Haversine distance calculation matches bus GPS to the nearest stop (50 m server-side threshold, defined once as `ARRIVAL_RADIUS_METERS`; one arrival record per route + stop per day).
- **Compound indexes** on `Arrival` (`routeId + stopName + arrivalTimestamp`) and `Tracker` (`routeId/busNumber + currentTime`) to keep dashboard queries fast as arrival history grows.
## How location updates flow
 
There are three ingestion paths:
 
1. **External GPS ingestion** — a device calls `POST /api/gps/update_location` (or the legacy `GET` form used by the GSM firmware) with its `x-device-key`, which saves a GPS point, runs Haversine proximity against the route's stops, creates an `Arrival` record if the bus is near an unvisited stop, and emits `arrival-update` + `gps-update` to the route's Socket.IO room.
2. **Client-side detection** — the map screen also polls GPS directly and independently detects proximity (200m threshold), posting to `/api/arrivals` when it detects an arrival — a second, client-driven path to the same result.
3. **Tracker heartbeat** — a separate `Tracker` document tracks device online/offline status via a "last seen within 5 minutes" heuristic. This path is REST-only and does not emit Socket.IO events.
Arrivals detected from GPS are stored with `source: "gps-auto"`; their occupancy / weather / traffic fields are schema defaults, not measurements. Duplicate arrivals are prevented in `arrivalService` (one arrival per route+stop+day), not the socket layer — there's no batching or debouncing on emits, so each GPS hit or POST triggers an immediate broadcast.
 
## Database Design
 
MongoDB via Mongoose, no `2dsphere`/geospatial indexes — proximity is computed in application code (`distanceUtils.js`), not with MongoDB's native geo queries.
 
| Collection | Purpose | Notable indexes |
|---|---|---|
| `BusRoute` | Route + embedded stops, driver, vehicle, capacity | `routeId` (unique) |
| `GpsLocation` | Raw GPS points | none (sorted by timestamp at query time) |
| `Arrival` | Stop arrival records, delay/status | `routeId+stopName+arrivalTimestamp`, `busNumber+arrivalTimestamp` |
| `Tracker` | Per-bus device/online state | `routeId+currentTime`, `status`, `isOnline` |
| `User` | Auth, role, assigned route, fee status | `regNo` (unique), `email` (unique) |
| `StudentFees` | Semester fee records from CSV upload | `regNumber`, `semester` |
 
## Authentication & Security

Login is custom **JWT + bcrypt**. Students sign in with registration number + password; the admin signs in with the account configured through `ADMIN_EMAIL` / `ADMIN_PASSWORD`. Firebase and Clerk are legacy dependencies from earlier iterations and are not used for API auth.

| Area | Protection |
|---|---|
| `/api/admin/*` | JWT required, `admin` role only |
| `/api/users` (list, create, update, delete) | JWT required, `admin` role only |
| `/api/users/:regNo`, `/preferences` | JWT required, the user themself or an admin |
| `/api/gps/update_location` | `x-device-key` header (shared secret held by the tracker hardware) |
| `/api/auth/*` | Rate limited; OTP attempts capped at 5; OTPs generated with `crypto.randomInt` |
| Secrets | Read from environment by `config/index.js`; the server refuses to start without `MONGO_URI`, `JWT_SECRET`, `GPS_DEVICE_KEY` |
| CORS / Socket.IO | Origin allow-list from `CORS_ORIGINS` (native apps send no `Origin`) |
| Errors | Central handler; 5xx messages are hidden in production |

**Known gaps:** read-only fleet endpoints (`/api/routes`, `/api/arrivals`, `/api/analytics`, `/api/trackers`, `/api/student-fees`) are still public, and the OTP store is in-memory (single instance only). New students get a first-login password derived from their name and must change it on first login.

## Tech Stack
 
| Category | Frontend | Backend |
|---|---|---|
| Core | Expo, React Native, TypeScript | Node.js, Express |
| Real-time | socket.io-client | socket.io |
| Data | axios, zustand | Mongoose, MongoDB |
| Maps | react-native-webview, Google Maps | — |
| Auth | AsyncStorage session | jsonwebtoken, bcryptjs |
| Other | NativeWind/Tailwind | multer, csv-parser, nodemailer |
 
Deployed on Railway (backend) and Expo (mobile).
 
## Setup
 
**Backend**
```bash
cd Backend
npm install
cp .env.example .env        # fill in MONGO_URI, JWT_SECRET, GPS_DEVICE_KEY, ADMIN_PASSWORD
npm run admin:set-password  # creates/updates the admin account from ADMIN_EMAIL / ADMIN_PASSWORD
npm run dev
npm test                    # unit tests (Haversine, arrival detection, auth middleware)
```

Generate secrets with `openssl rand -hex 32`. The tracker must send `x-device-key: <GPS_DEVICE_KEY>` with each location update.

**Frontend**
```bash
cd Frontend
npm install
# Set apiUrl in app.json → extra.apiUrl
npm start
```

Seed sample data: `node scripts/seedRoutes.js`, `addSampleGpsData.js`, `addSampleTrackerData.js`.
 
## Project Structure

```
Backend/
├── server.js              # Express app + startup
├── config/                # Validated environment config (fails fast)
├── constants.js           # Roles, socket events, radii, limits
├── middleware/            # auth (JWT, roles, device key), rate limit, error handler
├── controllers/           # HTTP layer: validate input, call services, send responses
├── services/              # arrivalService (stop detection), gpsService (ingest + broadcast)
├── realtime/socket.js     # Socket.IO setup and emitToRoute()
├── models/                # Mongoose schemas
├── routes/                # /api/* route definitions
├── utils/distanceUtils.js # Haversine proximity
├── scripts/               # Seed data, admin password setup
└── tests/                 # Jest unit tests

Frontend/
├── app/
│   ├── (auth)/            # Login, AuthProvider
│   ├── Student/           # Student screens
│   ├── Faculty/           # Admin/faculty screens
│   ├── routes/            # Per-route map screens (VV1-10, GV1-10, thin wrappers over BusRouteScreen)
│   └── utils/http.ts      # fetch with base-URL fallback + Bearer token
└── src/services/          # API and socket service layers
```
