# Green Habit – National Sustainability Ecosystem (v2.0 Complete Edition)

> **One Nation. One Green Ecosystem. Measurable Environmental Impact.**
> Rollout: **Kanpur Pilot → Uttar Pradesh → India**

## Complete End-to-End Architecture Included
- **`apps/api`**: Modular monolith (Node.js 20, Express, strict TypeScript, Zod, Pino, Swagger `/api/docs`, Prometheus `/api/v1/health/metrics`, authenticated Socket.IO, Redis cache, BullMQ background workers, S3/MinIO presigned uploads, SMTP email service, DPDP Act export/delete, Human Review Queue, AI Vision/Waste/Plant/Eco-Plan, Organizations/Campaigns/Events/QR, IoT Registry + Signed Ingestion + Tree Survival, Partner API Keys & Webhooks, Tenant-Scoped ESG CSV & Verifiable Certificates).
- **`apps/web`**: Citizen Portal (React 18, TypeScript, Vite, Tailwind dark glassmorphism, Interactive **Leaflet GIS Map** for Kanpur, **English & Hindi i18n**, Habit Verification, EcoCoins Store, Dharti Mitra AI, Impact Certificates).
- **`apps/admin`**: Government / Municipal Command Center & Organization ESG Portal (Kanpur Pilot KPIs, Human Review Queue, IoT Fleet Monitor, ESG CSV Export).
- **`apps/mobile`**: React Native (Expo) Mobile App with offline-first habit draft queue & QR Event Check-in.
- **`database/`**: PostgreSQL 16 + PostGIS 3.4 migrations (`001` & `002`), Row Level Security, GIST spatial indexes, partitioned `sensor_readings`, and Kanpur Pilot master seed with ward polygons.
- **`infrastructure/` & `tests/`**: Production `docker-compose.yml` (PostGIS, Redis, MinIO S3, API, Worker, Web, Admin, Nginx, Prometheus), Kubernetes HPA manifests, Grafana dashboard JSON, MongoDB→PostgreSQL migration script, DB backup/restore scripts, GitHub Actions CI, Vitest security/RBAC suites, and k6 SLO load tests.

## Quick Start
```bash
cp .env.example .env
docker compose up --build
```
- **Citizen Web Portal:** http://localhost (or http://localhost:5173)
- **Government & Org Command Center:** http://localhost/admin (or http://localhost:5174)
- **API & Swagger Docs:** http://localhost:5000/api/v1 & http://localhost:5000/api/docs
- **MinIO S3 Console:** http://localhost:9001
- **Prometheus Metrics:** http://localhost:9090
