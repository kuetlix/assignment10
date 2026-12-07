# Assignment 11 - Reading List with Users and Tokens

**Name:** Kübra Etli
**Student No:** 230408003

The Reading List from Assignment 10, now for many users. People register and log in; the API recognises them through **JSON Web Tokens** (sent as `Authorization: Bearer <token>`), passwords are stored only as **bcrypt** hashes, every user sees and changes only their own books, and editing or deleting authors is reserved for **administrators**. The React client has a login and registration page, keeps the session across page reloads and sends the token with every request.

The code of Assignment 10 is kept under the git tag `assignment10-final`.

## How to Run

You need **Node.js** (current LTS) and **Docker Desktop**. Three things run at the same time: the database, the server and the client.

**1. Database** (MongoDB 8, port `27017`, only reachable from this computer):

```bash
docker compose up -d
```

Run it in the repository root. The data is kept in the named volume `mongo-data`.

**2. Server** (port `3000`):

```bash
cd server
cp .env.example .env
```

Open `server/.env` and set at least `JWT_SECRET` (the server refuses to start without one of 32+ characters), `SEED_PASSWORD` and `ADMIN_PASSWORD`. A strong secret can be generated with Node's `crypto` module:

```bash
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

Then:

```bash
npm install
npm run seed
npm run seed-admin
npm run dev
```

- `npm run seed` empties the `books`, `authors` and `users` collections and creates 3 accounts, 5 authors and 9 books. All three accounts get the password from `SEED_PASSWORD`:
  - `alice@example.com` (user, 5 books), `bob@example.com` (user, 4 books), `admin@example.com` (admin).
- `npm run seed-admin` creates (or replaces) one administrator from `ADMIN_EMAIL` and `ADMIN_PASSWORD`. It is the only way to get an admin: the API never creates one.
- Both scripts load `.env` with `node --env-file=.env`, hash the passwords with bcrypt, can be run again at any time and disconnect at the end.
- `npm run dev` restarts on file changes (`node --watch`); `npm start` runs it once.

**3. Client** (port `5173`):

```bash
cd client
cp .env.example .env
npm install
npm run dev
```

Then open http://localhost:5173 and log in with one of the seeded accounts, or create a new one.

### Environment variables

| File | Variable | Default | Meaning |
| --- | --- | --- | --- |
| `server/.env` | `PORT` | `3000` | Port of the API |
| `server/.env` | `CLIENT_ORIGIN` | `http://localhost:5173` | The single origin allowed by CORS |
| `server/.env` | `MONGODB_URI` | `mongodb://127.0.0.1:27017/readinglist` | MongoDB connection string |
| `server/.env` | `JWT_SECRET` | none (required) | Secret that signs the tokens, at least 32 characters |
| `server/.env` | `JWT_EXPIRES_IN` | `1h` | Lifetime of a token (`15m`, `30s`, ...) |
| `server/.env` | `SEED_PASSWORD` | none | Password of every account created by `npm run seed` |
| `server/.env` | `ADMIN_EMAIL`, `ADMIN_PASSWORD` | none | The administrator created by `npm run seed-admin` |
| `client/.env` | `VITE_API_URL` | `http://localhost:3000` | Base URL of the API |

`.env` files are listed in `.gitignore` and are never committed; only the `.env.example` files are, with placeholders. The placeholder `JWT_SECRET=change-me` is deliberately too short, so a copied example can never run with a known secret.

## API

| Method and path | Who | Success | Errors |
| --- | --- | --- | --- |
| `POST /api/auth/register` | public | 201 user (no hash) | 400, 409 |
| `POST /api/auth/login` | public | 200 `{ token, user }` | 400, 401 |
| `GET /api/me` | logged in | 200 user | 401 |
| `GET/POST /api/books`, `GET/PUT/PATCH/DELETE /api/books/:id` | logged in, own books only | 200, 201, 204 | 400, 401, 404, 409 |
| `GET /api/stats` | logged in, own books only | 200 | 401 |
| `GET/POST /api/authors`, `GET /api/authors/:id` | logged in | 200, 201 | 400, 401, 404, 409 |
| `PATCH/DELETE /api/authors/:id` | admin | 200, 204 | 400, 401, 403, 404, 409 |

