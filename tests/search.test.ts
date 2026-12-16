import { beforeEach, describe, expect, it } from 'vitest';
import type { PeopleSearchService } from '../src/domain/peopleSearchService.js';
import { freshService } from './helpers.js';

describe('search() - examples from the assignment', () => {
  let service: PeopleSearchService;
  beforeEach(async () => {
    service = await freshService();
  });

  it("search('ed')", () => {
    expect(service.search('ed')).toEqual([
      { name: 'Eddy Verde', score: 6, matches: ['name', 'artists'] },
      { name: 'Greta Heissenberger', score: 3, matches: ['movies', 'artists'] },
      { name: 'Jason Leo', score: 2, matches: ['artists'] },
      { name: 'Doug Akridge', score: 2, matches: ['artists'] },
    ]);
  });

  it("search('the')", () => {
    expect(service.search('the')).toEqual([
      { name: 'Jason Leo', score: 3, matches: ['movies', 'artists'] },
      { name: 'Eddy Verde', score: 1, matches: ['movies'] },
      { name: 'Greta Heissenberger', score: 1, matches: ['movies'] },
      { name: 'Justin Coker', score: 1, matches: ['movies'] },
    ]);
  });

  it("search('beethoven') is empty before Beethoven is added", () => {
    expect(service.search('beethoven')).toEqual([]);
  });

  it("addMusicArtist('Classical','Beethoven') then search('beethoven')", () => {
    service.addMusicArtist('Classical', 'Beethoven');
    expect(service.search('beethoven')).toEqual([{ name: 'Bonnie Wang', score: 2, matches: ['artists'] }]);
  });
});

describe('search() - matching rules', () => {
  let service: PeopleSearchService;
  beforeEach(async () => {
    service = await freshService();
  });

  it('is case-insensitive', () => {
    expect(service.search('ED')).toEqual(service.search('ed'));
    expect(service.search('ThE')).toEqual(service.search('the'));
  });

  it('matches substrings anywhere, e.g. "nni" matches "Bonnie Wang"', () => {
    expect(service.search('nni')).toEqual([{ name: 'Bonnie Wang', score: 4, matches: ['name'] }]);
  });

  it('counts a property at most once even if several values match', () => {
    // "The Departed" and "The Godfather" both contain "the", but movies adds 1 point only.
    const greta = service.search('the').find((r) => r.name === 'Greta Heissenberger');
    expect(greta).toEqual({ name: 'Greta Heissenberger', score: 1, matches: ['movies'] });
  });

  it('counts a genre property once when several of the genres match', () => {
    // Not in the data, but "o" is in both Rock and Country for Eddy; still 1 point for genres.
    const eddy = service.search('o').find((r) => r.name === 'Eddy Verde');
    expect(eddy?.matches).toContain('genres');
    expect(eddy?.score).toBe(
      (eddy!.matches.includes('name') ? 4 : 0) +
        (eddy!.matches.includes('genres') ? 1 : 0) +
        (eddy!.matches.includes('movies') ? 1 : 0) +
        (eddy!.matches.includes('location') ? 1 : 0) +
        (eddy!.matches.includes('artists') ? 2 : 0),
    );
  });

  it('matches genres and reports the "genres" key', () => {
    const results = service.search('classical');
    expect(results).toEqual([{ name: 'Bonnie Wang', score: 1, matches: ['genres'] }]);
  });

  it('matches locations and reports the "location" key', () => {
    expect(service.search('maryland')).toEqual([{ name: 'Bonnie Wang', score: 1, matches: ['location'] }]);
  });

  it('lists matches in the order name, genres, movies, location, artists', () => {
    // "a" appears in most fields; check every result follows the fixed order.
    const order = ['name', 'genres', 'movies', 'location', 'artists'];
    for (const result of service.search('a')) {
      const positions = result.matches.map((m) => order.indexOf(m));
      expect(positions).toEqual([...positions].sort((x, y) => x - y));
    }
  });

  it('treats special characters literally', () => {
    expect(service.search('M*A*S*H')).toEqual([{ name: 'Greta Heissenberger', score: 1, matches: ['movies'] }]);
    expect(service.search('*')).toEqual([{ name: 'Greta Heissenberger', score: 1, matches: ['movies'] }]);
    expect(service.search('ac/dc').map((r) => r.name)).toEqual([
      'Eddy Verde',
      'Greta Heissenberger',
      'Jason Leo',
      'Doug Akridge',
    ]);
    expect(service.search('romeo + juliet')).toEqual([{ name: 'Doug Akridge', score: 1, matches: ['movies'] }]);
    expect(service.search('lilo & stitch')).toEqual([{ name: 'Bonnie Wang', score: 1, matches: ['movies'] }]);
    expect(service.search('washington, d.c.')).toEqual([{ name: 'Doug Akridge', score: 1, matches: ['location'] }]);
  });

  it('does not treat regex characters as patterns', () => {
    expect(service.search('.*')).toEqual([]);
    expect(service.search('E.dy')).toEqual([]);
  });

  it('returns [] for an empty or whitespace-only query', () => {
    expect(service.search('')).toEqual([]);
    expect(service.search('   ')).toEqual([]);
  });

  it('ignores leading and trailing whitespace in the query', () => {
    expect(service.search('  ed  ')).toEqual(service.search('ed'));
  });

  it('returns [] when nothing matches', () => {
    expect(service.search('zzzz')).toEqual([]);
  });

  it('sorts by score descending and keeps dataset order for ties', () => {
    const results = service.search('a');
    for (let i = 1; i < results.length; i++) {
      expect(results[i - 1]!.score).toBeGreaterThanOrEqual(results[i]!.score);
    }
    // Jason Leo and Doug Akridge both score 2 for "ed"; Jason comes first in the dataset.
    const tied = service.search('ed').filter((r) => r.score === 2).map((r) => r.name);
    expect(tied).toEqual(['Jason Leo', 'Doug Akridge']);
  });
});

