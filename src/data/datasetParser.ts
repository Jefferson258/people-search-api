import type { ArtistsByGenre, Dataset, Person } from '../domain/types.js';

const PEOPLE_HEADER = 'PEOPLE';
const ARTISTS_HEADER = 'MUSIC ARTISTS';

const PERSON_FIELDS = {
  name: 'name',
  'music genre': 'genres',
  movies: 'movies',
  location: 'location',
} as const;

type PersonField = (typeof PERSON_FIELDS)[keyof typeof PERSON_FIELDS];

export class DatasetParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DatasetParseError';
  }
}

/** Splits "Rock; Ska;" on ';', trims each part and drops empty parts. */
export function splitList(value: string): string[] {
  return value
    .split(';')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

function isSeparator(line: string): boolean {
  return /^-{3,}$/.test(line);
}

/**
 * Parses the raw dataset text into typed data.
 *
 * The file has two sections, "PEOPLE" and "MUSIC ARTISTS", each followed by a
 * dashed separator line. People are blocks of "Field: value" lines separated by
 * blank lines; multi-valued fields use ';' as the delimiter. The artists
 * section lists each genre as "Genre:" followed by one artist per line.
 *
 * Parsing fails fast with a DatasetParseError if the structure is not what we
 * expect, so a bad data file is caught at startup instead of producing
 * silently wrong search results.
 */
export function parseDataset(raw: string): Dataset {
  const lines = raw.replace(/^\uFEFF/, '').split(/\r?\n/);

  const peopleHeader = lines.findIndex((l) => l.trim().toUpperCase() === PEOPLE_HEADER);
  const artistsHeader = lines.findIndex((l) => l.trim().toUpperCase() === ARTISTS_HEADER);

  if (peopleHeader === -1 || artistsHeader === -1 || artistsHeader < peopleHeader) {
    throw new DatasetParseError('Dataset must contain a PEOPLE section followed by a MUSIC ARTISTS section');
  }

  const people = parsePeople(lines.slice(peopleHeader + 1, artistsHeader));
  const artistsByGenre = parseArtists(lines.slice(artistsHeader + 1));
  return { people, artistsByGenre };
}

function parsePeople(lines: string[]): Person[] {
  const people: Person[] = [];
  let current: Partial<Record<PersonField, string>> = {};

  const flush = () => {
    if (Object.keys(current).length === 0) return;
    if (current.name === undefined || current.name === '') {
      throw new DatasetParseError('Found a person block without a Name');
    }
    people.push({
      name: current.name,
      genres: splitList(current.genres ?? ''),
      movies: splitList(current.movies ?? ''),
      location: current.location ?? '',
    });
    current = {};
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line === '') {
      flush();
      continue;
    }
    if (isSeparator(line)) continue;

    const colon = line.indexOf(':');
    if (colon === -1) {
      throw new DatasetParseError(`Expected "Field: value" in PEOPLE section, got "${line}"`);
    }
    const label = line.slice(0, colon).trim().toLowerCase();
    const field = (PERSON_FIELDS as Record<string, PersonField | undefined>)[label];
    if (field === undefined) {
      throw new DatasetParseError(`Unknown field "${line.slice(0, colon).trim()}" in PEOPLE section`);
    }
    if (current[field] !== undefined) {
      // A repeated field means a blank line between two people was missing.
      flush();
    }
    current[field] = line.slice(colon + 1).trim();
  }
  flush();

  return people;
}

function parseArtists(lines: string[]): ArtistsByGenre {
  const artistsByGenre: ArtistsByGenre = new Map();
  let currentGenre: string | undefined;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line === '' || isSeparator(line)) continue;

    if (line.endsWith(':')) {
      const genre = line.slice(0, -1).trim();
      if (genre === '') {
        throw new DatasetParseError('Found an empty genre name in MUSIC ARTISTS section');
      }
      currentGenre = findGenreKey(artistsByGenre, genre) ?? genre;
      if (!artistsByGenre.has(currentGenre)) artistsByGenre.set(currentGenre, []);
      continue;
    }

    if (currentGenre === undefined) {
      throw new DatasetParseError(`Artist "${line}" appears before any genre in MUSIC ARTISTS section`);
    }
    const artists = artistsByGenre.get(currentGenre)!;
    if (!artists.some((a) => a.toLowerCase() === line.toLowerCase())) {
      artists.push(line);
    }
  }

  return artistsByGenre;
}

export function findGenreKey(artistsByGenre: ArtistsByGenre, genre: string): string | undefined {
  const target = genre.trim().toLowerCase();
  for (const key of artistsByGenre.keys()) {
    if (key.toLowerCase() === target) return key;
  }
  return undefined;
}