## File Organization

```
/
├─ compose.yaml                MongoDB 8 service, port bound to 127.0.0.1, named volume
├─ server/
│  ├─ models/
│  │  ├─ toJSON.js             shared toJSON transform: _id -> id, hides _id, __v and passwordHash
│  │  ├─ User.js               email (unique, lower case), passwordHash (select: false), role
│  │  ├─ Author.js             unique name, born
│  │  └─ Book.js               owner, validation, tags, unique owner+title+author index
│  ├─ middleware/
│  │  ├─ logger.js             request logger (method, URL, status, duration)
│  │  ├─ validateId.js         400 for a malformed :id
│  │  └─ auth.js               requireAuth, requireRole
│  ├─ passwords.js             bcrypt cost, 8 chars / 72 bytes rule, hashing, dummy-hash compare
│  ├─ errors.js                database errors -> HTTP answers, 401 helper with WWW-Authenticate
│  ├─ server.js                configuration check, middleware, all routes, 404, error handler
│  ├─ seed.js                  npm run seed
│  ├─ seed-admin.js            npm run seed-admin
│  ├─ .env.example
│  └─ package.json
├─ client/
│  ├─ src/
│  │  ├─ api/
│  │  │  ├─ request.js         the only fetch: Bearer header, 401 handler, ApiError
│  │  │  ├─ auth.js            register, login, getMe
│  │  │  ├─ books.js           books and stats requests
│  │  │  └─ authors.js         author requests
│  │  ├─ components/           BookEditor, AuthorPanel (admin-only edit/delete), FilterStrip,
│  │  │                        ShelfTable, ShelfRow, ShelfStats, Pager, ErrorDetails
│  │  ├─ pages/
│  │  │  ├─ LoginPage.jsx      log in / create account, server messages, busy button
│  │  │  └─ BooksPage.jsx      the reading list, signed-in user and log out
│  │  ├─ AuthContext.jsx       AuthProvider and useAuth: user, token, login, register, logout
│  │  ├─ ProtectedRoute.jsx    redirects to /login and remembers the page asked for
│  │  ├─ App.jsx               the routes
│  │  └─ main.jsx
│  ├─ .env.example
│  └─ package.json
├─ .gitignore
└─ README.md
```

## Middleware Order

Registered in `server/server.js` in this order:

| # | Middleware | Why here |
| --- | --- | --- |
| 1 | `requestLogger` | First, so every request is timed and logged, also the ones a later middleware answers (preflight, malformed JSON, 401). It never reads the body or the `Authorization` header. |
| 2 | `cors(...)` | Before anything that can reject a request, so the browser's `OPTIONS` preflight is answered without a token. |
| 3 | `express.json()` | Parses the body before any route needs it; a malformed body goes to the error handler as a 400. |
| 4 | public routes: `POST /api/auth/register`, `POST /api/auth/login` | Registered before `requireAuth`, so they need no token. |
| 5 | `app.use('/api/me' / '/api/books' / '/api/stats' / '/api/authors', requireAuth)` | Applied to whole path prefixes: a route added later under one of them is protected automatically. |
| 6 | `requireRole('admin')` on `PATCH` and `DELETE /api/authors/:id` | After `requireAuth`, because it reads `req.user`. |
| 7 | `validateId` on every route with `:id` | Malformed ids are a 400 before the handler runs. It comes after the role check, so a normal user cannot probe ids of routes they may not use. |
| 8 | the protected routes | `req.user` is always set here. |
| 9 | `app.use('/api', ...)` 404 fallback | Any `/api` path that matched nothing gets JSON, not HTML. |
| 10 | error handler `(err, req, res, next)` | Last: malformed JSON becomes 400, everything else 500 without a stack trace. |

## Testing Evidence

### curl

All requests were sent with the server and the seeded database running. `$ALICE`, `$BOB` and `$ADMIN` are tokens from `POST /api/auth/login`; long tokens are shortened with `…` in the output.

#### 1. Register (201, no hash in the body)

