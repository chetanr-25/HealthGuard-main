# HealthGuard AI

A pregnancy and maternal health companion web application for tracking vitals, medications, appointments, emergency readiness, and AI-assisted pregnancy education.

> **Winter of Code Social (WOCS):** This project participates in [Winter of Code Social](https://woc.codesocial.tech) (Nov 1, 2026 – Jan 31, 2027). New here? Read [`CONTRIBUTING.md`](CONTRIBUTING.md), browse open issues, and join the [WOCS Discord](https://discord.gg/MSTNyRSPYW).

[![WOCS](https://img.shields.io/badge/Winter_of_Code_Social-2026--2027-4F46E5)](https://woc.codesocial.tech)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-15.2.8-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.1.9-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.io/)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres_%26_Realtime-3FCF8E?logo=supabase&logoColor=white)](https://supabase.com/)
[![Clerk](https://img.shields.io/badge/Clerk-Auth-6C47FF?logo=clerk&logoColor=white)](https://clerk.com/)
[![Gemini](https://img.shields.io/badge/Google_Gemini-2.5_Flash-4285F4?logo=googlegemini&logoColor=white)](https://ai.google.dev/)
[![OpenAI](https://img.shields.io/badge/OpenAI-LangChain-412991?logo=openai&logoColor=white)](https://openai.com/)
[![Vercel](https://img.shields.io/badge/Vercel-Deployed-000000?logo=vercel&logoColor=white)](https://vercel.com/)

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Tech Stack](#tech-stack)
- [Architecture & Project Structure](#architecture--project-structure)
- [Prerequisites](#prerequisites)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [Database Setup](#database-setup)
- [Authentication](#authentication)
- [AI Chatbot](#ai-chatbot)
- [Scripts](#scripts)
- [Deployment](#deployment)
- [Troubleshooting](#troubleshooting)
- [Medical Disclaimer](#medical-disclaimer)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)
- [Acknowledgements](#acknowledgements)

## Overview

HealthGuard AI is a Next.js (App Router) web application designed for expectant parents who want a single workspace to monitor pregnancy progress, log daily health readings, manage medications and prenatal appointments, and quickly access emergency information.

It combines Clerk authentication, a Supabase PostgreSQL backend with Row Level Security (RLS) and realtime subscriptions, and AI-powered features built primarily with Google Gemini (`@google/generative-ai`), alongside LangChain/OpenAI packages used in a test API route. The repository is built with v0.app and deployed on Vercel.

> [!NOTE]
> The repository includes detailed setup guides ([`SUPABASE_SETUP.md`](SUPABASE_SETUP.md), [`AUTHENTICATION_SETUP.md`](AUTHENTICATION_SETUP.md), [`AI_CHATBOT_SETUP.md`](AI_CHATBOT_SETUP.md), [`FIX_CONSOLE_ERRORS.md`](FIX_CONSOLE_ERRORS.md)). Some of those docs are out of sync with the current source code—where they differ, this README reflects the actual code.

## Features

### Dashboard & Vitals
- **Dashboard (`/dashboard`)**: Welcome header, health stats grid, AI health insights card, today's tasks, pregnancy timeline widget, quick-action button, and an interactive onboarding tour (completion state stored in `localStorage`).
- **Health Monitoring (`/health-monitoring`)**: Log readings and view vitals, history, and trends across six types (`heart_rate`, `blood_pressure`, `weight`, `temperature`, `blood_sugar`, `oxygen_saturation`) with five status levels (`normal`, `elevated`, `high`, `low`, `critical`).
- **Pregnancy Timeline (`/pregnancy-timeline`)**: Trimester tabs, progress indicator, week cards, and detail modals for tracking gestational progress.
- **AI Risk Predictor (`/ai-risk-predictor`)**: Risk score breakdown, historical chart, contributing factors, recommendations, and medical disclaimers powered by `lib/aiAgent.ts` and cached in `localStorage` for 24 hours (`lib/hooks/useHealthRiskAssessment.ts`).

### Medications & Appointments
- **Medications (`/medications`)**: Today's medications, schedule, history, all-medications view, reminder settings, adherence analytics (`lib/medicationAnalytics.ts`), and AI-assisted smart suggestions (`lib/smartReminderAgent.ts`).
- **Appointments (`/appointments`)**: Add and manage prenatal, ultrasound, blood test, consultation, emergency, and follow-up visits with calendar view, list view, and reminders panel.

### Emergency Contacts & Emergency Page
- **Emergency Page (`/emergency`)**: Emergency mode toggle, quick emergency call hero section, status selector, warning signs, pregnancy emergency guide, hospital go-bag checklist, and a copyable medical info card.
- **Emergency Contacts**: Stored in Supabase (`emergency_contacts`) with `high`, `medium`, and `low` priority levels via `lib/hooks/useEmergencyContacts.ts`.

### AI Education Chatbot
- **Education Hub (`/education`)**: Categorized tabs (`For You`, `Pregnancy Stages`, `Health & Wellness`, `Nutrition`, `Baby Care`, `Labor & Delivery`, `Postpartum`), search input, language selector UI, article detail modal, and video player modal.
- **Ask AI Assistant (`components/education/chat-modal.tsx`)**: Floating Ask AI button opening a chat modal with welcome message, suggested questions, emergency alerts, copy-to-clipboard sharing, clear-chat button, and thumbs up/down feedback persisted in `localStorage` (`lib/feedback.ts`).
- **Safety Guardrails (`lib/safetyGuardrails.ts`, `lib/emergencyDetection.ts`)**: Emergency and self-harm detection, week-specific rules, risk classification (`low`, `medium`, `high`, `critical`), response pattern checks, and automatic medical disclaimer appending.

### Security & Privacy
- **Authentication**: ClerkProvider wraps the entire app in `app/layout.tsx`, with dedicated `/sign-in` and `/sign-up` routes and a `UserButton` in the top navigation.
- **Row Level Security**: Supabase RLS policies scope user records by matching `clerk_user_id = auth.jwt() ->> 'sub'` (see [Database Setup](#database-setup) for a caveat on `smart_suggestions` in `database/schema.sql`).
- **Settings (`/settings`)**: UI panels for profile, pregnancy info, notifications, privacy/security, health data management, language/region, accessibility, connected devices, preferences, help, and about. <!-- TODO: confirm which settings panels persist to Supabase vs static UI -->

## Tech Stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js `15.2.8` (App Router) |
| Language | TypeScript `^5` |
| UI Library | React `^19`, shadcn/ui (`new-york` style), Radix UI primitives, `lucide-react` |
| Styling | Tailwind CSS `^4.1.9`, `@tailwindcss/postcss`, `tw-animate-css` |
| Charts & Forms | Recharts, `react-circular-progressbar`, `react-day-picker`, `react-hook-form`, Zod `^3.25.76` |
| Authentication | Clerk (`@clerk/nextjs` `^6.33.7`) |
| Database & Realtime | Supabase (`@supabase/supabase-js` `^2.75.1`, PostgreSQL, RLS, Realtime) |
| AI / LLM | Google Gemini via `@google/generative-ai` `^0.24.1` (`gemini-2.5-flash` in `lib/` agents); LangChain (`langchain` `^1.0.1`, `@langchain/core` `^1.0.1`, `@langchain/openai` `^1.0.0`, `gpt-4o` in `app/api/test-simple/route.ts`) |
| Analytics & Hosting | `@vercel/analytics`, Vercel |

## Architecture & Project Structure

```text
.
├── app/
│   ├── layout.tsx                  # Root layout with ClerkProvider, Geist fonts, Vercel Analytics
│   ├── page.tsx                    # Redirects `/` -> `/landing`
│   ├── landing/page.tsx            # Public landing page
│   ├── sign-in/[[...sign-in]]/     # Clerk sign-in route
│   ├── sign-up/[[...sign-up]]/     # Clerk sign-up route
│   ├── dashboard/                  # Main dashboard + layout.tsx (client-side Clerk auth guard)
│   ├── health-monitoring/          # Vitals logging, history, and trends
│   ├── medications/                # Medication schedule, adherence analytics, smart suggestions
│   ├── appointments/               # Calendar/list views and reminders
│   ├── emergency/                  # Emergency mode, contacts, warning signs, checklists
│   ├── education/                  # Educational tabs + Ask AI chat modal
│   ├── ai-risk-predictor/          # AI pregnancy risk assessment UI
│   ├── pregnancy-timeline/         # Week-by-week pregnancy timeline
│   ├── settings/                   # App and profile settings categories
│   ├── globals.css                 # Tailwind v4 imports and theme CSS variables
│   └── api/
│       ├── seed-demo-data/route.ts # POST endpoint to seed demo data (dev or DEMO_SEED_KEY)
│       ├── test-ai/route.ts        # POST endpoint invoking pregnancyChatAgent
│       └── test-simple/route.ts    # POST endpoint invoking OpenAI gpt-4o via LangChain
├── components/
│   ├── dashboard/                  # Dashboard widgets & logging modals
│   ├── education/                  # Education tabs, media modals, AskAIButton, ChatModal
│   ├── emergency/                  # Emergency tools, contacts, checklists
│   ├── health-monitoring/          # Vitals, history, trends, log reading modals
│   ├── medications/                # Medication tabs, adherence insights, AI suggestions
│   ├── appointments/               # Calendar, list, reminders, add modal
│   ├── ai-risk-predictor/          # Risk hero, breakdown, chart, insights, disclaimers
│   ├── pregnancy-timeline/         # Progress indicator, trimester tabs, week modals
│   ├── onboarding/                 # Onboarding modal & guided tour
│   ├── settings/                   # Settings sub-panels
│   ├── layout/                     # Sidebar and top navigation
│   └── ui/                         # shadcn/ui components, error boundary, lazy loaders
├── database/
│   ├── schema.sql                  # Full schema, indexes, triggers, RLS policies, realtime pub
│   ├── migration_add_user_columns.sql
│   └── migration_add_smart_suggestions.sql
├── lib/
│   ├── supabase.ts                 # Supabase client + TypeScript Database types
│   ├── chatAgent.ts                # PregnancyChatAgent (in-memory KB + Gemini 2.5 Flash)
│   ├── aiAgent.ts                  # HealthRiskAssessmentAgent (Gemini + Zod schema)
│   ├── smartReminderAgent.ts       # Rule-based + Gemini medication suggestions
│   ├── medicationAnalytics.ts      # Adherence pattern calculations
│   ├── safetyGuardrails.ts         # Risk levels, emergency messages, response validation
│   ├── emergencyDetection.ts       # Emergency and self-harm detection (chat banner + reply)
│   ├── emergencyNumbers.ts         # Emergency and mental health helpline numbers
│   ├── feedback.ts                 # localStorage chat feedback manager
│   ├── medication-data.ts          # Static medication reference data
│   ├── pregnancy-data.ts           # Static pregnancy reference data
│   ├── utils.ts                    # Tailwind class helpers
│   └── hooks/                      # useUser, useUserProfile, useVitalSigns, useRealtimeVitalSigns,
│                                   # useMedications, useAppointments, useEmergencyContacts,
│                                   # useChat, useHealthRiskAssessment, useSmartReminders
├── scripts/
│   ├── seed-data.ts                # Prints SQL INSERT statements for manual seeding
│   └── seed-demo-data.ts           # Programmatic demo data seeder used by /api/seed-demo-data
├── public/                         # Placeholder images/logos currently served at `/`
├── HealthGuardv1-main/public/      # Nested legacy folder with 17 education images (see Troubleshooting)
├── styles/globals.css              # Secondary stylesheet
├── middleware.ts                   # Next.js middleware (see Authentication note below)
├── next.config.mjs                 # Build & image configuration
├── tsconfig.json                   # TypeScript config (`@/*` path alias)
├── components.json                 # shadcn/ui config
└── .npmrc                          # Sets `legacy-peer-deps=true`
```

### Data Flow

```text
Clerk Sign-In (/sign-in)
  -> useUser / useUserProfile looks up `users.clerk_user_id` in Supabase
     (auto-inserts a row if no matching user exists yet)
  -> Feature hooks fetch user-scoped rows from Supabase tables:
       useVitalSigns (+ postgres_changes realtime subscription)
       useMedications
       useAppointments
       useEmergencyContacts
  -> React UI components render live state and call hook mutations back to Supabase
```

Note that `useRealtimeVitalSigns` also subscribes to `vital_signs`, though it filters by `clerk` `user.id` instead of the Supabase `users.id` UUID, whereas `useVitalSigns` filters by the Supabase `user.id` and triggers a refetch on changes.

## Prerequisites

- **Node.js**: Node.js `20.19.0` or newer in the 20.x line, or `22.12.0` or newer in the 22.x line, is required by Vite (used by the Vitest test runner). Node.js 22 LTS is recommended.
- **npm**: Included with Node.js. Note that `.npmrc` sets `legacy-peer-deps=true` to handle peer dependency resolution (e.g., React 19 compatibility).
- **Accounts & API keys**:
  - [Clerk](https://clerk.com/) application for authentication
  - [Supabase](https://supabase.com/) project for PostgreSQL and Realtime
  - [Google AI Studio](https://aistudio.google.com/) API key for Gemini (`lib/chatAgent.ts`, `lib/aiAgent.ts`, `lib/smartReminderAgent.ts`)
  - [OpenAI](https://platform.openai.com/) API key (only needed if calling `POST /api/test-simple`)

## Getting Started

1. **Clone the repository**

   ```bash
   git clone https://github.com/chetanr-25/HealthGuard-main.git
   cd HealthGuard-main
   ```

2. **Install dependencies**

   `.npmrc` automatically enables `legacy-peer-deps=true`.

   ```bash
   npm install
   ```

3. **Create `.env.local`**

   Copy [`.env.example`](.env.example) to `.env.local` and fill in your own free-tier keys (see the [Environment Variables](#environment-variables) table):

   ```bash
   cp .env.example .env.local
   ```

   ```env
   # Clerk
   NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_your_clerk_publishable_key
   CLERK_SECRET_KEY=sk_test_your_clerk_secret_key

   # Supabase
   NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key

   # AI
   GEMINI_API_KEY=your_gemini_api_key
   OPENAI_API_KEY=your_openai_api_key

   # Optional: required to call POST /api/seed-demo-data outside development
   DEMO_SEED_KEY=your_demo_seed_key
   ```

4. **Set up the database**

   Follow [Database Setup](#database-setup) to run `database/schema.sql` in the Supabase SQL Editor.

5. **Run the development server**

   ```bash
   npm run dev
   ```

   Open `http://localhost:3000` (redirects to `/landing`).

## Environment Variables

| Variable | Required | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Yes | Clerk publishable key for client-side auth (`ClerkProvider`, `/sign-in`, `/sign-up`). |
| `CLERK_SECRET_KEY` | Yes | Clerk server secret key (referenced in `FIX_CONSOLE_ERRORS.md` and required by `@clerk/nextjs`). |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL, read in `lib/supabase.ts` and `scripts/seed-demo-data.ts`. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Supabase anonymous/public key, read in `lib/supabase.ts` and `scripts/seed-demo-data.ts`. |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes (for API rate limiting) | Server-only Supabase service-role key read in `lib/server/supabaseAdmin.ts` for atomic RPC rate limiting. Never expose via `NEXT_PUBLIC_*`. |
| `GEMINI_API_KEY` | Yes (for AI features) | Google Gemini API key read server-side by `app/api/chat`, `app/api/health-risk-assessment`, `app/api/smart-reminders`, `app/api/test-ai`, and `lib/` AI agents. |
| `OPENAI_API_KEY` | Optional | OpenAI API key read by `app/api/test-simple/route.ts` (`gpt-4o` via `@langchain/openai`). |
| `DEMO_SEED_KEY` | Optional | Bearer token required by `POST /api/seed-demo-data` when `NODE_ENV !== 'development'`. |

> [!WARNING]
> Do **not** store secret API keys (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `CLERK_SECRET_KEY`) in `NEXT_PUBLIC_*` variables. `POST /api/chat` and `POST /api/test-ai` use server-side `GEMINI_API_KEY`; `POST /api/test-simple` uses server-side `OPENAI_API_KEY`.

## Database Setup

1. Create a Supabase project and open the **SQL Editor**.
2. Paste and execute [`database/schema.sql`](database/schema.sql).
3. If you are upgrading an older database that already has the base tables, run these incremental migrations as needed:
   - [`database/migration_add_user_columns.sql`](database/migration_add_user_columns.sql) — adds `profile_complete`, `onboarding_completed`, and `last_assessment_date` to `users`.
   - [`database/migration_add_smart_suggestions.sql`](database/migration_add_smart_suggestions.sql) — creates `smart_suggestions`, enables RLS on it, adds policies, and creates indexes.
   - [`database/migration_add_vital_signs_diastolic.sql`](database/migration_add_vital_signs_diastolic.sql) — adds `diastolic` to `vital_signs` (`value` holds the systolic number).
   - [`database/migration_add_rate_limits.sql`](database/migration_add_rate_limits.sql) — creates `rate_limits` (with RLS enabled and no public policies) and the atomic `consume_rate_limit` RPC for API rate limiting.

### Tables Summary

| Table | Purpose |
| --- | --- |
| `users` | User profiles linked to Clerk via unique `clerk_user_id`, plus `due_date`, `blood_type`, `pregnancy_week`, `profile_complete`, `onboarding_completed`, `last_assessment_date`. |
| `vital_signs` | Recorded metrics (`blood_pressure`, `heart_rate`, `weight`, `temperature`, `blood_sugar`, `oxygen_saturation`) with `status` (`normal`, `elevated`, `high`, `low`, `critical`). |
| `medications` | Active/inactive medications with `dosage`, `frequency`, and `times[]`. |
| `medication_logs` | Dose intake logs referencing `medications(id)` with `status` (`pending`, `taken`, `missed`). |
| `appointments` | Visits (`prenatal`, `ultrasound`, `blood_test`, `consultation`, `emergency`, `follow_up`) with `status` (`scheduled`, `completed`, `cancelled`). |
| `emergency_contacts` | Contacts with `relationship`, `phone`, and `priority` (`high`, `medium`, `low`). |
| `health_records` | JSONB records (`lab_result`, `scan`, `prescription`, `note`, `image`, `document`) with `uploaded_date`. |
| `smart_suggestions` | AI/rule-based medication adherence suggestions referencing `medications(id)`. |

- **Row Level Security (RLS)**: Enabled in `database/schema.sql` for the first 7 tables, with policies matching `clerk_user_id = auth.jwt() ->> 'sub'`. `smart_suggestions` has policies defined in `schema.sql`, while `ALTER TABLE smart_suggestions ENABLE ROW LEVEL SECURITY;` is only in `migration_add_smart_suggestions.sql`. <!-- TODO: confirm Clerk JWT template configuration in Supabase -->
- **Realtime**: `schema.sql` adds `vital_signs`, `medications`, `medication_logs`, and `appointments` to the `supabase_realtime` publication.

For more context, see [`SUPABASE_SETUP.md`](SUPABASE_SETUP.md) (ignoring its hardcoded URL/key example).

## Authentication

- **Public routes**: `/` (redirects to `/landing`), `/landing`, `/sign-in` (`app/sign-in/[[...sign-in]]/page.tsx`), `/sign-up` (`app/sign-up/[[...sign-up]]/page.tsx`).
- **App routes**: `/dashboard`, `/health-monitoring`, `/medications`, `/appointments`, `/emergency`, `/education`, `/ai-risk-predictor`, `/pregnancy-timeline`, `/settings`.
- **Route protection status**:
  - `app/dashboard/layout.tsx` checks Clerk's `useAuth()` on the client and redirects unauthenticated visitors to `/sign-in`.
  - Although [`AUTHENTICATION_SETUP.md`](AUTHENTICATION_SETUP.md) describes Clerk middleware protecting all non-public routes, the current [`middleware.ts`](middleware.ts) does **not** use Clerk middleware: it checks a generic `token` cookie, redirects to `/login` (which does not exist in `app/`), and only matches `/dashboard/:path*`, `/profile/:path*`, and `/admin/:path*`. <!-- TODO: confirm intended middleware.ts auth behavior -->
- **Clerk-to-Supabase mapping**: Both `lib/hooks/useUser.ts` and `lib/hooks/useUserProfile.ts` query `users` by `clerk_user_id = clerkUser.id` and auto-insert a new row if one is not found.

## AI Chatbot

The educational chatbot is opened via the floating **Ask AI** button (`components/education/ask-ai-button.tsx`) on `/education`, which renders `components/education/chat-modal.tsx`.

### How It Works
- `lib/chatAgent.ts` defines `PREGNANCY_KNOWLEDGE_BASE` covering `nutrition` (weeks 1–12, 13–27, 28–40, general), `back_pain`, `hospital_timing`, `safe_exercises`, and `general_advice`.
- Queries are matched via keyword checks in `retrieveKnowledge()` and combined with the last 6 conversation messages and a system prompt.
- Responses are generated via Google Gemini (`gemini-2.5-flash`) using `this.model.generateContent(fullPrompt)` (non-streaming in the current code).
- `lib/hooks/useChat.ts` manages message state in React memory (cleared on reload/clear); feedback ratings (thumbs up/down) are saved to `localStorage` under `healthguard_chat_feedback` via `lib/feedback.ts`.
- Responses can be copied to the clipboard using the share action in `components/education/chat-modal.tsx`.

> [!NOTE]
> `lib/hooks/useChat.ts`, `lib/hooks/useHealthRiskAssessment.ts`, and `lib/hooks/useSmartReminders.ts` are `"use client"` hooks that import server-oriented agents reading `process.env.GEMINI_API_KEY`. Because Next.js does not expose non-`NEXT_PUBLIC_` env vars to the browser, those calls need server API routes (like `app/api/test-ai/route.ts`) to read `GEMINI_API_KEY` at runtime.

### Safety Layers (`lib/emergencyDetection.ts`, `lib/safetyGuardrails.ts` & `lib/chatAgent.ts`)
- **Emergency detection**: `detectEmergency()` matches related words in any order, ignores negated symptoms such as "no contractions", and applies pregnancy-week rules. The chat banner and the reply both use it. It is not clinically reviewed and can miss emergencies.
- **Self-harm response**: Shows the emergency number and a mental health helpline from `lib/emergencyNumbers.ts`.
- **Risk levels**: Classifies prompts as `low`, `medium`, `high`, or `critical` (`checkSafety()`), returning suggested actions and an emergency alert template for critical prompts.
- **Response validation**: `validateAIResponse()` checks for directive medical advice patterns, definitive statements, and missing disclaimers.
- **Safety enhancement**: `enhanceResponseWithSafety()` prepends emergency warnings and appends doctor-consultation prompts and medical disclaimers when needed.

### Customizing Knowledge & Safety Rules
- **Add knowledge**: Extend `PREGNANCY_KNOWLEDGE_BASE` and add a matching retrieval branch in `retrieveKnowledge()` inside [`lib/chatAgent.ts`](lib/chatAgent.ts).
- **Edit safety keywords**: Update the emergency patterns in [`lib/emergencyDetection.ts`](lib/emergencyDetection.ts) with a test and a cited medical source, `MEDICAL_KEYWORDS` or `HIGH_RISK_KEYWORDS` in [`lib/safetyGuardrails.ts`](lib/safetyGuardrails.ts), or `DOCTOR_KEYWORDS` in [`lib/chatAgent.ts`](lib/chatAgent.ts).

See [`AI_CHATBOT_SETUP.md`](AI_CHATBOT_SETUP.md) for the original design notes (note that its env var, provider, and streaming notes are outdated).

## Scripts

### `package.json` Scripts

| Command | Script | Description |
| --- | --- | --- |
| `npm run dev` | `next dev` | Start the local Next.js development server. |
| `npm run build` | `next build` | Build the production bundle (`next.config.mjs` ignores ESLint and TS errors during builds). |
| `npm test` | `vitest run` | Run the safety guardrail unit tests. |
| `npm run start` | `next start` | Serve the production build. |
| `npm run lint` | `eslint .` | Defined in `package.json`, though `eslint` and an ESLint config are not currently installed in this repo. |

Run `npm test` and `npm run build` before opening a pull request.

### Utility Scripts (`scripts/`)

| File | Description |
| --- | --- |
| `scripts/seed-data.ts` | Generates and prints SQL `INSERT` statements for sample vitals, medications, appointments, and emergency contacts (replace `USER_ID` with a UUID from `users`). |
| `scripts/seed-demo-data.ts` | Exports `seedDemoData()` to upsert a demo user (`demo_user_123`), 30 days of vitals, medications, 7 days of medication logs, appointments, emergency contacts, and health records. Triggered via `POST /api/seed-demo-data` (allowed in `development` or with `Authorization: Bearer <DEMO_SEED_KEY>`). |

## Deployment

This project is deployed on Vercel and synced with v0.app:

- **Vercel Project / Deployment**: [https://health-guard-main1.vercel.app/landing](https://health-guard-main1.vercel.app/landing)
- **Build with v0.app**: [https://v0.app/chat/projects/JWRDcENgg96](https://v0.app/chat/projects/JWRDcENgg96)

### Sync Workflow
1. Create and modify the project using [v0.app](https://v0.app) (or locally in this repository).
2. Deploy chats from the v0 interface — changes are automatically pushed to this repository.
3. Configure all required [Environment Variables](#environment-variables) in the Vercel project settings.
4. Vercel builds and deploys the latest commit from the connected branch.

Note: `next.config.mjs` sets `eslint.ignoreDuringBuilds: true`, `typescript.ignoreBuildErrors: true`, and `images.unoptimized: true`.

## Troubleshooting

- **Missing `users` columns or `smart_suggestions` errors (`Error in fetchOrCreateProfile: {}`)**: Run `database/migration_add_user_columns.sql` and `database/migration_add_smart_suggestions.sql` in Supabase SQL Editor. See [`FIX_CONSOLE_ERRORS.md`](FIX_CONSOLE_ERRORS.md).
- **Dashboard redirect loop**: Check Clerk keys and note the current `middleware.ts` cookie check (`token` -> `/login`) vs Clerk's client-side guard in `app/dashboard/layout.tsx`.
- **AI chatbot / risk assessment / smart suggestions fail in the browser**: Ensure `GEMINI_API_KEY` is configured and note that the `lib/` agents are currently imported from `"use client"` hooks rather than server API routes.
- **Broken images on the Education page**: 17 pregnancy education images currently sit inside the nested `HealthGuardv1-main/public/` directory instead of the root `public/` directory referenced by components such as `components/education/for-you-tab.tsx`.
- **Stale Next.js build cache**: Remove `.next` and restart:
  ```bash
  rm -rf .next
  npm run dev
  ```
- **Temporary fallback for medication AI insights**: Per `FIX_CONSOLE_ERRORS.md`, if smart reminders fail, you can comment out the AI Insights `TabsTrigger` in `app/medications/page.tsx`.
- **Peer dependency install errors**: Ensure `.npmrc` keeps `legacy-peer-deps=true` or run `npm install --legacy-peer-deps`.

## Medical Disclaimer

> [!CAUTION]
> **HealthGuard AI is for educational and informational purposes only.** Neither the application, its AI risk predictor, its smart medication suggestions, nor its educational chatbot provides medical diagnoses, prescriptions, or professional medical advice, and none of them replace consultation with a qualified healthcare provider.
>
> **In a medical emergency** (such as severe bleeding, severe abdominal pain, difficulty breathing, chest pain, vision changes, sudden swelling, water breaking, or decreased fetal movement), **call your local emergency services (e.g., 112) or go to the nearest emergency room immediately.**

## Roadmap

Planned features and integration opportunities listed in [`AI_CHATBOT_SETUP.md`](AI_CHATBOT_SETUP.md):

- Voice input and output (speech-to-text and text-to-speech)
- Image analysis for pregnancy-related images
- Full internationalization (multi-language support)
- Advanced RAG backed by a vector database
- Deeper personalization for user-specific recommendations
- Calendar integration for appointment reminders
- Health data sync with monitoring devices
- Direct healthcare provider messaging
- Community features for user-to-user support

## Contributing

This project participates in **[Winter of Code Social (WOCS)](https://woc.codesocial.tech)** (coding period: **Nov 1, 2026 – Jan 31, 2027**). Join the community on the [WOCS Discord](https://discord.gg/MSTNyRSPYW).

### How to Contribute

1. **Find an issue** — Browse open issues labeled `wocs`, `good first issue`, `beginner`, `intermediate`, or `advanced`.
2. **Get assigned** — Comment on the issue with a brief plan and wait for a maintainer to assign you (1–2 issues at a time; no reserving).
3. **Fork and branch** — Fork the repo, clone locally, and create a branch from `main` (e.g., `fix/123-chat-toast`). Never commit directly to `main`.
4. **Build and test** — Make focused changes, verify locally with `npm test` and `npm run build`, and take screenshots for UI updates.
5. **Open a PR** — Link the issue with `Closes #123`, complete the PR checklist, disclose any significant AI assistance, and wait for human review.

Read the full guide in [`CONTRIBUTING.md`](CONTRIBUTING.md) before starting.

### WOCS Points & Scope Examples

Only merged PRs reviewed by a human maintainer earn points. Labels must match actual scope:

| Difficulty | Points | Examples in HealthGuard AI |
| --- | --- | --- |
| **Beginner** | **2 pts** | Fixing docs/typos (e.g. `FIX_CONSOLE_ERRORS.md`, `AI_CHATBOT_SETUP.md`), adding `.env.example` notes, minor UI copy fixes, adding a verified entry to `PREGNANCY_KNOWLEDGE_BASE` in `lib/chatAgent.ts` (with source citation). |
| **Intermediate** | **5 pts** | Adding toast notifications in `components/education/chat-modal.tsx`, fixing bugs in hooks (e.g. `useChat.ts` `pregnancyWeek` mismatch, `useRealtimeVitalSigns.ts` filter), adding a new vital sign type across schema & modals, accessibility (`aria-*` / keyboard) fixes, adding unit tests for `lib/safetyGuardrails.ts` or `lib/medicationAnalytics.ts`. |
| **Advanced** | **11 pts** | Moving AI agents behind server API routes with streaming, vector-DB RAG integration, full multi-language i18n (wiring `LanguageSelector` end to end), voice input/output for the chatbot, calendar integration for appointments, fixing Clerk middleware + RLS end to end. |

Please review the [WOCS Code of Conduct](https://woc.codesocial.tech/code-of-conduct), our local [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md), [`SECURITY.md`](SECURITY.md), and the [Medical Disclaimer](#medical-disclaimer) before contributing.

## License

This project is licensed under the **MIT License** — see the [`LICENSE`](LICENSE) file for details.

## Acknowledgements

- Built with [v0.app](https://v0.app) and deployed on [Vercel](https://vercel.com/)
- UI primitives from [shadcn/ui](https://ui.shadcn.com/) and [Radix UI](https://www.radix-ui.com/)
- Authentication by [Clerk](https://clerk.com/)
- Database and realtime subscriptions by [Supabase](https://supabase.com/)
- AI capabilities powered by [Google Gemini](https://ai.google.dev/) and [LangChain](https://www.langchain.com/) / [OpenAI](https://openai.com/)