describe('addMusicArtist()', () => {
  let service: PeopleSearchService;
  beforeEach(async () => {
    service = await freshService();
  });

  const classical = () => service.listGenres().find((g) => g.genre === 'Classical')?.artists;

  it('adds a new artist to an existing genre', () => {
    const result = service.addMusicArtist('Classical', 'Beethoven');
    expect(result).toEqual({ genre: 'Classical', artist: 'Beethoven', added: true, genreCreated: false });
    expect(classical()).toEqual(['Mozart', 'Bach', 'Chopin', 'Beethoven']);
  });

  it('does not add duplicates, ignoring case and surrounding whitespace', () => {
    service.addMusicArtist('Classical', 'Beethoven');
    expect(service.addMusicArtist('classical', ' beethoven ').added).toBe(false);
    expect(service.addMusicArtist('CLASSICAL', 'BEETHOVEN').added).toBe(false);
    expect(classical()).toEqual(['Mozart', 'Bach', 'Chopin', 'Beethoven']);
  });

  it('treats existing artists as duplicates', () => {
    expect(service.addMusicArtist('Rock', 'ac/dc')).toEqual({
      genre: 'Rock',
      artist: 'ac/dc',
      added: false,
      genreCreated: false,
    });
  });

  it('matches the genre case-insensitively instead of creating a second genre', () => {
    service.addMusicArtist('classical', 'Beethoven');
    expect(service.listGenres().map((g) => g.genre)).toEqual(['Rock', 'Country', 'Classical', 'Jazz', 'Ska', 'Blues']);
    expect(service.search('beethoven')).toEqual([{ name: 'Bonnie Wang', score: 2, matches: ['artists'] }]);
  });

  it('creates an unknown genre and uses it once a person lists it', () => {
    const result = service.addMusicArtist('Metal', 'Metallica');
    expect(result).toEqual({ genre: 'Metal', artist: 'Metallica', added: true, genreCreated: true });
    // No person lists Metal, so nobody matches yet.
    expect(service.search('metallica')).toEqual([]);
  });

  it('only affects people whose genres include the target genre', () => {
    service.addMusicArtist('Blues', 'Beethoven');
    expect(service.search('beethoven')).toEqual([{ name: 'Doug Akridge', score: 2, matches: ['artists'] }]);
  });

  it('rejects empty genre or artist', () => {
    expect(() => service.addMusicArtist('', 'Beethoven')).toThrow(TypeError);
    expect(() => service.addMusicArtist('Classical', '   ')).toThrow(TypeError);
  });
});