```
$ curl --include -X POST http://localhost:3000/api/auth/register -H 'Content-Type: application/json' -d '{"email":"carol@example.com","password":"carol-pass-123"}'
HTTP/1.1 201 Created
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Location: /api/me
Content-Type: application/json; charset=utf-8
Content-Length: 153
ETag: W/"99-xQllrNZ1MKK/teXD787VIcgU+do"
Date: Mon, 07 Dec 2026 17:29:17 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"email":"carol@example.com","role":"user","createdAt":"2026-12-07T17:29:17.220Z","updatedAt":"2026-12-07T17:29:17.220Z","id":"6b16ecedca3e3a444adc68e7"}
```

#### 2. Register with an extra "role": "admin" (201, still a normal user)

```
$ curl --include -X POST http://localhost:3000/api/auth/register -H 'Content-Type: application/json' -d '{"email":"mallory@example.com","password":"mallory-pass-1","role":"admin"}'
HTTP/1.1 201 Created
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Location: /api/me
Content-Type: application/json; charset=utf-8
Content-Length: 155
ETag: W/"9b-1yJ1S4+YggILhivR+Ocmp+b/ogk"
Date: Mon, 07 Dec 2026 17:29:17 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"email":"mallory@example.com","role":"user","createdAt":"2026-12-07T17:29:17.459Z","updatedAt":"2026-12-07T17:29:17.459Z","id":"6b16ecedca3e3a444adc68e8"}
```

#### 3. Duplicate email, different case (409 from the unique index)

```
$ curl --include -X POST http://localhost:3000/api/auth/register -H 'Content-Type: application/json' -d '{"email":"Carol@Example.com","password":"another-pass-1"}'
HTTP/1.1 409 Conflict
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 53
ETag: W/"35-NOQPYJ3cv7c3StACFp1g1xDrMhw"
Date: Mon, 07 Dec 2026 17:29:17 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"An account with this email already exists"}
```

#### 4. Invalid email (400)

```
$ curl --include -X POST http://localhost:3000/api/auth/register -H 'Content-Type: application/json' -d '{"email":"not-an-email","password":"long-enough-1"}'
HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 79
ETag: W/"4f-eZqF39T4o8KHu4Lh3r8Zw1nvHKw"
Date: Mon, 07 Dec 2026 17:29:17 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Validation failed","details":["email must be a valid email address"]}
```

#### 5. Password too short (400)

```
$ curl --include -X POST http://localhost:3000/api/auth/register -H 'Content-Type: application/json' -d '{"email":"dave@example.com","password":"short"}'
HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 50
ETag: W/"32-y9k1mIJNpTXmeqLFYmQC47P58VE"
Date: Mon, 07 Dec 2026 17:29:17 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"password must be at least 8 characters"}
```

#### 6. Login (200 with token and user)

```
$ curl --include -X POST http://localhost:3000/api/auth/login -H 'Content-Type: application/json' -d '{"email":"alice@example.com","password":"<SEED_PASSWORD>"}'
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 364
ETag: W/"16c-ZNtXiwSmwhXzAfhKzQuR1IZ8jHo"
Date: Mon, 07 Dec 2026 17:29:18 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"token":"eyJhbGciOiJIUzI1NiI…","user":{"email":"alice@example.com","role":"user","createdAt":"2026-12-07T17:28:41.788Z","updatedAt":"2026-12-07T17:28:41.788Z","id":"6b16ecc95724a47ae821cc82"}}
```

#### 7. Login with a wrong password (401)

```
$ curl --include -X POST http://localhost:3000/api/auth/login -H 'Content-Type: application/json' -d '{"email":"alice@example.com","password":"wrong-password"}'
HTTP/1.1 401 Unauthorized
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
WWW-Authenticate: Bearer
Content-Type: application/json; charset=utf-8
Content-Length: 37
ETag: W/"25-3YG4LRpklFolV4uVOnUIRm2hZA0"
Date: Mon, 07 Dec 2026 17:29:18 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Invalid email or password"}
```

#### 8. Login with an unknown email (401, the same answer as 7)

