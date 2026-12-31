# Server setup

The site uses Firebase Authentication for email/password and Google sign-in, Neon for user records, Firebase ID-token verification, and secure HTTP-only session cookies.

## Required Vercel environment variables

- `DATABASE_URL`: Neon pooled connection string.
- `FIREBASE_SERVICE_ACCOUNT_JSON`: complete Firebase service-account JSON, stored only in Vercel.

Keep the Firebase service-account private key secret. If it was ever exposed, revoke it in Google Cloud and create a replacement.

- `PAYSTACK_SECRET_KEY`: from Paystack → Settings → API Keys & Webhooks. Start with the test key.

In Paystack, set the webhook URL to `https://YOUR-SITE/api/wallet/webhook`.

- `FIVESIM_API_KEY`: the 5sim protocol API key.
- `FIVESIM_TO_NAIRA`: naira you pay for 1 unit of 5sim price.
- `PRICE_MARKUP`: optional, default 2.

## Neon setup

1. Open the Neon SQL Editor.
2. Run the contents of `database/schema.sql` if the application tables have not already been created.
3. Add the pooled connection string to Vercel as `DATABASE_URL`.

## Firebase setup

1. Enable Email/Password and Google providers in Firebase Authentication.
2. Add the production and preview hostnames to Firebase Authentication → Settings → Authorized domains.
3. Create a service account key and store its complete JSON only in Vercel as `FIREBASE_SERVICE_ACCOUNT_JSON`.
4. Keep the browser Firebase configuration public; never put the service-account JSON in frontend files.

## Authentication flow

- Email/password sign-up creates the Firebase account and then establishes a server session.
- Email/password login establishes a server session directly.
- Google sign-in establishes a server session directly.
- Password reset uses Firebase's password-reset email.
- The application does not use a custom OTP email flow or Brevo for sign-in.

The server session is stored in an HTTP-only, Secure (production), SameSite=Lax cookie.
