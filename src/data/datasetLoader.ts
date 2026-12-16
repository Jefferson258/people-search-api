import { readFile } from 'node:fs/promises';
import { parseDataset } from './datasetParser.js';
import type { Dataset } from '../domain/types.js';

export async function loadDataset(filePath: string): Promise<Dataset> {
  const raw = await readFile(filePath, 'utf8');
  return parseDataset(raw);
}