```
$ curl --include -X POST http://localhost:3000/api/auth/login -H 'Content-Type: application/json' -d '{"email":"nobody@example.com","password":"wrong-password"}'
HTTP/1.1 401 Unauthorized
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
WWW-Authenticate: Bearer
Content-Type: application/json; charset=utf-8
Content-Length: 37
ETag: W/"25-3YG4LRpklFolV4uVOnUIRm2hZA0"
Date: Mon, 07 Dec 2026 17:29:18 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Invalid email or password"}
```

#### 9. GET /api/me with a token (200)

```
$ curl --include http://localhost:3000/api/me -H 'Authorization: Bearer $ALICE'
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 153
ETag: W/"99-5YMQrru0TZvU5SwCJweKwFIlKY0"
Date: Mon, 07 Dec 2026 17:29:19 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"email":"alice@example.com","role":"user","createdAt":"2026-12-07T17:28:41.788Z","updatedAt":"2026-12-07T17:28:41.788Z","id":"6b16ecc95724a47ae821cc82"}
```

#### 10. GET /api/me without a token (401)

```
$ curl --include http://localhost:3000/api/me
HTTP/1.1 401 Unauthorized
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
WWW-Authenticate: Bearer
Content-Type: application/json; charset=utf-8
Content-Length: 35
ETag: W/"23-5acMW0iwqotvKDNixkkFKwa08HY"
Date: Mon, 07 Dec 2026 17:29:19 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Authentication required"}
```

#### 11. Tampered token: role changed to admin in the payload, signature unchanged (401)

```
$ curl --include http://localhost:3000/api/me -H 'Authorization: Bearer $TAMPERED'
HTTP/1.1 401 Unauthorized
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
WWW-Authenticate: Bearer
Content-Type: application/json; charset=utf-8
Content-Length: 35
ETag: W/"23-5acMW0iwqotvKDNixkkFKwa08HY"
Date: Mon, 07 Dec 2026 17:29:19 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Authentication required"}
```

#### 12. Expired token: issued with JWT_EXPIRES_IN=5s, sent 6 seconds later (401)

```
$ curl --include http://localhost:3000/api/me -H 'Authorization: Bearer $EXPIRED'
HTTP/1.1 401 Unauthorized
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
WWW-Authenticate: Bearer
Content-Type: application/json; charset=utf-8
Content-Length: 35
ETag: W/"23-5acMW0iwqotvKDNixkkFKwa08HY"
Date: Mon, 07 Dec 2026 17:29:28 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Authentication required"}
```

#### 13. Alice asks for one of Bob's books (404, same as a missing book)

```
$ curl --include http://localhost:3000/api/books/6b16ecc95724a47ae821cc8f -H 'Authorization: Bearer $ALICE'
HTTP/1.1 404 Not Found
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 26
ETag: W/"1a-9K7Ys+5Z9m3qczPTmMk82VGBL7g"
Date: Mon, 07 Dec 2026 17:29:28 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Book not found"}
```

Alice's id is `6b16ecc95724a47ae821cc82`, Bob's id is `6b16ecc95724a47ae821cc83`.

#### 14. Alice creates a book with "owner": Bob's id in the body (201, owner is Alice)

```
$ curl --include -X POST http://localhost:3000/api/books -H 'Authorization: Bearer $ALICE' -H 'Content-Type: application/json' -d '{"title":"Contact","author":"6b16ecc95724a47ae821cc87","year":1985,"genre":"fiction","owner":"6b16ecc95724a47ae821cc83"}'
HTTP/1.1 201 Created
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Location: /api/books/6b16ecf9ca3e3a444adc68eb
Content-Type: application/json; charset=utf-8
Content-Length: 294
ETag: W/"126-wNRzeLBCnqBtLZ7A2kqIPF03o5o"
Date: Mon, 07 Dec 2026 17:29:29 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"owner":"6b16ecc95724a47ae821cc82","title":"Contact","author":{"name":"Carl Sagan","id":"6b16ecc95724a47ae821cc87"},"year":1985,"genre":"fiction","read":false,"rating":null,"tags":[],"createdAt":"2026-12-07T17:29:29.061Z","updatedAt":"2026-12-07T17:29:29.061Z","id":"6b16ecf9ca3e3a444adc68eb"}
```

