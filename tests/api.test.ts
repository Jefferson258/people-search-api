import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { createApp } from '../src/app.js';
import { freshService } from './helpers.js';

describe('HTTP API', () => {
  let app: Express;
  beforeEach(async () => {
    app = createApp(await freshService());
  });

  describe('GET /search', () => {
    it("returns the assignment's result for q=ed", async () => {
      const res = await request(app).get('/search').query({ q: 'ed' });
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/application\/json/);
      expect(res.body).toEqual([
        { name: 'Eddy Verde', score: 6, matches: ['name', 'artists'] },
        { name: 'Greta Heissenberger', score: 3, matches: ['movies', 'artists'] },
        { name: 'Jason Leo', score: 2, matches: ['artists'] },
        { name: 'Doug Akridge', score: 2, matches: ['artists'] },
      ]);
    });

    it("returns the assignment's result for q=the", async () => {
      const res = await request(app).get('/search?q=the');
      expect(res.status).toBe(200);
      expect(res.body).toEqual([
        { name: 'Jason Leo', score: 3, matches: ['movies', 'artists'] },
        { name: 'Eddy Verde', score: 1, matches: ['movies'] },
        { name: 'Greta Heissenberger', score: 1, matches: ['movies'] },
        { name: 'Justin Coker', score: 1, matches: ['movies'] },
      ]);
    });

    it('returns [] for q=beethoven before the artist is added', async () => {
      const res = await request(app).get('/search?q=beethoven');
      expect(res.status).toBe(200);
      expect(res.body).toEqual([]);
    });

    it('returns [] for an empty q', async () => {
      const res = await request(app).get('/search?q=');
      expect(res.status).toBe(200);
      expect(res.body).toEqual([]);
    });

    it('decodes URL-encoded queries with special characters', async () => {
      const res = await request(app).get('/search?q=M*A*S*H');
      expect(res.body).toEqual([{ name: 'Greta Heissenberger', score: 1, matches: ['movies'] }]);
      const acdc = await request(app).get('/search').query({ q: 'AC/DC' });
      expect(acdc.body).toHaveLength(4);
      const plus = await request(app).get('/search').query({ q: 'Romeo + Juliet' });
      expect(plus.body).toEqual([{ name: 'Doug Akridge', score: 1, matches: ['movies'] }]);
    });

    it('returns 400 when q is missing', async () => {
      const res = await request(app).get('/search');
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('returns 400 when q is repeated', async () => {
      const res = await request(app).get('/search?q=a&q=b');
      expect(res.status).toBe(400);
    });

    it('returns 400 when q is too long', async () => {
      const res = await request(app).get('/search').query({ q: 'x'.repeat(201) });
      expect(res.status).toBe(400);
    });
  });

  describe('POST /genres/:genre/artists', () => {
    it('adds an artist, returns 201, and changes later searches', async () => {
      const add = await request(app).post('/genres/Classical/artists').send({ artist: 'Beethoven' });
      expect(add.status).toBe(201);
      expect(add.body).toEqual({ genre: 'Classical', artist: 'Beethoven', added: true, genreCreated: false });

      const res = await request(app).get('/search?q=beethoven');
      expect(res.body).toEqual([{ name: 'Bonnie Wang', score: 2, matches: ['artists'] }]);
    });

    it('returns 200 when the artist is already in the genre', async () => {
      await request(app).post('/genres/Classical/artists').send({ artist: 'Beethoven' });
      const again = await request(app).post('/genres/classical/artists').send({ artist: 'beethoven' });
      expect(again.status).toBe(200);
      expect(again.body).toEqual({ genre: 'Classical', artist: 'beethoven', added: false, genreCreated: false });
    });

    it('creates an unknown genre', async () => {
      const res = await request(app).post('/genres/Metal/artists').send({ artist: 'Metallica' });
      expect(res.status).toBe(201);
      expect(res.body.genreCreated).toBe(true);
    });

    it('supports URL-encoded genre names', async () => {
      const res = await request(app).post('/genres/Hip%20Hop/artists').send({ artist: 'Someone' });
      expect(res.status).toBe(201);
      expect(res.body.genre).toBe('Hip Hop');
    });

    it.each([
      ['missing artist', {}],
      ['non-string artist', { artist: 42 }],
      ['blank artist', { artist: '   ' }],
      ['array body', ['Beethoven']],
    ])('returns 400 for %s', async (_label, body) => {
      const res = await request(app).post('/genres/Classical/artists').send(body);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('returns 400 for a blank genre', async () => {
      const res = await request(app).post('/genres/%20/artists').send({ artist: 'Beethoven' });
      expect(res.status).toBe(400);
    });

    it('returns 400 for malformed JSON', async () => {
      const res = await request(app)
        .post('/genres/Classical/artists')
        .set('Content-Type', 'application/json')
        .send('{ "artist": ');
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('INVALID_JSON');
    });
  });

  describe('other routes', () => {
    it('GET /genres lists genres and artists', async () => {
      const res = await request(app).get('/genres');
      expect(res.status).toBe(200);
      expect(res.body).toContainEqual({ genre: 'Rock', artists: ['Led Zeppelin', 'AC/DC', 'Rolling Stones'] });
    });

    it('GET /health returns ok', async () => {
      const res = await request(app).get('/health');
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ status: 'ok' });
    });

    it('GET /openapi.yaml serves the spec', async () => {
      const res = await request(app).get('/openapi.yaml');
      expect(res.status).toBe(200);
      expect(res.text).toContain('openapi: 3.0.3');
    });

    it('returns a JSON 404 for unknown routes', async () => {
      const res = await request(app).get('/nope');
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    });
  });
});
