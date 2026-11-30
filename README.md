# Assignment 10 - Reading List with MongoDB

**Name:** Kübra Etli
**Student No:** 230408003

The Reading List from Assignment 9, now with a real database. Books and authors are stored in **MongoDB** (run locally with **Docker Compose**) and accessed with **Mongoose**. Every book references an author; tags are embedded in the book. The React client (Vite) works with authors, tags and paging.

The code of Assignment 9 is kept under the git tag `assignment9-final`.

## How to Run

You need **Node.js** (current LTS) and **Docker Desktop**. Three things run at the same time: the database, the server and the client.

**1. Database** (MongoDB 8, port `27017`, only reachable from this computer):

```bash
docker compose up -d
```

Run it in the repository root. The data is kept in the named volume `mongo-data`, so it survives restarts. Stop it with `docker compose down` (keeps the data) or `docker compose down -v` (deletes the data).

**2. Server** (port `3000`):

```bash
cd server
cp .env.example .env
npm install
npm run seed
npm run dev
```

- `npm run seed` empties both collections and inserts 5 authors and 9 books. It can be run again at any time.
- `npm run dev` restarts on file changes (`node --watch`); `npm start` runs it once.
- The scripts load `.env` with `--env-file=.env`, so `.env` must exist (copy it from `.env.example`).
- If MongoDB is not running, the server prints `Could not connect to MongoDB` and exits with code 1 after 5 seconds.

**3. Client** (port `5173`):

```bash
cd client
cp .env.example .env
npm install
npm run dev
```

Then open http://localhost:5173.

### Environment variables

| File | Variable | Default | Meaning |
| --- | --- | --- | --- |
| `server/.env` | `PORT` | `3000` | Port of the API |
| `server/.env` | `CLIENT_ORIGIN` | `http://localhost:5173` | The single origin allowed by CORS |
| `server/.env` | `MONGODB_URI` | `mongodb://127.0.0.1:27017/readinglist` | MongoDB connection string |
| `client/.env` | `VITE_API_URL` | `http://localhost:3000` | Base URL of the API |

`.env` files are listed in `.gitignore` and are never committed; only the `.env.example` files are.

## File Organization

```
/
├─ compose.yaml               MongoDB 8 service, port bound to 127.0.0.1, named volume
├─ server/
│  ├─ models/
│  │  ├─ toJSON.js            shared toJSON transform (_id -> id, hides _id and __v)
│  │  ├─ Author.js            Author schema: unique name, born, timestamps
│  │  └─ Book.js              Book schema: validation, rating rule, tags, unique title+author index
│  ├─ routes/
│  │  ├─ authors.js           /api/authors CRUD, 409 when deleting an author with books
│  │  ├─ books.js             /api/books: query options, paging, find -> change -> save()
│  │  └─ stats.js             /api/stats with the aggregation pipeline
│  ├─ errors.js               the one error-translation helper and the ObjectId check
│  ├─ server.js               connect -> init indexes -> listen; CORS, JSON, 404, error middleware
│  ├─ seed.js                 npm run seed
│  ├─ .env.example
│  └─ package.json
├─ client/
│  ├─ src/
│  │  ├─ api/
│  │  │  ├─ request.js        shared fetch helper, ApiError (status + details)
│  │  │  ├─ books.js          books and stats requests, reads X-Total-Count
│  │  │  └─ authors.js        author requests
│  │  ├─ components/
│  │  │  ├─ BookEditor.jsx    add / edit form (author select, tags)
│  │  │  ├─ AuthorPanel.jsx   add and delete authors
│  │  │  ├─ FilterStrip.jsx   search, genre, author, status and sort controls
│  │  │  ├─ ShelfTable.jsx    the list with loading / error / empty states
│  │  │  ├─ ShelfRow.jsx      one book: read toggle, rating, tags, edit, delete
│  │  │  ├─ ShelfStats.jsx    statistics panel
│  │  │  ├─ Pager.jsx         previous / next / current page
│  │  │  └─ ErrorDetails.jsx  server message plus the details of a 400
│  │  ├─ App.jsx
│  │  └─ main.jsx
│  ├─ .env.example
│  └─ package.json
├─ .gitignore
└─ README.md
```

