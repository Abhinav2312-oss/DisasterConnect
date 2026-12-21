# DisasterConnect

DisasterConnect is a full-stack community disaster-response platform for reporting incidents, locating shelters, coordinating SOS requests, and managing response resources. It uses an Express and MongoDB API, a vanilla HTML/CSS/JavaScript frontend, and Socket.IO real-time updates.

> **Safety notice:** This project is a demonstration/coordination tool. It is not a certified emergency-alert system and should not replace official emergency services or government disaster channels.

## Features

- Citizen, volunteer, and administrator roles
- Public registration for citizens and volunteers
- Admin approval for volunteer accounts
- Disaster incident reports with geolocation and image uploads
- Optional AI-assisted disaster type and severity classification
- Incident verification and resolution by administrators
- Emergency SOS requests with volunteer acceptance and completion
- Live Leaflet map for incidents, shelters, and volunteer locations
- Shelter capacity management
- Resource inventory and disaster-specific resource recommendations
- Email alerts for newly reported disasters
- Real-time updates for incidents, SOS requests, shelters, and volunteer locations
- Optional Open-Meteo local weather lookup

## Tech stack

| Area | Technology |
| --- | --- |
| Frontend | HTML, CSS, vanilla JavaScript |
| Map | Leaflet, OpenStreetMap/MapTiler tiles |
| Backend | Node.js, Express 5 |
| Database | MongoDB, Mongoose |
| Real-time | Socket.IO |
| Authentication | JSON Web Tokens, bcrypt |
| File uploads | Multer, local disk storage |
| Optional AI | HTTP multipart integration with a `/predict` service |
| Email | Nodemailer |

## Project structure

```text
DisasterConnect/
├── backend/
│   ├── config/          # MongoDB connection
│   ├── controllers/     # Route handlers and business logic
│   ├── middleware/      # Authentication, authorization, uploads
│   ├── models/          # Mongoose schemas
│   ├── routes/          # Express API routes
│   ├── scripts/         # Administrator setup utility
│   ├── uploads/         # Uploaded report images
│   └── server.js        # Application entry point
├── frontend/
│   ├── css/             # Shared styles
│   ├── js/              # Page and API logic
│   └── *.html           # Public, citizen, volunteer, and admin pages
├── bootstrap.json
├── package.json         # Root convenience scripts
└── package-lock.json
```

## Prerequisites

- Node.js 20.19 or newer
- npm
- A MongoDB Atlas cluster or locally running MongoDB instance

## Installation

Clone the repository and install the backend dependencies:

```bash
git clone https://github.com/Abhinav2312-oss/DisasterConnect.git
cd DisasterConnect
npm install --prefix backend
```

Create the backend environment file:

```bash
cp backend/.env.example backend/.env
```

On Windows PowerShell:

```powershell
Copy-Item backend/.env.example backend/.env
```

## Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `PORT` | No | HTTP port. Defaults to `5000`. |
| `MONGO_URI` | Yes | MongoDB Atlas or local MongoDB connection string. |
| `JWT_SECRET` | Yes | Long random secret used to sign and verify login tokens. |
| `AI_SERVICE_URL` | No | Base URL of an AI service exposing `POST /predict`. |
| `EMAIL_SERVICE` | No | Nodemailer service name; defaults to `gmail`. |
| `EMAIL_USER` | No | Sender email account. |
| `EMAIL_PASS` | No | Email account password or app password. |
| `ALERT_EMAIL` | No | Recipient for incident alert emails. |
| `APP_URL` | No | Public application URL used in alert emails. |
| `ADMIN_NAME` | No | Name assigned to the initial administrator. |
| `ADMIN_EMAIL` | For setup | Email for the initial administrator. |
| `ADMIN_PASSWORD` | For setup | Administrator password; minimum 12 characters. |

Generate a secure JWT secret:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Example:

```dotenv
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/disasterconnect
JWT_SECRET=replace-with-the-generated-secret

AI_SERVICE_URL=
EMAIL_SERVICE=gmail
EMAIL_USER=
EMAIL_PASS=
ALERT_EMAIL=
APP_URL=http://localhost:5000
```

## Create the administrator account