#### 15. Bob (a normal user) deletes an author (403)

```
$ curl --include -X DELETE http://localhost:3000/api/authors/6b16ecf9ca3e3a444adc68ec -H 'Authorization: Bearer $BOB'
HTTP/1.1 403 Forbidden
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 49
ETag: W/"31-tOIbbMEhPTFcjU/BM6gto+l5irk"
Date: Mon, 07 Dec 2026 17:29:29 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"You do not have permission to do this"}
```

#### 16. The administrator deletes the same author, who has no books (204)

```
$ curl --include -X DELETE http://localhost:3000/api/authors/6b16ecf9ca3e3a444adc68ec -H 'Authorization: Bearer $ADMIN'
HTTP/1.1 204 No Content
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Date: Mon, 07 Dec 2026 17:29:29 GMT
Connection: keep-alive
Keep-Alive: timeout=5


```

#### 17. The administrator deletes Carl Sagan, who still has books (409)

```
$ curl --include -X DELETE http://localhost:3000/api/authors/6b16ecc95724a47ae821cc87 -H 'Authorization: Bearer $ADMIN'
HTTP/1.1 409 Conflict
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 58
ETag: W/"3a-oP1CzR6Fg8RubWSMWLfSWLWqoUw"
Date: Mon, 07 Dec 2026 17:29:29 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"This author still has books; delete them first"}
```

#### 18. GET /api/stats as Alice (200)

```
$ curl --include http://localhost:3000/api/stats -H 'Authorization: Bearer $ALICE'
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 99
ETag: W/"63-jl+qN18jBonI1Ggy1iuFDd3Io/Q"
Date: Mon, 07 Dec 2026 17:29:29 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"total":6,"read":3,"unread":3,"averageRating":4.7,"byGenre":{"fantasy":1,"fiction":4,"science":1}}
```

#### 19. GET /api/stats as Bob (200, different numbers)

```
$ curl --include http://localhost:3000/api/stats -H 'Authorization: Bearer $BOB'
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 97
ETag: W/"61-KdGX7Jb8MqsZEwlOhsHAWoxeeMs"
Date: Mon, 07 Dec 2026 17:29:29 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"total":4,"read":2,"unread":2,"averageRating":3,"byGenre":{"fantasy":2,"history":1,"science":1}}
```

#### 20. Preflight that the browser sends before a request with an Authorization header (204)

```
$ curl --include -X OPTIONS http://localhost:3000/api/books -H 'Origin: http://localhost:5173' -H 'Access-Control-Request-Method: GET' -H 'Access-Control-Request-Headers: authorization'
HTTP/1.1 204 No Content
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin, Access-Control-Request-Headers
Access-Control-Allow-Methods: GET,HEAD,PUT,PATCH,POST,DELETE
Access-Control-Allow-Headers: authorization
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Length: 0
Date: Mon, 07 Dec 2026 17:29:29 GMT
Connection: keep-alive
Keep-Alive: timeout=5


```

**How the special tokens were made:**

- **Tampered (11):** I took Alice's valid token, decoded the middle part (the payload) from base64url, changed `"role":"user"` to `"role":"admin"`, encoded it again and put it back between the original header and the original signature. The signature no longer matches the content, so `jwt.verify` throws `JsonWebTokenError: invalid signature`.
- **Expired (12):** I started a second copy of the server on port 3001 with `JWT_EXPIRES_IN=5s`, logged in there, stopped it, waited 6 seconds and sent the token to the normal server. Both use the same `JWT_SECRET`, so the signature is valid, but `exp` is in the past and `jwt.verify` throws `TokenExpiredError`.

Both answers look exactly like the answer without a token (10): the client never learns why its token was refused.

### mongosh

Run inside the container:

```bash
docker compose exec mongo mongosh readinglist
```

#### `db.users.findOne()`

```js
{
  _id: ObjectId('6b16ecc95724a47ae821cc82'),
  email: 'alice@example.com',
  passwordHash: '$2b$12$H5TwfpVm7O1O/cM4T.M8v.LSwVNMWrYbx1HEvMj0TV3pkImDD/hpy',
  role: 'user',
  __v: 0,
  createdAt: ISODate('2026-12-07T17:28:41.788Z'),
  updatedAt: ISODate('2026-12-07T17:28:41.788Z')
}
```