## Where unrated books appear when sorting by rating

With `sort=rating&order=asc` the books without a rating come **first**; with `order=desc` they come **last**. MongoDB compares values of different types in a fixed order, and `null` is smaller than every number. I kept this behaviour instead of adding extra code, because it is MongoDB's own documented sort order and it is predictable: ascending shows the unrated books first, descending shows the best-rated books first. Books with the same rating (or no rating) keep a stable order because `_id` is used as a second sort key.

## Testing Evidence

### curl

The server was freshly seeded before these requests. The ids are the ones MongoDB created during this run.

#### 1. Stats before any change (200)

```bash
curl --include http://localhost:3000/api/stats
```

```http
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 111
ETag: W/"6f-kcJH+xvRJL6c0aWOEcyFo4cvA0k"
Date: Mon, 30 Nov 2026 18:06:05 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"total":9,"read":5,"unread":4,"averageRating":4.3,"byGenre":{"fantasy":3,"fiction":3,"history":1,"science":2}}
```

#### 2. List with combined query parameters (200 + X-Total-Count)

```bash
curl --include "http://localhost:3000/api/books?genre=fiction&read=false&sort=title&limit=1"
```

```http
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
X-Total-Count: 2
Content-Type: application/json; charset=utf-8
Content-Length: 269
ETag: W/"10d-RdX5+Gxu6D+8VZIneqYLdv4DAww"
Date: Mon, 30 Nov 2026 18:06:05 GMT
Connection: keep-alive
Keep-Alive: timeout=5

[{"title":"Dune Messiah","author":{"name":"Frank Herbert","id":"6b0dbb0b5088185a816553b6"},"year":1969,"genre":"fiction","read":false,"rating":null,"tags":[],"createdAt":"2026-11-30T18:06:03.338Z","updatedAt":"2026-11-30T18:06:03.338Z","id":"6b0dbb0b5088185a816553bd"}]
```

#### 3. One book with the populated author (200)

```bash
curl --include http://localhost:3000/api/books/6b0dbb0b5088185a816553bc
```

```http
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 283
ETag: W/"11b-SlZQbbvAuBQz7nhv/YKog8r0yKE"
Date: Mon, 30 Nov 2026 18:06:05 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"title":"Dune","author":{"name":"Frank Herbert","id":"6b0dbb0b5088185a816553b6"},"year":1965,"genre":"fiction","read":true,"rating":4,"tags":["sci-fi","desert","politics"],"createdAt":"2026-11-30T18:06:03.338Z","updatedAt":"2026-11-30T18:06:03.338Z","id":"6b0dbb0b5088185a816553bc"}
```

#### 4. Create a book (201 + Location)

```bash
curl --include -X POST http://localhost:3000/api/books -H 'Content-Type: application/json' -d '{"title":"Children of Dune","author":"6b0dbb0b5088185a816553b6","year":1976,"genre":"fiction","tags":["Sci-Fi"," sequel "]}'
```

```http
HTTP/1.1 201 Created
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Location: /api/books/6b0dbb0d1507e4f22084ca28
Content-Type: application/json; charset=utf-8
Content-Length: 288
ETag: W/"120-qxKZ8LFH0mAf0OjIolnARXzSRcw"
Date: Mon, 30 Nov 2026 18:06:05 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"title":"Children of Dune","author":{"name":"Frank Herbert","id":"6b0dbb0b5088185a816553b6"},"year":1976,"genre":"fiction","read":false,"rating":null,"tags":["sci-fi","sequel"],"createdAt":"2026-11-30T18:06:05.591Z","updatedAt":"2026-11-30T18:06:05.591Z","id":"6b0dbb0d1507e4f22084ca28"}
```

