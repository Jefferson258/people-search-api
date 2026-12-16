import { describe, expect, it } from 'vitest';
import { loadDataset } from '../src/data/datasetLoader.js';
import { DatasetParseError, parseDataset, splitList } from '../src/data/datasetParser.js';
import { datasetPath } from './helpers.js';

describe('splitList', () => {
  it('splits on semicolons and trims whitespace', () => {
    expect(splitList('Avatar; The Good, the Bad and the Ugly')).toEqual(['Avatar', 'The Good, the Bad and the Ugly']);
  });

  it('drops the empty entry from a trailing semicolon', () => {
    expect(splitList('Rock; Ska;')).toEqual(['Rock', 'Ska']);
  });

  it('keeps commas, slashes, asterisks and plus signs inside values', () => {
    expect(splitList('M*A*S*H')).toEqual(['M*A*S*H']);
    expect(splitList('Romeo + Juliet')).toEqual(['Romeo + Juliet']);
    expect(splitList('Washington, D.C.')).toEqual(['Washington, D.C.']);
  });
});

describe('parseDataset', () => {
  it('parses all six people from the provided dataset', async () => {
    const { people } = await loadDataset(datasetPath);
    expect(people.map((p) => p.name)).toEqual([
      'Eddy Verde',
      'Bonnie Wang',
      'Greta Heissenberger',
      'Justin Coker',
      'Jason Leo',
      'Doug Akridge',
    ]);
  });

  it('parses genres, movies and location for a person', async () => {
    const { people } = await loadDataset(datasetPath);
    expect(people[0]).toEqual({
      name: 'Eddy Verde',
      genres: ['Rock', 'Country'],
      movies: ['Avatar', 'The Good, the Bad and the Ugly'],
      location: 'Florida',
    });
    expect(people.find((p) => p.name === 'Doug Akridge')?.location).toBe('Washington, D.C.');
  });

  it('handles the trailing semicolon in "Rock; Ska;"', async () => {
    const { people } = await loadDataset(datasetPath);
    expect(people.find((p) => p.name === 'Jason Leo')?.genres).toEqual(['Rock', 'Ska']);
  });

  it('parses the music artists section', async () => {
    const { artistsByGenre } = await loadDataset(datasetPath);
    expect([...artistsByGenre.keys()]).toEqual(['Rock', 'Country', 'Classical', 'Jazz', 'Ska', 'Blues']);
    expect(artistsByGenre.get('Rock')).toEqual(['Led Zeppelin', 'AC/DC', 'Rolling Stones']);
    expect(artistsByGenre.get('Classical')).toEqual(['Mozart', 'Bach', 'Chopin']);
    expect(artistsByGenre.get('Ska')).toEqual(['Sublime', 'Reel Big Fish', 'The Mighty Mighty Bosstones']);
  });

  it('handles CRLF line endings and a missing blank line between people', () => {
    const raw = [
      'PEOPLE',
      '-----',
      'Name: A Person',
      'Music Genre: Rock',
      'Movies: Heat',
      'Location: Ohio',
      'Name: B Person',
      'Music Genre: Jazz',
      'Movies: Alien',
      'Location: Iowa',
      '',
      'MUSIC ARTISTS',
      '-----',
      'Rock:',
      'AC/DC',
    ].join('\r\n');
    const { people, artistsByGenre } = parseDataset(raw);
    expect(people.map((p) => p.name)).toEqual(['A Person', 'B Person']);
    expect(artistsByGenre.get('Rock')).toEqual(['AC/DC']);
  });

  it('rejects text that is not a dataset', () => {
    expect(() => parseDataset('hello world')).toThrow(DatasetParseError);
  });

  it('rejects unknown fields in the PEOPLE section', () => {
    const raw = 'PEOPLE\n-----\nName: A\nNickname: B\n\nMUSIC ARTISTS\n-----\n';
    expect(() => parseDataset(raw)).toThrow(/Unknown field/);
  });
});
