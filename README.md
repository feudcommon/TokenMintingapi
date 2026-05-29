# Token Minting REST API

A production-ready REST API for minting, transferring, and managing custom tokens — built with Node.js & Express.

---

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env
# Edit JWT_SECRET in .env

# 3. Start the server
node index.js

# Server runs at http://localhost:3000
```

---

## Project Structure

```
token-minting-api/
├── index.js                  # Entry point, Express app
├── .env.example              # Environment template
└── src/
    ├── routes/
    │   ├── auth.js           # /auth  — register, login, profile
    │   └── tokens.js         # /tokens — all token operations
    ├── middleware/
    │   └── auth.js           # JWT authentication middleware
    ├── models/
    │   └── store.js          # In-memory data store
    └── utils/
        └── validate.js       # Request body validation helper
```

---

## API Reference

All protected routes require: `Authorization: Bearer <token>`

### Auth

| Method | Path              | Auth | Description             |
|--------|-------------------|------|-------------------------|
| POST   | /auth/register    | ❌   | Create a new account    |
| POST   | /auth/login       | ❌   | Login, receive JWT      |
| GET    | /auth/me          | ✅   | Get current user profile|

### Tokens

| Method | Path                      | Auth | Description                     |
|--------|---------------------------|------|---------------------------------|
| POST   | /tokens                   | ✅   | Mint a new token                |
| GET    | /tokens                   | ✅   | List all tokens                 |
| GET    | /tokens?owner=me          | ✅   | List your tokens                |
| GET    | /tokens/:id               | ✅   | Get token by ID                 |
| POST   | /tokens/:id/mint          | ✅   | Mint additional supply (owner)  |
| POST   | /tokens/:id/burn          | ✅   | Burn tokens from your balance   |
| POST   | /tokens/:id/transfer      | ✅   | Transfer tokens to another user |
| GET    | /tokens/:id/balance       | ✅   | Get your balance of a token     |
| GET    | /tokens/:id/transfers     | ✅   | Get your transfer history       |
| DELETE | /tokens/:id               | ✅   | Delete token (owner, supply=0)  |

---

## Example Workflow

### 1. Register

```bash
curl -X POST http://localhost:3000/auth/register \
  -H "Content-Type: application/json" \
  -d '{"username":"alice","email":"alice@example.com","password":"password123"}'
```

### 2. Login

```bash
curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"alice@example.com","password":"password123"}'
# Returns: { "token": "eyJ..." }
```

### 3. Mint a Token

```bash
curl -X POST http://localhost:3000/tokens \
  -H "Authorization: Bearer eyJ..." \
  -H "Content-Type: application/json" \
  -d '{
    "name": "AliceCoin",
    "symbol": "ALC",
    "initialSupply": 1000000,
    "decimals": 18,
    "metadata": { "description": "My first token", "website": "https://alice.io" }
  }'
```

### 4. Transfer Tokens

```bash
curl -X POST http://localhost:3000/tokens/<tokenId>/transfer \
  -H "Authorization: Bearer eyJ..." \
  -H "Content-Type: application/json" \
  -d '{"toUserId":"<bobUserId>","amount":500}'
```

### 5. Burn Tokens

```bash
curl -X POST http://localhost:3000/tokens/<tokenId>/burn \
  -H "Authorization: Bearer eyJ..." \
  -H "Content-Type: application/json" \
  -d '{"amount":100}'
```

---

## Environment Variables

| Variable                | Default       | Description                  |
|-------------------------|---------------|------------------------------|
| PORT                    | 3000          | Server port                  |
| JWT_SECRET              | dev-secret    | Secret key for JWT signing   |
| JWT_EXPIRES_IN          | 7d            | Token expiry duration        |
| RATE_LIMIT_WINDOW_MS    | 900000 (15m)  | Rate limit window in ms      |
| RATE_LIMIT_MAX          | 100           | Max requests per window      |

---

## Production Considerations

- **Database**: Replace the in-memory `store.js` with PostgreSQL / MongoDB
- **BigInt**: Supplies use native `BigInt` for precision — serialized as strings in JSON
- **Auth**: Auth routes have a separate tighter rate limit (20 req / 15 min)
- **Security**: `helmet` and `cors` are pre-configured; tune CORS origins for your domain
- **Validation**: All inputs are validated before processing