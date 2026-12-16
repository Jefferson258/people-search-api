import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface Config {
  port: number;
  datasetPath: string;
}

// The project root is one level above src/ when running from source and one
// level above dist/src/ after a build, so the dataset resolves the same way
// in both cases.
const here = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(here, here.includes(`${path.sep}dist${path.sep}`) ? '../..' : '..');

function parsePort(value: string | undefined): number {
  if (value === undefined || value.trim() === '') return 3000;
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT "${value}": expected an integer between 1 and 65535`);
  }
  return port;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const dataset = env.DATASET_PATH?.trim() || 'data/dataset.txt';
  return {
    port: parsePort(env.PORT),
    datasetPath: path.isAbsolute(dataset) ? dataset : path.join(projectRoot, dataset),
  };
}
