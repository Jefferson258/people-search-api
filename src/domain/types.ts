/** A person record after parsing. Genres, movies and artists are stored as lists. */
export interface Person {
  name: string;
  genres: string[];
  movies: string[];
  location: string;
}

/** Genre name -> list of artists in that genre. Genre lookup is case-insensitive. */
export type ArtistsByGenre = Map<string, string[]>;

export interface Dataset {
  people: Person[];
  artistsByGenre: ArtistsByGenre;
}

/** Property keys that can appear in a result's `matches` list, in output order. */
export type MatchProperty = 'name' | 'genres' | 'movies' | 'location' | 'artists';

export interface SearchResult {
  name: string;
  score: number;
  matches: MatchProperty[];
}

export interface AddMusicArtistResult {
  genre: string;
  artist: string;
  /** false when the artist was already listed for the genre (case-insensitive). */
  added: boolean;
  /** true when the genre did not exist and was created by this call. */
  genreCreated: boolean;
}
