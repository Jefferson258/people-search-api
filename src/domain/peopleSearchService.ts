import { findGenreKey } from '../data/datasetParser.js';
import type {
  AddMusicArtistResult,
  ArtistsByGenre,
  Dataset,
  MatchProperty,
  Person,
  SearchResult,
} from './types.js';

/** Points awarded when a property contains the query. Each property counts at most once. */
export const SCORES: Record<MatchProperty, number> = {
  name: 4,
  genres: 1,
  movies: 1,
  location: 1,
  artists: 2,
};

/** Order in which properties are checked and listed in `matches`. */
const PROPERTY_ORDER: MatchProperty[] = ['name', 'genres', 'movies', 'location', 'artists'];

const normalize = (value: string) => value.trim().toLowerCase();

const contains = (haystack: string, needle: string) => haystack.toLowerCase().includes(needle);

const anyContains = (values: string[], needle: string) => values.some((v) => contains(v, needle));

/**
 * Holds the in-memory dataset and implements search() and addMusicArtist().
 * The HTTP layer is a thin wrapper around this class.
 */
export class PeopleSearchService {
  private readonly people: Person[];
  private readonly artistsByGenre: ArtistsByGenre;

  constructor(dataset: Dataset) {
    this.people = dataset.people;
    this.artistsByGenre = dataset.artistsByGenre;
  }

  /**
   * Scores every person against the query and returns those with a score > 0,
   * sorted by score (descending), preserving dataset order on ties.
   *
   * Matching is a case-insensitive substring check. The query is trimmed first;
   * an empty or whitespace-only query returns no results, because every string
   * contains the empty string and would otherwise match everybody.
   */
  search(query: string): SearchResult[] {
    const needle = normalize(query);
    if (needle === '') return [];

    const results: SearchResult[] = [];
    for (const person of this.people) {
      const result = this.scorePerson(person, needle);
      if (result.score > 0) results.push(result);
    }

    // Ties keep the order people appear in the dataset. Array.prototype.sort is
    // stable, so sorting by score alone preserves that order. See the README for
    // why this is used instead of a secondary sort by name.
    results.sort((a, b) => b.score - a.score);
    return results;
  }

  /**
   * Adds an artist to a genre. Genre and artist comparisons ignore case and
   * surrounding whitespace, so adding " beethoven " to "classical" when
   * Classical already lists Beethoven is a no-op. If the genre does not exist
   * it is created; it only affects search once a person lists that genre.
   */
  addMusicArtist(genre: string, artist: string): AddMusicArtistResult {
    const genreName = genre.trim();
    const artistName = artist.trim();
    if (genreName === '' || artistName === '') {
      throw new TypeError('genre and artist must be non-empty strings');
    }

    let key = findGenreKey(this.artistsByGenre, genreName);
    const genreCreated = key === undefined;
    if (key === undefined) {
      key = genreName;
      this.artistsByGenre.set(key, []);
    }

    const artists = this.artistsByGenre.get(key)!;
    const exists = artists.some((a) => a.toLowerCase() === artistName.toLowerCase());
    if (!exists) artists.push(artistName);

    return { genre: key, artist: artistName, added: !exists, genreCreated };
  }

  /** Returns the artists associated with a person through their genres, without duplicates. */
  artistsFor(person: Person): string[] {
    const seen = new Set<string>();
    const artists: string[] = [];
    for (const genre of person.genres) {
      const key = findGenreKey(this.artistsByGenre, genre);
      if (key === undefined) continue;
      for (const artist of this.artistsByGenre.get(key)!) {
        const lower = artist.toLowerCase();
        if (!seen.has(lower)) {
          seen.add(lower);
          artists.push(artist);
        }
      }
    }
    return artists;
  }

  /** Read-only snapshot, used by the genres endpoint. */
  listGenres(): Array<{ genre: string; artists: string[] }> {
    return [...this.artistsByGenre.entries()].map(([genre, artists]) => ({ genre, artists: [...artists] }));
  }

  private scorePerson(person: Person, needle: string): SearchResult {
    const matched: Record<MatchProperty, boolean> = {
      name: contains(person.name, needle),
      genres: anyContains(person.genres, needle),
      movies: anyContains(person.movies, needle),
      location: contains(person.location, needle),
      artists: anyContains(this.artistsFor(person), needle),
    };

    const matches = PROPERTY_ORDER.filter((property) => matched[property]);
    const score = matches.reduce((total, property) => total + SCORES[property], 0);
    return { name: person.name, score, matches };
  }
}

