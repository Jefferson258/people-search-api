import { Router } from 'express';
import type { PeopleSearchService } from '../domain/peopleSearchService.js';
import { HttpError } from './errors.js';
import { requireNonEmptyString, requireQueryParam } from './validation.js';

export function createApiRouter(service: PeopleSearchService): Router {
  const router = Router();

  // GET /search?q=ed
  router.get('/search', (req, res) => {
    const query = requireQueryParam(req.query.q, 'q');
    res.json(service.search(query));
  });

  // POST /genres/:genre/artists  { "artist": "Beethoven" }
  router.post('/genres/:genre/artists', (req, res) => {
    const genre = requireNonEmptyString(req.params.genre, 'genre');
    const body: unknown = req.body;
    if (body === null || typeof body !== 'object' || Array.isArray(body)) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Request body must be a JSON object with an "artist" field');
    }
    const artist = requireNonEmptyString((body as Record<string, unknown>).artist, 'artist');

    const result = service.addMusicArtist(genre, artist);
    // 201 when something changed, 200 when the artist was already there.
    res.status(result.added ? 201 : 200).json(result);
  });

  // GET /genres - convenience endpoint to inspect the current genre/artist data.
  router.get('/genres', (_req, res) => {
    res.json(service.listGenres());
  });

  return router;
}