#### 5. Invalid body (400 with details)

```bash
curl --include -X POST http://localhost:3000/api/books -H 'Content-Type: application/json' -d '{"title":"","year":3000,"genre":"poetry","tags":["a","b","c","d","e","f"]}'
```

```http
HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 231
ETag: W/"e7-x6L/+l0/twS1rcdKsr/8AS5D9tY"
Date: Mon, 30 Nov 2026 18:06:05 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Validation failed","details":["author is required","title is required","year must be between 1000 and 2026","genre must be one of: fiction, non-fiction, science, history, fantasy, other","a book can have at most 5 tags"]}
```

#### 6. Rating for a book that is not read (400)

```bash
curl --include -X PATCH http://localhost:3000/api/books/6b0dbb0d1507e4f22084ca28 -H 'Content-Type: application/json' -d '{"rating":4}'
```

```http
HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 84
ETag: W/"54-RtLFNsYU7OR5GYvq+rBzhJIgbqs"
Date: Mon, 30 Nov 2026 18:06:05 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Validation failed","details":["rating is only allowed when read is true"]}
```

#### 7. Malformed id (400)

```bash
curl --include http://localhost:3000/api/books/123
```

```http
HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 22
ETag: W/"16-HvxzzVYLEXteKjq0hMYNikFu544"
Date: Mon, 30 Nov 2026 18:06:05 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Invalid id"}
```

#### 8. Well-formed id that does not exist (404)

```bash
curl --include http://localhost:3000/api/books/6b0c7fa67e45e49aaa7bd7a3
```

```http
HTTP/1.1 404 Not Found
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 26
ETag: W/"1a-9K7Ys+5Z9m3qczPTmMk82VGBL7g"
Date: Mon, 30 Nov 2026 18:06:05 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Book not found"}
```

#### 9. Author id that does not exist (400)

```bash
curl --include -X POST http://localhost:3000/api/books -H 'Content-Type: application/json' -d '{"title":"Ghost Book","author":"6b0c7fa67e45e49aaa7bd7a3","year":2000}'
```

```http
HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 33
ETag: W/"21-z3FXrA+eQlsvPrCXMJ24BS61d2o"
Date: Mon, 30 Nov 2026 18:06:05 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"author does not exist"}
```

#### 10. Duplicate book, different case (409 from the unique index)

```bash
curl --include -X POST http://localhost:3000/api/books -H 'Content-Type: application/json' -d '{"title":"children of DUNE","author":"6b0dbb0b5088185a816553b6","year":1976}'
```

```http
HTTP/1.1 409 Conflict
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 64
ETag: W/"40-3Fyiw3pFbWgyBAldzVf7Q/Mbanw"
Date: Mon, 30 Nov 2026 18:06:05 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"A book with this title by this author already exists"}
```

#### 11. Delete an author who still has books (409)

```bash
curl --include -X DELETE http://localhost:3000/api/authors/6b0dbb0b5088185a816553b7
```

```http
HTTP/1.1 409 Conflict
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 58
ETag: W/"3a-oP1CzR6Fg8RubWSMWLfSWLWqoUw"
Date: Mon, 30 Nov 2026 18:06:05 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"This author still has books; delete them first"}
```

#### 12. Stats after the new book was added (200)

```bash
curl --include http://localhost:3000/api/stats
```

```http
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 112
ETag: W/"70-Y3klC0AILe6WF/Ycp74muDgNDAI"
Date: Mon, 30 Nov 2026 18:06:05 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"total":10,"read":5,"unread":5,"averageRating":4.3,"byGenre":{"fantasy":3,"fiction":4,"history":1,"science":2}}
```

#### 13. Delete a book (204, no body)

```bash
curl --include -X DELETE http://localhost:3000/api/books/6b0dbb0d1507e4f22084ca28
```

