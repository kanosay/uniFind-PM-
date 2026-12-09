# UniFind - Complete Setup & Run Guide

## Prerequisites

- **Node.js 20+** (recommended: latest LTS)
- **PostgreSQL 16** running locally (or Docker)
- **Git** (for cloning)

---

## 1. Database Setup (PostgreSQL)

### Option A: Local PostgreSQL
```bash
# Create database and user
psql -U postgres -c "CREATE DATABASE unifind;"
psql -U postgres -c "CREATE USER unifind WITH PASSWORD 'unifind';"
psql -U postgres -c "GRANT ALL PRIVILEGES ON DATABASE unifind TO unifind;"
```

### Option B: Docker (Recommended)
```bash
docker run --name unifind-db \
  -e POSTGRES_DB=unifind \
  -e POSTGRES_USER=unifind \
  -e POSTGRES_PASSWORD=unifind \
  -p 5432:5432 \
  -d postgres:16
```

**Verify connection:**
```bash
psql -h localhost -U unifind -d unifind -c "SELECT 1;"
```

---

## 2. Backend Setup

```bash
cd Ufind/unifind-backend

# Install all dependencies (uses npm workspaces)
npm install

# Run migrations (creates all tables)
npm run db:migrate

# Seed data (26 universities, 141 faculties, 104 majors, 15 test questions, admin user)
npm run db:seed

# Start all 7 microservices + gateway (development mode with file watching)
npm run dev
```

**Services will be available at:**
| Service | Port | Health Check |
|---------|------|--------------|
| Gateway (API entry) | 3000 | http://localhost:3000/api/health |
| Auth | 3001 | http://localhost:3001/health |
| University | 3002 | http://localhost:3002/health |
| Rating | 3003 | http://localhost:3003/health |
| Test | 3004 | http://localhost:3004/health |
| Blog | 3005 | http://localhost:3005/health |
| Audit | 3006 | http://localhost:3006/health |

**Test backend API:**
```bash
# Gateway health
curl http://localhost:3000/api/health

# University list
curl http://localhost:3000/api/university/list

# Test questions
curl http://localhost:3000/api/test/questions
```

---

## 3. Frontend Setup

```bash
cd "Ufind/uni/unifind-frontend 3"

# Install dependencies
npm install

# Start Vite dev server
npm run dev
```

**Frontend runs at:** http://localhost:5173

**Build for production:**
```bash
npm run build
# Output in dist/
```

---

## 4. Environment Configuration

### Backend (`Ufind/unifind-backend/.env`)
```env
NODE_ENV=development
DATABASE_URL=postgres://unifind:unifind@localhost:5432/unifind
DATABASE_SSL=false
JWT_SECRET=your-super-secret-jwt-key-change-in-production
JWT_EXPIRES_IN=12h
CORS_ORIGIN=http://localhost:5173

# Google OAuth (optional - for production)
# GOOGLE_CLIENT_ID=your-google-client-id
# GOOGLE_CLIENT_SECRET=your-google-client-secret

# Admin (auto-created on seed)
ADMIN_EMAIL=admin@unifind.local
ADMIN_PASSWORD=admin12345
```

### Frontend (`Ufind/uni/unifind-frontend 3/.env`)
```env
VITE_API_BASE_URL=http://localhost:3000/api
```

---

## 5. Key Features to Test

### Authentication
- **Register**: Click "Sign Up" in header → fill form → creates student account
- **Login**: Click "Log In" → email/password → JWT stored in localStorage
- **Google Login (Dev)**: Click "Continue with Google" → uses mock token in dev mode
- **Logout**: Click "Logout" in header → clears token, redirects home
- **Role display**: Header shows "Admin" badge for admin users

### University Features
- **List**: Home page shows all 26 universities with search/filter/sort
- **Detail**: Click university → see faculties, reviews, rating
- **Favorites**: Click "☆ Save" (requires login) → "★ Saved" when favorited
- **Reviews**: Write review (requires login) → persists in PostgreSQL
- **Compare**: "Add to compare" → `/compare` page → select up to 3 universities

### Career Test
- `/test` → 15 questions → submit → `/test/results` shows top 3 majors
- Match percentage based on tag weights (analytical, creative, medical, etc.)

### Admin
- Login as `admin@unifind.local` / `admin12345`
- Access audit log: `GET /api/audit/list` (requires admin role)

---

## 6. API Endpoints Reference

### Auth (`/api/auth/`)
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/register` | No | Register new student |
| POST | `/login` | No | Email/password login |
| POST | `/google` | No | Google OAuth (dev fallback) |
| GET | `/me` | Yes | Current user profile |

### University (`/api/university/`)
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/list` | No | Filtered university list |
| GET | `/search` | No | Search by name/faculty/major |
| GET | `/compare` | No | Compare 2-4 universities |
| GET | `/:id` | No | University detail + faculties |
| GET | `/favorites` | Yes | User's saved universities |
| POST | `/favorites` | Yes | Add to favorites |
| DELETE | `/favorites/:id` | Yes | Remove from favorites |
| GET | `/favorites/:id/check` | Yes | Check if favorited |

### Reviews (`/api/review/`)
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/list` | No | Get reviews for university |
| POST | `/create` | Yes | Post review (1 per user/university) |

### Test (`/api/test/`)
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/questions` | No | All 15 test questions |
| POST | `/submit` | No | Submit answers, get top 3 majors |

---

## 7. Troubleshooting

### Database Connection Failed
```bash
# Check PostgreSQL is running
docker ps | grep postgres
# or
systemctl status postgresql

# Check connection
psql -h localhost -U unifind -d unifind -c "SELECT version();"
```

