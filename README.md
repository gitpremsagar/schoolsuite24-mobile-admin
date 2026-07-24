# SchoolSuite Admin (mobile)

Expo app for **school admins** (`ADMIN` role). Talks to the **hosted** SchoolSuite API — not localhost.

## Setup

1. Copy env and set your production API base URL (no trailing slash):

```bash
cp .env.example .env
```

```env
EXPO_PUBLIC_API_URL=https://your-hosted-api.example.com
```

The URL must serve Express routes directly (`/auth/login`, `/schools/dashboard`, etc.).

2. Install and start:

```bash
npm install
npx expo start
```

Then open in Expo Go or a simulator (`i` / `a`).

## Features

- Login (ADMIN only) with SecureStore access + refresh tokens
- Home dashboard metrics & subscription snapshot
- Students (list / create / detail / edit / purge)
- Attendance (students + staff, mobile day editors)
- Fees (per-student month status editor)
- More: academic years, classes, staff, billing, settings

## Auth note

The backend returns `refreshToken` in the login/refresh JSON body (in addition to the httpOnly cookie used by the web app). The mobile client stores that token in SecureStore and sends it on refresh.

After access-token expiry (~15m), the app silently calls `POST /auth/refresh` with the stored refresh token. If refresh fails or the refresh token is expired, SecureStore is cleared and the user is sent to login.

**Deploy requirement:** the hosted API must include body `refreshToken` on login/refresh. After deploying that backend change, sign out and sign in once on the device so a refresh token is stored.

## Scripts

- `npm start` — Expo dev server
- `npm run ios` / `npm run android` / `npm run web`
- `npm run lint` — ESLint
