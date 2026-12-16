# People Search API

A small HTTP API that searches a list of people by name, music genre, movie, location and musical artist, and lets you add artists to genres. It is written in TypeScript on Node.js with Express, keeps its data in memory, and reads the raw dataset file at startup.

## Quickstart

Requires Node.js 20 or newer.

```bash
npm install
npm test          # run the test suite once
npm run dev       # start the server with auto-reload on http://localhost:3000
```

Other scripts:

```bash
npm run build     # compile to dist/
npm start         # run the compiled server
npm run typecheck # tsc with no emit
npm run lint      # eslint
```

### Configuration

| Variable       | Default            | Description                                              |
| -------------- | ------------------ | -------------------------------------------------------- |
| `PORT`         | `3000`             | Port the server listens on.                              |
| `DATASET_PATH` | `data/dataset.txt` | Raw dataset file, relative to the project root or absolute. |

See `.env.example`. An invalid `PORT` or an unreadable or malformed dataset stops the server at startup with a clear error.

## API

The OpenAPI 3 spec is in [`openapi.yaml`](openapi.yaml) and is also served at `GET /openapi.yaml`.

| Method | Path                     | Description                          |
| ------ | ------------------------ | ------------------------------------ |
| GET    | `/search?q={query}`      | Search people                        |
| POST   | `/genres/{genre}/artists`| Add an artist to a genre             |
| GET    | `/genres`               | List genres and their artists        |
| GET    | `/health`               | Health check                         |
| GET    | `/openapi.yaml`         | The OpenAPI spec                     |

Errors always have the shape `{ "error": { "code": "...", "message": "..." } }`.

### Search

```bash
curl 'http://localhost:3000/search?q=ed'
```

```json
[
  { "name": "Eddy Verde", "score": 6, "matches": ["name", "artists"] },
  { "name": "Greta Heissenberger", "score": 3, "matches": ["movies", "artists"] },
  { "name": "Jason Leo", "score": 2, "matches": ["artists"] },
  { "name": "Doug Akridge", "score": 2, "matches": ["artists"] }
]
```

```bash
curl 'http://localhost:3000/search?q=the'
```

```json
[
  { "name": "Jason Leo", "score": 3, "matches": ["movies", "artists"] },
  { "name": "Eddy Verde", "score": 1, "matches": ["movies"] },
  { "name": "Greta Heissenberger", "score": 1, "matches": ["movies"] },
  { "name": "Justin Coker", "score": 1, "matches": ["movies"] }
]
```

```bash
curl 'http://localhost:3000/search?q=beethoven'
# []
```

Rules:

