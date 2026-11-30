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

## Reasoning Questions

### 1. Persistence

After seeding 9 books I restarted only the server, and all 9 books were still there, because the data lives in MongoDB and not in server memory any more. After `docker compose down` and `docker compose up -d` the 9 books were still there too: `down` removes the container, but the data is in the named volume `mongo-data`. After `docker compose down -v` and `docker compose up -d`, `/api/stats` returned `total: 0` and `/api/authors` returned `[]`, because `-v` also deletes the volume. The part of `compose.yaml` that explains this is `volumes: - mongo-data:/data/db` together with the `volumes: mongo-data:` section at the bottom.

### 2. `unique`

When I created "Children of Dune" twice (the second time as "children of DUNE"), Mongoose gave me a **`MongoServerError` with code `11000`** (duplicate key). `unique` is not a validator: it only tells Mongoose to build a unique index, and the check is done by MongoDB itself when the document is written, so it is not a `ValidationError` and it happens after validation. My `handleDbError` helper in `server/errors.js` checks `error.code === 11000` and answers `409` with a clear message.

### 3. Update validators

In a scratch script I called `findByIdAndUpdate(dune._id, { year: 3000 })` with no options and the book was saved with year 3000, so no validator ran at all. With `runValidators: true` I got a `ValidationError: year must be between 1000 and 2026`. I also saw that even with `runValidators: true`, my `rating` rule failed for a valid case, because in an update validator `this` is the query, not the document, so it cannot read `this.read`. With find → change → `save()` the whole document is validated with all its values, which is why this assignment uses it for `PATCH` and `PUT`.

### 4. Not found vs invalid

A malformed id like `123` is not an ObjectId at all, so Mongoose cannot even build a query: it throws a `CastError`. A well-formed id like `6b0c7fa67e45e49aaa7bd7a3` is a valid ObjectId, so the query runs normally and simply returns `null` because no document has it. My API checks the id first with `mongoose.isObjectIdOrHexString` and answers `400 { "error": "Invalid id" }` for a malformed one, and `404` (e.g. `Book not found`) when the query returns `null`.

### 5. Embedding vs referencing

Tags are small strings that belong only to one book and are always shown with it, so they are embedded and come in the same query. An author is its own thing with its own data (`name`, `born`), is shared by many books and can be edited, so it is referenced: changing an author's name changes it for all their books at once. If tags got their own data (for example a description or a colour that could be edited in one place), I would make them a separate collection and reference them. If every book could only ever have its own author and authors were never listed or edited, I could embed the author.

### 6. Integrity and `populate`

I temporarily disabled my check and deleted Carl Sagan, who has books (the server answered `204`); when I then requested "Cosmos", the book came back with `"author": null`, but in `mongosh` it still had `author: ObjectId('...')` pointing to an author that does not exist any more. So MongoDB does not protect references, and my own `409` check is needed (I put it back afterwards). With the Mongoose debug option I saw that a list of ten books with `populate` sends only **two queries**: one `books.find` and one `authors.find` with `{ _id: { $in: [...] } }` for all the author ids, and then Mongoose puts the authors into the books in JavaScript.

### 7. Secrets and configuration

The connection string is in `server/.env` (not committed, it is in `.gitignore`), in `server/.env.example` (committed, but only the local default without a password) and as a default value in `server.js` and `seed.js` (also only the local default). A classmate, or a hosted database like Atlas, only changes `MONGODB_URI` in their own `server/.env`; the code reads `process.env.MONGODB_URI`, so no code has to be edited and a password never ends up in git.

## Self-Study Notes

### Case-insensitive unique title (collation)

I read the MongoDB documentation about collations. A collation with `strength: 2` compares text without case (but with accents), so I added it to the unique index: `bookSchema.index({ title: 1, author: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } })`. I tested it by adding "children of DUNE" when "Children of Dune" already existed for the same author, and got `409` (evidence 10). I also use the same collation in the list query so that sorting by title ignores case.

### Statistics with the aggregation pipeline

I used two `$group` stages instead of loading every book into JavaScript: one group for the whole collection (`$sum` for the total, `$cond` for the read books, `$avg` for the rating, which skips `null` values) and one group per genre. They run at the same time with `Promise.all`. I chose this because the database does the counting and only a few numbers come back to the server, which stays fast even with many books.

### `mongoose.isValidObjectId` vs `mongoose.isObjectIdOrHexString`

I tested both with Mongoose 9.13.1:

| Value | `isValidObjectId` | `isObjectIdOrHexString` |
| --- | --- | --- |
| 24-character hex string | true | true |
| `"123"` | false | false |
| 12-character string `"abcdefghijkl"` | false | false |
| an `ObjectId` | true | true |
| 12-byte `Buffer` | true | false |

`isValidObjectId` accepts anything Mongoose could cast to an ObjectId, `isObjectIdOrHexString` only accepts an ObjectId or a 24-character hex string. I use the stricter one, because an id from a URL should be exactly a 24-character hex string. (Old blog posts say that `isValidObjectId` accepts any 12-character string; in my version this was not true any more.)

### Logging the queries with the debug option

`mongoose.set('debug', true)` (or a function) prints every query Mongoose sends. With it I saw that `populate` is not a join: it is a second query on the `authors` collection with `$in` (see question 6).

### `lean()`

`lean()` returns plain JavaScript objects instead of Mongoose documents. They are faster, but they have no `save()` and **no `toJSON` transform**, so with `lean()` the JSON had `_id` and `__v` instead of `id`. For this reason I do not use `lean()` in the routes.

### Reading the MongoDB logs

`docker compose logs mongo` (or `docker compose logs -f mongo` to follow) shows the logs of the container. They are JSON lines, e.g. `"msg":"Waiting for connections"` when MongoDB is ready and `"msg":"Connection accepted"` when my server connects.

### Git tags

At the start I had to tag the last commit of Assignment 9. A tag is a fixed name for one commit (it does not move like a branch). I used `git tag assignment9-final` and then `git push origin assignment9-final`, because a normal `git push` does not send tags. `git log assignment9-final..main --oneline` shows only the commits made after the tag, which are the ones counted for this assignment.

## Challenges I Faced

- **The tag at the start.** I first did not understand what a tag is and why it has to be pushed separately. I also learned it has to be created before the first new commit, otherwise the line between the two assignments is in the wrong place.
- **MongoDB stopped overnight.** The next morning my test script failed with `ECONNREFUSED`. The container had stopped (`Exited (0)`), probably when Docker restarted. `docker compose up -d` fixed it and no data was lost thanks to the named volume.
- **The repository was renamed.** I renamed the GitHub repository to `assignment10` and `git push` printed "This repository moved". I fixed it with `git remote set-url origin https://github.com/kuetlix/assignment10.git`.
- **`.gitignore` without a last newline.** When I added `.DS_Store`, it was glued to the previous line and became `dist/.DS_Store`. I rewrote the file with one entry per line.
- **`isValidObjectId`.** I first wrote a comment saying that it accepts any 12-character string, but my test showed this is not true in Mongoose 9, so I corrected the comment (see Self-Study).
- **The rating rule with update validators.** The validator uses `this.read`, which only works on a document. This is one more reason why I used find → change → `save()` for `PATCH` and `PUT`.
- **`compose.yaml` or `docker-compose.yaml`.** The assignment uses both names; I used `compose.yaml` as shown in the project structure. Docker Compose accepts both.
- **Known limitation.** Author names are unique, but the comparison is case-sensitive, so "octavia e. butler" and "Octavia E. Butler" can both exist. Book titles are compared without case.
