import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadDataset } from '../src/data/datasetLoader.js';
import { PeopleSearchService } from '../src/domain/peopleSearchService.js';

export const datasetPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../data/dataset.txt');

/** A fresh service loaded from the original dataset, so tests don't leak state into each other. */
export async function freshService(): Promise<PeopleSearchService> {
  return new PeopleSearchService(await loadDataset(datasetPath));
}