What is stored: the email in lower case, the role, the timestamps and the bcrypt hash. The hash says `$2b$` (bcrypt), `12` (the cost factor), then 22 characters of random salt and 31 characters of hash. What is **not** stored: the password itself, in any form that can be turned back. Two users with the same password get different hashes because the salt is different. The API never sends `passwordHash`: it is `select: false` in the schema and removed by the shared `toJSON` transform.

#### `db.books.findOne()`

```js
{
  _id: ObjectId('6b16ecf9ca3e3a444adc68eb'),
  owner: ObjectId('6b16ecc95724a47ae821cc82'),
  title: 'Contact',
  author: ObjectId('6b16ecc95724a47ae821cc87'),
  year: 1985,
  genre: 'fiction',
  read: false,
  rating: null,
  tags: [],
  createdAt: ISODate('2026-12-07T17:29:29.061Z'),
  updatedAt: ISODate('2026-12-07T17:29:29.061Z'),
  __v: 0
}
```

This is the book of request 14. Both `owner` and `author` are **references**: only the ObjectId of the user and of the author is stored. The owner is Alice's id (`…cc82`), not Bob's id (`…cc83`) that was sent in the body. The API populates the author's name for the client but never populates the owner, so no email of another user can leak through a book.

### Preflight (Network tab)

In the browser's Network tab (logged in as Alice) every API call appears twice: first an `OPTIONS` request, then the real `GET`. The `OPTIONS` request is the **preflight**: the browser sends it because the real request is cross-origin (`localhost:5173` → `localhost:3000`) and carries a non-simple header, `Authorization`.

- Request headers of the preflight: `Origin: http://localhost:5173`, `Access-Control-Request-Method: GET`, `Access-Control-Request-Headers: authorization`. It carries **no** `Authorization` header itself.
- Response: `204 No Content` with `Access-Control-Allow-Origin: http://localhost:5173`, `Access-Control-Allow-Methods: GET,HEAD,PUT,PATCH,POST,DELETE` and `Access-Control-Allow-Headers: authorization`. These three headers allowed the real request with the token to be sent.

The same exchange is reproduced with curl in request 20 above. The server log shows it as `OPTIONS /api/books 204 0.2ms`, followed by `GET /api/books?... 200`.

## Reasoning Questions

### 1. Order

**Experiment:** I made a copy of `server.js` in which the four `app.use(prefix, requireAuth)` lines were registered right after the logger, before `cors`, then opened the client while logged in. The page showed "Failed to fetch" in every panel, and the console showed, for each call: `Access to fetch at 'http://localhost:3000/api/stats' from origin 'http://localhost:5173' has been blocked by CORS policy: Response to preflight request doesn't pass access control check: No 'Access-Control-Allow-Origin' header is present on the requested resource.` The first request that failed was the `OPTIONS` preflight, not the `GET`: the server log showed `OPTIONS /api/stats 401`. A browser never sends the `Authorization` header with a preflight, so `requireAuth` answered 401 before `cors` could add its headers, and the browser then refused to send the real request at all. With `cors` first, the preflight gets its 204 and the real request with the token follows.

### 2. Hashing

SHA-256 is designed to be fast: a graphics card computes billions of SHA-256 hashes per second, so a stolen database of SHA-256 password hashes can be guessed very quickly. bcrypt is designed to be slow on purpose, it has a cost factor that can be raised as computers get faster, and it adds a random salt to every hash, so identical passwords look different and precomputed tables are useless. **Experiment** (`bcrypt.hash` on my MacBook): cost 10 took **55 ms**, cost 12 took **213 ms**, cost 14 took **854 ms**: every +1 doubles the time, so 14 is 16 times slower than 10. For an attacker this means 16 times fewer guesses per second per machine; for my login route it means every login (and every failed one) costs the server that much CPU time, so a too high cost makes the server slow and easier to overload. Cost 12 (about 0.2 s) is a balance between the two.

### 3. Tampering

