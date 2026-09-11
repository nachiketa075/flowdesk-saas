# FlowDesk SaaS

FlowDesk is a full-stack multi-tenant business management SaaS for small and medium-sized businesses.

It brings customers, products, inventory, orders, invoices, payments, reports, notifications, audit logs, and product imports into one centralized system.

## Features

- Authentication with JWT
- Role-Based Access Control (RBAC)
- Multi-tenant business isolation
- Customer management
- Product and category management
- Inventory tracking
- Supplier management
- Order lifecycle management
- Invoice generation and PDF download
- Payment tracking
- Business reports and analytics
- Notifications
- Audit logs
- Excel/CSV product import
- Receipt OCR product import
- Responsive UI
- Framer Motion animations
- Docker-based local development

## Tech Stack

### Frontend
- React
- TypeScript
- Vite
- Tailwind CSS
- React Router
- TanStack Query
- Axios
- React Hook Form
- Zod
- Framer Motion
- Lucide React

### Backend
- Python
- FastAPI
- Pydantic
- SQLAlchemy 2.0
- Alembic
- JWT Authentication

### Database & Infrastructure
- PostgreSQL
- Redis
- Docker
- Docker Compose
- GitHub Actions

### Import / OCR
- OpenCV
- Tesseract OCR
- CSV / XLSX parsing

## Architecture

```text
User
  ↓
React Frontend
  ↓
REST API
  ↓
FastAPI Backend
  ↓
Authentication
  ↓
RBAC + Tenant Validation
  ↓
Business Logic
  ↓
SQLAlchemy
  ↓
PostgreSQL