Set `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and optionally `ADMIN_NAME` in `backend/.env`, then run:

```bash
npm run create-admin
```

Public registration permits only `citizen` and `volunteer` roles. Use this command for administrator access. After setup, remove `ADMIN_PASSWORD` unless it is needed for a future password reset.

## Run the application

Start normally:

```bash
npm start
```

Start with automatic backend restarts during development:

```bash
npm run dev
```

Open:

- Application: <http://localhost:5000>
- Health endpoint: <http://localhost:5000/api/health>

The health endpoint reports both server and MongoDB status.

## Main pages

| Page | Purpose |
| --- | --- |
| `/` | Landing page |
| `/login.html` | Sign in |
| `/register.html` | Citizen or volunteer registration |
| `/dashboard.html` | Citizen dashboard and weather view |
| `/report.html` | Submit a disaster report |
| `/disasters.html` | Browse reported incidents |
| `/map.html` | Live incident, shelter, and volunteer map |
| `/sos.html` | Citizen SOS request view |
| `/volunteer.html` | Approved volunteer response view |
| `/admin.html` | Administration dashboard |

## API overview

Protected endpoints require:

```text
Authorization: Bearer <JWT_TOKEN>
```

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public | Register a citizen or volunteer |
| `POST` | `/api/auth/login` | Public | Sign in and receive a JWT |
| `GET` | `/api/users/profile` | Authenticated | Get the current user profile |
| `POST` | `/api/disasters` | Authenticated | Submit a disaster report with optional image |
| `GET` | `/api/disasters` | Public | List disaster reports and recommendations |
| `PUT` | `/api/disasters/verify/:id` | Admin | Mark an incident as verified |
| `PUT` | `/api/disasters/resolve/:id` | Admin | Mark an incident as resolved |
| `POST` | `/api/sos` | Citizen | Create an SOS request |
| `GET` | `/api/sos` | Authenticated | List SOS requests |
| `PUT` | `/api/sos/accept/:id` | Volunteer | Accept a pending SOS request |
| `PUT` | `/api/sos/complete/:id` | Assigned volunteer | Complete an accepted SOS request |
| `GET` | `/api/shelters` | Public | List shelters |
| `POST/PUT/DELETE` | `/api/shelters` | Admin | Create, update, or delete shelters |
| `GET` | `/api/resources` | Public | List resources |
| `POST/PUT/DELETE` | `/api/resources` | Admin | Manage resources |
| `GET` | `/api/admin/stats` | Admin | Get dashboard statistics |
| `GET` | `/api/admin/volunteers` | Admin | List volunteer accounts |
| `PUT` | `/api/admin/approve-volunteer/:id` | Admin | Approve a volunteer |
| `GET` | `/api/health` | Public | Check server and database status |

## Optional integrations

### AI image classification

Set `AI_SERVICE_URL` to a trusted service that accepts `POST /predict` with a multipart `image` field and returns:

```json
{
  "prediction": "Flood",
  "confidence": 0.95,
  "severity": "High"
}
```

If the service is unavailable or returns no prediction, incident submission falls back to manually entered values.

### Email alerts

Configure `EMAIL_USER`, `EMAIL_PASS`, `ALERT_EMAIL`, and optionally `EMAIL_SERVICE`. The platform sends a best-effort alert when a new disaster report is created.

### Weather

The dashboard and map request current weather from Open-Meteo only after the user selects the weather action. Browser location access generally requires `localhost` or HTTPS.

## Security and operational notes

- Use a unique, high-entropy `JWT_SECRET`.
- Store secrets in `backend/.env`; never commit real credentials.
- Volunteer registrations require administrator approval.
- Administrator-only routes verify both authentication and the admin role.
- API requests are rate-limited to 100 requests per 15-minute window per IP.
- Report image uploads are limited to 5 MB and must be JPEG, PNG, WebP, or GIF.
- Uploaded files are stored in `backend/uploads` and served by the Express server.
- Local disk storage is suitable for development but is not durable across ephemeral hosting instances. Use persistent storage or an object-storage integration for production.
- The map and weather features depend on external map/weather providers.

## Troubleshooting

### Server starts but MongoDB is unavailable

- Verify `MONGO_URI` in `backend/.env`.
- Confirm MongoDB Atlas network access allows the server IP.
- Confirm a local MongoDB instance is running.
- Check `/api/health` for database state.

### Cannot create or log in to an administrator account

- Ensure `ADMIN_EMAIL` and `ADMIN_PASSWORD` are set before running `npm run create-admin`.
- Make sure `ADMIN_PASSWORD` is at least 12 characters.
- If the email belongs to an existing citizen or volunteer account, setup refuses to change its role.

### Volunteer cannot sign in

The volunteer account must be approved by an administrator through `/admin.html`.

### Geolocation or weather does not work

- Allow location access in the browser.
- Use `localhost` or HTTPS.
- Check the browser console and network requests.

### Image upload is rejected

Use an allowed image format and keep the file at or below 5 MB.