**Experiment:** I changed `"role":"user"` to `"role":"admin"` in the payload of Alice's token, kept the original signature and sent it to `GET /api/me` (curl request 11). The answer was `401 Authentication required`, because `jwt.verify` recomputes the HMAC-SHA256 signature over the header and the changed payload with the secret, and it no longer matches the signature in the token. `jwt.decode` on the same token returned `{ role: 'admin', iat: …, exp: …, sub: '6b16ecc95724a47ae821cc83' }` without any error: it only base64-decodes the payload and checks nothing. Anyone can write any payload, so trusting `jwt.decode` would make every user an admin in one edit; that is why my code only uses `jwt.verify`, with the algorithm pinned to HS256.

### 4. Status codes

- **401**: `GET /api/me` without a token (curl 10). The server does not know who is asking. 403 would be wrong because there is no user whose permissions could be checked, and 404 would be wrong because `/api/me` exists.
- **403**: Bob deletes an author (curl 15). The server knows exactly who Bob is (his token is valid), so 401 would be wrong: logging in again would not help. 404 would be wrong because the author exists and everybody may see it in `GET /api/authors`; the only problem is Bob's role.
- **404**: Alice asks for one of Bob's books (curl 13). 403 would be wrong because it would tell Alice that a book with this id exists; with 404 a foreign book and a missing book look the same, so ids cannot be probed. 401 would be wrong because Alice is logged in correctly.

### 5. Login messages

**Experiment:** I sent a wrong password for `alice@example.com` and a login for the unknown `nobody@example.com` five times each. Both always got `401`, the same `WWW-Authenticate: Bearer` header, the same body `{"error":"Invalid email or password"}` and even the same `Content-Length` and `ETag`. The times were also the same: 0.215–0.217 s for the wrong password and 0.214–0.218 s for the unknown email, because for an unknown email the server still runs `bcrypt.compare` against a dummy hash. What can still leak which emails exist is **registration**: `POST /api/auth/register` answers 409 "An account with this email already exists", so an attacker can test emails there; fixing it would need an email confirmation flow ("we sent you a mail") instead of an immediate answer. Rate limiting is also missing, so nothing stops someone from trying many emails.

### 6. Logout

**Experiment:** I logged in as Bob in the client, copied the token from localStorage, clicked "Log out" (localStorage was empty afterwards) and sent the old token with curl to `GET /api/me`. It still answered **200** with Bob's account. A JWT is stateless: the server does not remember which tokens it issued, it only checks the signature and `exp`, so "logout" in my client only deletes the client's copy. To really invalidate a token the server would need state, for example a deny list of token ids (`jti`) checked in `requireAuth` until they expire, or a `tokenVersion` stored on the user that is put into every token and increased on logout; short-lived access tokens with refresh tokens make the window smaller.

### 7. Token storage

My client keeps the token in `localStorage` (under `readinglist.session`, together with the user object). That is risky because of **XSS**: any JavaScript that runs on the page, for example through an injected script or a compromised npm package, can read `localStorage` and send the token away. React escapes all text I render (I never use `dangerouslySetInnerHTML`), which lowers the risk but does not remove it. In an `httpOnly` cookie JavaScript could not read the token at all, but the browser would send it automatically with every request to the API, which brings a new problem: **CSRF**, where another website makes the user's browser send requests with the cookie; it then needs `SameSite` cookies or CSRF tokens, and CORS with `credentials: true`.

## Self-Study Notes

### Why bcrypt only uses 72 bytes

bcrypt is built on the Blowfish cipher, whose key setup accepts at most 72 bytes; the original algorithm simply ignores everything after byte 72. With the Node `bcrypt` package `bcrypt.compare('A'.repeat(72) + 'x', hash of 'A'.repeat(72))` is true, so two different passwords would match. The limit is in **bytes**, not characters: in UTF-8 "ş" is 2 bytes and "€" is 3, so I check `Buffer.byteLength(password, 'utf8') > 72` in `passwords.js` and answer 400 instead of silently cutting the password.

### Removing the timing difference (dummy hash)