- Matching is case-insensitive and matches any substring, so `nni` matches `Bonnie Wang`.
- Points per matched property: name 4, musical artist 2, music genre 1, movie 1, location 1.
- Each property counts at most once. Searching `the` gives Greta Heissenberger 1 point even though both `The Departed` and `The Godfather` match.
- A person's musical artists are the artists of every genre the person lists.
- `matches` lists the properties that contributed, in the order `name`, `genres`, `movies`, `location`, `artists`.
- People with a score of 0 are left out.
- Results are sorted by score, highest first. People with the same score keep the order they appear in the dataset (see [Sorting ties](#sorting-ties)).
- The query is trimmed. An empty or whitespace-only `q` returns `[]`.
- Characters such as `*`, `/`, `+`, `&` and `.` are matched literally, so `M*A*S*H` and `AC/DC` work as written. Put the query in quotes in curl, and URL-encode it when building URLs by hand (`AC%2FDC`).

Status codes: `200` on success, `400` if `q` is missing, repeated (`?q=a&q=b`) or longer than 200 characters.

```bash
curl -i 'http://localhost:3000/search'
# HTTP/1.1 400 Bad Request
# {"error":{"code":"VALIDATION_ERROR","message":"Missing required query parameter \"q\""}}
```

### Add a music artist

```bash
curl -i -X POST 'http://localhost:3000/genres/Classical/artists' \
  -H 'Content-Type: application/json' \
  -d '{"artist":"Beethoven"}'
```

```http
HTTP/1.1 201 Created

{ "genre": "Classical", "artist": "Beethoven", "added": true, "genreCreated": false }
```

Later searches see the change:

```bash
curl 'http://localhost:3000/search?q=beethoven'
```

```json
[{ "name": "Bonnie Wang", "score": 2, "matches": ["artists"] }]
```

Adding the same artist again, in any casing, changes nothing and returns `200`:

```bash
curl -i -X POST 'http://localhost:3000/genres/classical/artists' \
  -H 'Content-Type: application/json' \
  -d '{"artist":" beethoven "}'
```

```http
HTTP/1.1 200 OK

{ "genre": "Classical", "artist": "beethoven", "added": false, "genreCreated": false }
```

Status codes: `201` when the artist was added, `200` when it was already there, `400` if the genre is blank, the body is not a JSON object, `artist` is missing, not a string, blank or longer than 200 characters, or the JSON is malformed.

### Other endpoints

```bash
curl 'http://localhost:3000/genres'
curl 'http://localhost:3000/health'        # {"status":"ok"}
curl 'http://localhost:3000/openapi.yaml'
```

## Design decisions and tradeoffs

### Project layout

```
data/dataset.txt              Raw dataset, exactly as provided
openapi.yaml                  OpenAPI 3 spec
src/
  server.ts                   Entry point: load config and data, start listening, graceful shutdown
  app.ts                      Builds the Express app around a service instance
  config.ts                   Reads PORT and DATASET_PATH from the environment
  data/
    datasetParser.ts          Turns the raw text into typed people and genre -> artists data
    datasetLoader.ts          Reads the dataset file and parses it
  domain/
    types.ts                  Shared types
    peopleSearchService.ts    search() and addMusicArtist() logic
  http/
    routes.ts                 Route handlers
    validation.ts             Input validation helpers
    errors.ts                 HttpError, 404 handler and central error handler
tests/                        Unit, parser, config and HTTP integration tests
```

The domain logic does not know about HTTP, and the Express app is built by `createApp(service)`, so tests can create an app with a fresh dataset for every case and call it with supertest without opening a port.

### Parsing the dataset

The raw text is kept in `data/dataset.txt` and parsed once at startup instead of being converted to JSON by hand. That keeps the original data as the single source of truth and means a changed data file is picked up on restart.

- The file is split into the `PEOPLE` and `MUSIC ARTISTS` sections by their headers.
- Each person is a block of `Field: value` lines. Values are split on the first `:` only, so values containing colons would be safe.
- Multi-valued fields are split on `;`, trimmed, and empty pieces are dropped. This handles the trailing semicolon in `Rock; Ska;`, which would otherwise create an empty genre.
- In the artists section, a line ending in `:` starts a genre and the following lines are its artists.
- Commas, slashes, asterisks, ampersands and plus signs inside values (`Washington, D.C.`, `AC/DC`, `M*A*S*H`, `Lilo & Stitch`, `Romeo + Juliet`) are kept as-is.
- CRLF line endings are supported, and a missing blank line between two people is handled by starting a new person when a field repeats.
- Unexpected structure (missing sections, unknown fields, a person without a name) throws a `DatasetParseError` at startup rather than producing silently wrong results.

### In-memory store

The parsed people live in an array and the genres in a `Map` of genre name to artists. `addMusicArtist` mutates that map, and searches read from it, so additions show up immediately. This fits the brief, which asks for an in-memory dataset. The tradeoff is that additions are lost on restart and are not shared between multiple server processes.

### Scoring

For each person, the query (trimmed and lowercased) is checked against each property with `String.prototype.includes` on lowercased values:

1. `name`
2. `genres`: true if any of the person's genres contains the query
3. `movies`: true if any of the person's movies contains the query
4. `location`
5. `artists`: the artists of all the person's genres are collected (genre lookup ignores case, duplicates removed) and checked the same way

Because each property is reduced to a single true/false, a property can never add its points twice. The matched properties are collected in the order above, which gives the `matches` order, and the score is the sum of their points. `includes` treats the query as literal text, so regex characters have no special meaning.

An empty query would be contained in every string, which would match everybody on every property. An empty or whitespace-only query therefore returns `[]`.

### Sorting ties

The brief says results are sorted "descending by score, then by name", but its `search('ed')` example lists Jason Leo before Doug Akridge when both have a score of 2, which is not alphabetical order. That order is the order the two appear in the dataset, and the `search('the')` example is also consistent with dataset order. To match the examples exactly, results are sorted by score only, using JavaScript's stable sort, so ties keep dataset order. Switching to an alphabetical tie-break is a one-line change (`|| a.name.localeCompare(b.name)`) if that is preferred.

### Adding artists

- Genre lookup ignores case and surrounding whitespace, so `classical` adds to the existing `Classical` genre instead of creating a second one. The stored genre keeps its original casing.
- Duplicate artists are detected case-insensitively and with surrounding whitespace ignored, so ` beethoven ` is not added twice.
- If the genre does not exist, it is created. It has no effect on search until a person lists that genre, but creating it avoids rejecting input that may become useful later. The response reports `genreCreated` so callers can tell.
- New artists keep the casing they were sent with, after trimming.

### HTTP design

- Search is a read, so it is `GET /search?q=`.
- Adding an artist adds a member to a genre's artist collection, so it is `POST /genres/{genre}/artists` with the artist in the JSON body. Putting the genre in the path keeps names with spaces or slashes workable through URL encoding.
- The add endpoint is idempotent: repeating the same request leaves the data unchanged. It returns `201` when something was added and `200` when nothing changed.
- Invalid input returns `400` with a consistent error body. Unknown routes return a JSON `404`, and unexpected errors return `500` without leaking details.

## Scaling

For six people a linear scan is trivial, but the same design would need changes as data grows:

- **Persistence:** move people, genres and artists into a database such as PostgreSQL or MongoDB so additions survive restarts and multiple instances see the same data. The service would depend on a repository interface, so the in-memory store could stay for tests.
- **Search performance:** the current search is O(P × V × L) for P people and V values per person of length L. Substring matching cannot use a normal B-tree index. Options are PostgreSQL `pg_trgm` trigram indexes with `ILIKE '%q%'`, or a search engine such as Elasticsearch/OpenSearch with n-gram analyzers. Scores could be computed in the query, or precomputed per field.
- **Artists by genre:** store the person-to-genre and genre-to-artist relationships as tables and join them, instead of scanning maps.
- **Pagination:** add `limit` and `offset` (or cursor) parameters and return total counts, so large result sets are not sent at once.
- **Concurrency:** a single Node process handles requests one at a time on the event loop, so in-memory updates do not interleave. With several instances, writes must go through the database, using a unique constraint on normalized (lowercased) genre and artist names to enforce the no-duplicates rule.
- **Auth and limits:** adding artists changes shared data, so the write endpoint should require authentication and authorization. Rate limiting and request logging would also be added.
- **Observability:** structured logging, metrics and readiness checks.

## Tests

`npm test` runs unit tests for the parser, `search` and `addMusicArtist`, config tests, and HTTP integration tests through supertest. The search tests reproduce every example from the assignment, and cover case-insensitivity, substring matching, once-per-property counting, empty and whitespace queries, special characters, tie ordering, duplicate adds, case-insensitive genres, unknown genres, and validation and error responses.
