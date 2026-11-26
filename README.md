# SludgeWise — Smart Industrial Sludge Management System

SludgeWise is a full-stack industrial environmental management platform built for Effluent Treatment Plants (ETPs) to digitally track, analyse, and manage sludge from generation through characterisation, dewatering, storage, transportation, disposal, and CPCB / KSPCB compliance.

## Technology Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, React Router DOM, Recharts, Lucide React
- **Backend:** Node.js, Express.js, REST API, Multer (file uploads), PDFKit (PDF reports), ExcelJS (`.xlsx` reports)
- **Database:** MongoDB with Mongoose (`MONGODB_URI`), with automatic persistent local JSON store fallback (`./data/sludgewise-db.json`) when running in preview without an external MongoDB instance
- **Authentication & Security:** JWT (`Authorization: Bearer` in memory), `bcryptjs` password hashing, role-based access control (`Administrator`, `ETP Operator`, `Environmental Officer`), input sanitization, audit logs, and confined file uploads

## Project Folder Structure

```
├── server.ts                          # Express + Vite server entry point (port 3000)
├── server/
│   ├── types/index.ts                 # Domain TypeScript interfaces
│   ├── models/mongooseModels.ts       # 14 Mongoose schemas & models
│   ├── db/repository.ts               # MongoDB/local store adapter + seed data
│   ├── middleware/auth.ts             # JWT, RBAC, audit trail, Multer config
│   ├── utils/calculations.ts          # Sludge generation, solids, reduction, storage math
│   └── routes/
│       ├── authRoutes.ts              # /api/auth/*
│       ├── adminRoutes.ts             # /api/users, /industries, /etp-units, /settings, /notifications, /audit-logs
│       ├── operationsRoutes.ts        # /api/dashboard/summary, /sludge-generation, /characterisation, /processing, /volume-reduction
│       ├── logisticsComplianceRoutes.ts # /api/storage, /transportation, /disposal, /compliance, /safety-inspections
│       └── reportsRoutes.ts           # /api/analytics, /api/reports/export (PDF & Excel)
└── src/
    ├── types/index.ts                 # Frontend shared types
    ├── context/AuthContext.tsx        # In-memory JWT auth & RBAC state
    ├── services/api.ts                # Authenticated API & file upload/download client
    ├── components/                    # Reusable Layout, Sidebar, Header, UI primitives
    └── pages/                         # All 12 functional modules + Login/Register
```

## Setup Instructions

1. Install dependencies:
   ```bash
   npm install
   ```
2. Optional environment variables (`.env`):
   - `MONGODB_URI` — MongoDB connection string (leave empty to use local persistent store)
   - `JWT_SECRET` — Secret for signing JWT tokens (auto-generated in memory if omitted)
3. Start development server:
   ```bash
   npm run dev
   ```
4. Build for production:
   ```bash
   npm run build
   npm start
   ```

## REST API Overview

- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/demo-login`, `GET /api/auth/me`
- `GET /api/dashboard/summary` — KPIs, trend charts, storage utilization, disposal distribution, and live threshold alerts
- `GET/POST/DELETE /api/sludge-generation` — Daily/weekly/monthly sludge logs with auto-calculated `kg/m³` rate
- `GET/POST/DELETE /api/characterisation` — Physical & chemical parameters, lab PDF/image upload, configurable limit flags
- `GET/POST/DELETE /api/processing` — Thickening, conditioning, dewatering, drying, mechanical stages & efficiency metrics
- `GET /api/volume-reduction` — Mass vs moisture vs estimated volume reduction and disposal cost savings
- `GET/POST/PUT /api/storage` & `POST /api/storage/:id/leachate|odour` — Capacity, duration, leachate & odour logs
- `GET/POST /api/transportation` & `PATCH /api/transportation/:id/status` — Manifests, transporter & delivery tracking
- `GET/POST /api/disposal` & `PATCH /api/disposal/:id/verify` — TSDF/kiln disposal certificates & Environmental Officer verification
- `GET/POST /api/compliance` & `GET/POST /api/safety-inspections` — CPCB/KSPCB records, PPE, and incident tracking
- `GET /api/reports/export?reportType=...&format=pdf|excel` — Server-generated PDF and Excel reports
