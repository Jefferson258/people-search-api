import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';
import { datasetPath } from './helpers.js';

describe('loadConfig', () => {
  it('defaults to port 3000 and the bundled dataset', () => {
    const config = loadConfig({});
    expect(config.port).toBe(3000);
    expect(config.datasetPath).toBe(datasetPath);
  });

  it('reads PORT and DATASET_PATH from the environment', () => {
    const config = loadConfig({ PORT: '8080', DATASET_PATH: '/tmp/other.txt' });
    expect(config.port).toBe(8080);
    expect(config.datasetPath).toBe('/tmp/other.txt');
  });

  it('resolves relative DATASET_PATH values from the project root', () => {
    expect(loadConfig({ DATASET_PATH: 'data/other.txt' }).datasetPath).toBe(
      path.join(path.dirname(datasetPath), 'other.txt'),
    );
  });

  it('rejects an invalid PORT', () => {
    expect(() => loadConfig({ PORT: 'abc' })).toThrow(/Invalid PORT/);
    expect(() => loadConfig({ PORT: '70000' })).toThrow(/Invalid PORT/);
  });
});