```http
HTTP/1.1 204 No Content
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Date: Mon, 30 Nov 2026 18:06:05 GMT
Connection: keep-alive
Keep-Alive: timeout=5


```

#### 14. Same delete repeated (404)

```bash
curl --include -X DELETE http://localhost:3000/api/books/6b0dbb0d1507e4f22084ca28
```

```http
HTTP/1.1 404 Not Found
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 26
ETag: W/"1a-9K7Ys+5Z9m3qczPTmMk82VGBL7g"
Date: Mon, 30 Nov 2026 18:06:05 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Book not found"}
```

#### 15. Malformed JSON (400, JSON not HTML)

```bash
curl --include -X POST http://localhost:3000/api/books -H 'Content-Type: application/json' -d '{"title": '
```

```http
HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 72
ETag: W/"48-VI1VUyFFXgQMMn+TIZ5fc4w82qk"
Date: Mon, 30 Nov 2026 18:06:05 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Malformed JSON in request body: Unexpected end of JSON input"}
```

#### 16. Unknown /api route (404)

```bash
curl --include http://localhost:3000/api/nothing-here
```

```http
HTTP/1.1 404 Not Found
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 21
ETag: W/"15-bm7tJgu8FHlq5QU+Y6gDxOGPfRc"
Date: Mon, 30 Nov 2026 18:06:05 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Not found"}
```

### mongosh

Run inside the container:

```bash
docker compose exec mongo mongosh readinglist
```

#### `db.books.findOne()`

```js
{
  _id: ObjectId('6b0dbb0b5088185a816553ba'),
  title: 'A Wizard of Earthsea',
  author: ObjectId('6b0dbb0b5088185a816553b5'),
  year: 1968,
  genre: 'fantasy',
  read: true,
  rating: 5,
  tags: [ 'magic', 'classic', 'coming-of-age' ],
  __v: 0,
  createdAt: ISODate('2026-11-30T18:06:03.338Z'),
  updatedAt: ISODate('2026-11-30T18:06:03.338Z')
}
```

In the book document the author is only an **`ObjectId`** (a reference). The name is not stored here: the API gets it with `populate`. The tags, on the other hand, are stored **inside** the book as a plain array (embedded). The document still has `_id` and `__v`; they are removed only when the API turns it into JSON (the `toJSON` transform).

#### `db.authors.findOne()`

```js
{
  _id: ObjectId('6b0dbb0b5088185a816553b5'),
  name: 'Ursula K. Le Guin',
  born: 1929,
  __v: 0,
  createdAt: ISODate('2026-11-30T18:06:03.333Z'),
  updatedAt: ISODate('2026-11-30T18:06:03.333Z')
}
```

The `_id` of this author is the same value as the `author` field of the book above, which is how the two documents are linked. `createdAt` and `updatedAt` come from `timestamps: true`.

#### `db.books.getIndexes()`

```js
[
  { v: 2, key: { _id: 1 }, name: '_id_' },
  {
    v: 2,
    key: { title: 1, author: 1 },
    name: 'title_1_author_1',
    unique: true,
    collation: {
      locale: 'en',
      caseLevel: false,
      caseFirst: 'off',
      strength: 2,
      numericOrdering: false,
      alternate: 'non-ignorable',
      maxVariable: 'punct',
      normalization: false,
      backwards: false,
      version: '57.1'
    }
  }
]
```

`title_1_author_1` is my unique index on title + author. Because of `collation` with `strength: 2`, MongoDB compares the titles without case, so "Dune" and "DUNE" by the same author are duplicates (evidence 10 above). `_id_` is the default index every collection has.

The authors collection has its own unique index (`db.authors.getIndexes()`):

```js
[
  { v: 2, key: { _id: 1 }, name: '_id_' },
  { v: 2, key: { name: 1 }, name: 'name_1', unique: true }
]
```
