# Server setup

The site now has server-side endpoints for Brevo email-code verification, Neon user records, Firebase ID-token verification, and HTTP-only session cookies.

## Required Vercel environment variables

Add these in Vercel → Project → Settings → Environment Variables. Do not commit real values or send them in chat.

- `DATABASE_URL`: Neon pooled connection string.
- `FIREBASE_SERVICE_ACCOUNT_JSON`: complete Firebase service-account JSON, as one environment-variable value.
- `BREVO_API_KEY`: Brevo API key.
- `BREVO_SENDER_EMAIL`: sender address verified in Brevo.
- `BREVO_SENDER_NAME`: optional sender display name (defaults to Ayodeezylogs).
- `EMAIL_CODE_SECRET`: long, random secret used to hash one-time codes.

Use separate values for Preview and Production where appropriate. Keep the Firebase service-account private key only in Vercel. If a service-account key was previously exposed, revoke it in Google Cloud and create a replacement before deployment.

## Neon setup

1. Open the Neon SQL Editor for the project.
2. Run the complete contents of `database/schema.sql`.
3. Copy the pooled connection string into Vercel as `DATABASE_URL`.

## Firebase setup

1. Enable Email/Password and Google providers in Firebase Authentication.
2. Add the Vercel preview and production hostnames to Firebase Authentication → Settings → Authorized domains.
3. Create a service account key for the Firebase Admin SDK and store its full JSON only in Vercel as `FIREBASE_SERVICE_ACCOUNT_JSON`.
4. The browser Firebase config remains public; never put the service-account JSON in `firebase-config.js`.

## Brevo setup

1. Verify the sender/domain in Brevo.
2. Create an API key and save it in Vercel as `BREVO_API_KEY`.
3. Set `BREVO_SENDER_EMAIL` to the verified sender address.

## Deployment and verification

After setting the variables, redeploy the Preview deployment for this branch. Test:
- Email/password sign-up sends a six-digit code.
- A correct code verifies the Firebase email and creates the Neon user row.
- Expired or incorrect codes are rejected; five incorrect attempts are allowed at most.
- Google sign-in skips the six-digit code when Firebase marks the email verified.
- Successful sign-in creates the `ay_session` HTTP-only cookie.
- Logout clears the cookie.

The schema and code have been added to the development branch, but the database migration, Vercel environment variables, provider configuration, and live end-to-end tests must still be completed before production use.
