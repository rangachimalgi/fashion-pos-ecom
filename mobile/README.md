# Eshwari Vastra mobile

Customer shopping app for iOS and Android. It lives in this folder so the Next.js website in the repo root stays separate.

## Run

From the repo root:

```bash
npm run mobile
```

Or from this folder:

```bash
npm start
```

Then open iOS Simulator, Android emulator, or Expo Go.

Copy `.env.example` to `.env` and use the same public Supabase keys as the website. Checkout talks to the Next.js `/api/checkout` route, so keep `npm run dev` running and set `EXPO_PUBLIC_API_URL` to that server. On a physical phone, use your computer's LAN IP instead of `localhost`.
