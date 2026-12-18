# Firebase setup

Do these steps once in the [Firebase console](https://console.firebase.google.com).

## 1. Add a web app
Project settings → General → **Your apps** → **Add app** → Web (`</>`).
Copy the config values into a new file named `.env` in this folder (use `.env.example` as the template):

```
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
```

## 2. Turn on sign-in methods
Build → **Authentication** → Get started → Sign-in method:
- **Anonymous**: enable. Every visitor gets a silent guest account; the security rules need it.
- **Email/Password**: enable. Used only by the site admin.

## 3. Create the admin user
Authentication → **Users** → Add user → enter your admin email and password.
Copy the new user's **User UID**.

## 4. Create the database and paste the rules
Build → **Firestore Database** → Create database (production mode, any region).
Open the **Rules** tab, paste the whole content of `firestore.rules`,
replace `ADMIN_UID_HERE` with the UID from step 3, and click **Publish**.

## 5. Run it
```
npm install
npm run dev
```

## 6. Host it
```
npm run build
```
Upload the `dist` folder to any static host (Firebase Hosting, Netlify, Vercel…).
With Firebase Hosting: `npm i -g firebase-tools`, `firebase login`, `firebase use <project-id>`, `firebase deploy`.
After hosting, add your website's domain under Authentication → Settings → **Authorized domains**.
