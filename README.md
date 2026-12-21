# DisasterConnect

DisasterConnect is a Node.js/Express and MongoDB community disaster-response app. It includes citizen registration and incident reporting, volunteer SOS coordination, a live map, shelter and resource inventory, and an administrator dashboard.

## Requirements

- Node.js 20.19 or later
- MongoDB connection string (MongoDB Atlas or a reachable MongoDB instance)

## Setup

1. Install backend dependencies from the repository root:

   ```powershell
   npm install --prefix backend
   ```

2. Copy `backend/.env.example` to `backend/.env`.
3. Set `MONGO_URI` and `JWT_SECRET` in `backend/.env`. Generate a secret with:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```

4. Create an administrator account. Set `ADMIN_EMAIL` and a unique `ADMIN_PASSWORD` (at least 12 characters) in `backend/.env`, then run:

   ```powershell
   npm run create-admin
   ```

   This command is the only supported way to create an administrator; public registration only allows citizen and volunteer accounts. Remove `ADMIN_PASSWORD` from the environment file after setup if you do not need to rotate the admin password.

## Run

From the repository root:

```powershell
npm start
```

For development with automatic restarts:

```powershell
npm run dev
```

Open `http://localhost:5000`. Check database connectivity at `http://localhost:5000/api/health`.

## Optional integrations

- **AI image classification:** set `AI_SERVICE_URL` to a trusted service implementing `POST /predict` with a multipart `image` field. Images are sent only when AI classification is enabled and this setting exists. Reports still work without the service.
- **Email notifications:** set `EMAIL_SERVICE`, `EMAIL_USER`, `EMAIL_PASS`, and `ALERT_EMAIL`. Without all required values, alert email is skipped.
- **Weather:** the citizen dashboard and live map can request current forecast conditions from Open-Meteo after the user selects **Load local weather**. The app rounds coordinates to about 1 km before sharing them with the provider. Browser location access requires localhost or HTTPS. Weather data is informational; use official local alerts for emergency guidance.