If the login route returned immediately for an unknown email, it would answer in under 1 ms while a wrong password takes about 200 ms, and the timing would reveal which emails have accounts. `passwords.js` creates a real bcrypt hash of a random string once at start-up (`DUMMY_HASH`); `verifyPassword` compares against it when the user does not exist and then returns false anyway. My measurements in question 5 show the same times for both cases.

### A strong random secret with `crypto`

`crypto.randomBytes(48)` returns 48 bytes from the operating system's cryptographically secure random generator; `.toString('base64url')` turns them into 64 safe characters. For HS256 the secret should have at least 256 bits (32 bytes) of randomness; a word or a sentence chosen by a person can be guessed offline from any token, because a token contains everything needed to test a guessed secret. `server.js` refuses to start with fewer than 32 characters.

### `jwt.verify` options and error classes

`jwt.verify(token, secret, { algorithms: ['HS256'] })` returns the payload or throws. Pinning `algorithms` blocks tokens with `"alg": "none"` or another algorithm (I tested an `alg: none` token: 401). The errors are `JsonWebTokenError` (bad signature, malformed token, wrong algorithm), `TokenExpiredError` (`exp` in the past) and `NotBeforeError` (`nbf` in the future); the last two are subclasses of `JsonWebTokenError`, so `requireAuth` turns every `instanceof jwt.JsonWebTokenError` into a 401 and passes anything else to `next(err)`. `jwt.sign` takes `subject` (becomes `sub`), `expiresIn` and `algorithm`.

### `WWW-Authenticate`

RFC 9110 says a 401 response **must** contain a `WWW-Authenticate` header that tells the client which authentication scheme to use; `Bearer` (RFC 6750) means "send a token in the Authorization header". A 401 without it is technically incomplete, and a 403 should not have it, because authenticating again would not help. My `sendUnauthorized` helper in `errors.js` sets it on every 401, including the failed login.

### Producing an expired token

`expiresIn` accepts strings like `"5s"`, so I ran a second copy of the server with `JWT_EXPIRES_IN=5s`, logged in there and waited 6 seconds (curl 12). Another way is `jwt.sign({ role: 'user' }, secret, { subject: id, expiresIn: '1s' })` in a small Node script; `jwt.verify` also has a `clockTimestamp` option for tests.

### Refresh tokens (explained only, not implemented)

With refresh tokens the login returns two tokens: a short-lived **access token** (for example 15 minutes) that is sent with every API request, and a long-lived **refresh token** (days) that is only sent to one endpoint, such as `POST /api/auth/refresh`, to get a new access token. The server stores the refresh tokens (or their ids), so it can revoke them, which makes a real logout possible and limits the damage of a stolen access token to a few minutes. Refresh tokens are usually kept in an `httpOnly` cookie and replaced on every use (rotation), so a stolen one is detected when it is used twice.

## Challenges I Faced

- **`express.Router` was not allowed.** My Assignment 10 code had `routes/books.js`, `authors.js` and `stats.js` with `express.Router()`. My first commit moved all routes back into `server.js`, and the helpers into one `pickFields(body, allowed)`.
- **The old unique index.** The database still had the Assignment 10 index on `title + author`, which would stop a second user from adding a book that the first one already has (409). `Book.init()` only creates indexes and never drops them, so I use `Book.syncIndexes()` at start-up; `db.books.getIndexes()` afterwards showed only `_id` and `owner + title + author`.
- **The preflight and `requireAuth`.** In the experiment for question 1 nothing worked and the console only spoke about CORS, although the real reason was a 401. The server log (`OPTIONS /api/stats 401`) showed what happened.
- **A 401 on the login page.** A wrong password also returns 401, so the request helper must not treat every 401 as an expired session. It only calls the unauthorized handler when the request actually carried a token.
- **Stale token after re-seeding.** After `npm run seed` all user ids change. During my logout experiment the token stored in the browser belonged to a user that no longer existed, so it was refused with 401 and the experiment looked wrong at first; I had to log in again to get a fresh token before testing.
- **`bcrypt` and npm install scripts.** npm warned that the install script of `bcrypt` was not run. bcrypt 6 ships prebuilt binaries for macOS, so it worked anyway (I checked with a hash and a compare); I did not need `bcryptjs`.
