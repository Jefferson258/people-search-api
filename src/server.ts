import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { loadDataset } from './data/datasetLoader.js';
import { PeopleSearchService } from './domain/peopleSearchService.js';

async function main(): Promise<void> {
  const config = loadConfig();
  const dataset = await loadDataset(config.datasetPath);
  const service = new PeopleSearchService(dataset);
  const app = createApp(service);

  const server = app.listen(config.port, () => {
    console.log(
      `People search API listening on http://localhost:${config.port} ` +
        `(${dataset.people.length} people, ${dataset.artistsByGenre.size} genres)`,
    );
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}, shutting down`);
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('Failed to start server:', err instanceof Error ? err.message : err);
  process.exit(1);
});