### Port Already in Use
```bash
# Find process on port
lsof -i :3000  # or netstat -ano | findstr :3000 on Windows

# Kill process
kill -9 <PID>
```

### Frontend Can't Connect to Backend
1. Check `VITE_API_BASE_URL` in frontend `.env`
2. Check CORS_ORIGIN in backend `.env` matches frontend URL
3. Verify gateway is running: `curl http://localhost:3000/api/health`

### Google Login Not Working
- **Dev mode**: Works automatically with mock token (no credentials needed)
- **Production**: Add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` to backend `.env`
- Frontend needs Google Identity Services integration for real tokens

### Migrations/Seed Errors
```bash
# Reset database completely
cd Ufind/unifind-backend
npm run db:reset  # Drops all tables, re-runs migrations, re-seeds
```

### Module Not Found Errors
```bash
# Reinstall all dependencies
cd Ufind/unifind-backend
rm -rf node_modules package-lock.json
npm install

cd "Ufind/uni/unifind-frontend 3"
rm -rf node_modules package-lock.json
npm install
```

---

## 8. Project Structure Overview

```
Ufind/
├── unifind-backend/                    # Node.js microservices
│   ├── db/
│   │   ├── migrations/                 # 001_init.sql, 002_favorites.sql
│   │   ├── migrate.js                  # Migration runner
│   │   ├── seed.js                     # Idempotent data seeding
│   │   └── data/                       # SQL seed files + JSON
│   ├── shared/                         # @unifind/shared library
│   │   └── src/ (config, db, auth, audit, errors, validate, service)
│   ├── gateway/                        # API Gateway (port 3000)
│   └── services/
│       ├── auth-service/               # JWT auth + Google OAuth (3001)
│       ├── university-service/         # Universities, faculties, favorites (3002)
│       ├── rating-service/             # Reviews & ratings (3003)
│       ├── test-service/               # Career test algorithm (3004)
│       ├── blog-service/               # Blog posts (3005)
│       └── audit-service/              # Audit logging (3006)
│
└── uni/unifind-frontend 3/             # React + Vite
    ├── src/
    │   ├── api.js                      # Backend API client (with mock fallback)
    │   ├── AuthContext.jsx             # Auth state + login/register/Google
    │   ├── CompareContext.jsx          # Comparison slots state
    │   ├── components/
    │   │   ├── AuthModal.jsx           # Login/Register/Google modal
    │   │   ├── Header.jsx              # Navigation + user menu
    │   │   └── UniversityCard.jsx
    │   ├── pages/
    │   │   ├── UniversityList.jsx
    │   │   ├── UniversityDetail.jsx
    │   │   ├── Compare.jsx
    │   │   ├── CareerTest.jsx
    │   │   └── TestResults.jsx
    │   ├── App.jsx
    │   ├── main.jsx
    │   └── styles.css
    └── .env                            # VITE_API_BASE_URL
```

---

## 9. Development Workflow

### Adding a New Feature
1. **Backend**: Add route in appropriate service, update shared types if needed
2. **Database**: Create migration in `db/migrations/` (run `npm run db:migrate`)
3. **Frontend**: Add API function in `api.js`, create/update components/pages
4. **Test**: Run both frontend and backend, verify end-to-end

### Running Tests
```bash
# Backend tests
cd Ufind/unifind-backend
npm test

# Frontend - no tests configured yet (add Playwright/Vitest)
```

### Code Style
- ESLint/Prettier not configured yet (add if needed)
- Follow existing patterns in codebase

---

## 10. Production Deployment Notes

### Backend
- Set `NODE_ENV=production`
- Use strong `JWT_SECRET`
- Set real `GOOGLE_CLIENT_ID/SECRET`
- Use managed PostgreSQL (Cloud SQL, RDS, etc.)
- Set `DATABASE_SSL=true` for cloud databases
- Run behind reverse proxy (nginx) with TLS

### Frontend
- Build: `npm run build`
- Serve `dist/` via nginx/CDN
- Set `VITE_API_BASE_URL` to production API URL
- Enable gzip/brotli compression

### Docker (Example)
```dockerfile
# Backend
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --production
COPY . .
EXPOSE 3000
CMD ["npm", "start"]

# Frontend
FROM nginx:alpine
COPY dist/ /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
```

---

## 11. Quick Start Commands Summary

```bash
# 1. Start PostgreSQL (Docker)
docker run --name unifind-db -e POSTGRES_DB=unifind -e POSTGRES_USER=unifind -e POSTGRES_PASSWORD=unifind -p 5432:5432 -d postgres:16

# 2. Backend
cd Ufind/unifind-backend
npm install
npm run db:migrate
npm run db:seed
npm run dev

# 3. Frontend (new terminal)
cd "Ufind/uni/unifind-frontend 3"
npm install
npm run dev

# 4. Open http://localhost:5173
```

---

## 12. Common Issues & Fixes

| Issue | Solution |
|-------|----------|
| `google-auth-library` not found | `cd services/auth-service && npm install` |
| `ECONNREFUSED` on API calls | Check backend is running on port 3000 |
| CORS errors | Verify `CORS_ORIGIN` in backend `.env` matches frontend URL |
| JWT expired | Clear localStorage, log in again |
| "University not found" | Re-run `npm run db:seed` |
| Favorites not working | Ensure user is logged in (student/admin role) |
| Reviews not persisting | Check rating-service is running, user authenticated |

---

*Generated for UniFind project - Last updated: 2026-12-03*