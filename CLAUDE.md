# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**脑洞 AI (Naodong AI)** - E-commerce product image generation platform with a Node.js backend API and frontend directory (currently empty, pending development).

## Development Commands

```bash
# Backend development
cd backend
npm run dev          # Start with nodemon (auto-restart)
npm start            # Production start
npm test             # Run test suite

# Database initialization scripts
npm run init-yearly-membership
npm run init-credit-packages
npm run init-subscription-plans
npm run init-tool-sort-order
npm run add-new-tools
```

**Server**: Runs on port 10015 (configurable via `PORT` in `.env`)

## Architecture

This is a **MVC-style Express.js application** with a service layer:

```text
backend/
├── config/           # Database, JWT, Redis, platform configs
├── controllers/      # Request handlers (organized by domain)
├── middleware/       # Auth, validation, rate limiting
├── models/           # Mongoose schemas (20+ models)
├── routes/           # API endpoint definitions
├── services/         # Business logic layer
│   ├── aiGeneration/ # AI tool adapters
│   └── httpRequestBuilder/
├── utils/            # Utilities (cache, logger, image processing)
├── jobs/             # Cron jobs (credit cleanup, compensation)
├── startup/          # Initialization scripts
└── server.js         # Entry point
```

### Key Technologies

- **Runtime**: Node.js v18+
- **Framework**: Express.js 4.x
- **Database**: MongoDB + Mongoose
- **Cache**: Redis (ioredis)
- **Auth**: JWT (3h access, 7d refresh) + SMS (Alibaba Cloud)
- **Payments**: Alipay SDK
- **Storage**: AWS S3 for generated images

## API Structure

| Module        | Base Path              | Purpose                     |
|---------------|------------------------|-----------------------------|
| Auth          | `/api/auth/`           | Phone/WeChat login, SMS     |
| Users         | `/api/users/`          | Profile management          |
| AI Tools      | `/api/ai-tools/`       | Image generation tools      |
| Credits       | `/api/credits/`        | Credit balance and usage    |
| Payments      | `/api/payments/`       | Alipay orders               |
| Subscriptions | `/api/subscriptions/`  | Monthly/yearly plans        |
| Referrals     | `/api/referral/`       | Invite codes                |

### Response Format

All endpoints return: `{ success: boolean, data: any, message: string }`

## OpenSpec Change Management

When working with features, architecture changes, or ambiguous requirements, use the OpenSpec system:

1. **Create proposal**: Use `/openspec-proposal` command
2. **Implement**: After approval, use `/openspec-apply`
3. **Archive**: Use `/openspec-apply` when deployed

Open specs are stored in `backend/openspec/changes/` with detailed task lists.

## Key Patterns

- **Controllers**: Handle HTTP requests, call services, return responses
- **Services**: Business logic, external API calls, database operations
- **Middleware Chain**: Auth → Validation → Rate Limiting → Controller
- **Token Blacklist**: Supports logout/invalidation via Redis
