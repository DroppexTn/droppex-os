import { defineConfig } from 'orval';

// Client de l'API généré depuis openapi.json (DAT §13, §17) : `pnpm generate`.
// openapi.json est exporté par `pnpm --filter @droppex/api openapi:export` ; ne pas l'écrire à la main.
export default defineConfig({
  api: {
    input: { target: './openapi.json' },
    output: {
      mode: 'tags-split',
      target: './src/generated/endpoints',
      schemas: './src/generated/model',
      client: 'react-query',
      httpClient: 'fetch',
      clean: true,
      override: {
        mutator: { path: './src/http/custom-fetch.ts', name: 'customFetch' },
        fetch: { includeHttpResponseReturnType: false },
        // Listes en pages numérotées (décision n° 96) : le hook simple `use…List` suffit
      },
    },
  },
  apiZod: {
    input: { target: './openapi.json' },
    output: {
      mode: 'tags-split',
      target: './src/generated/zod',
      client: 'zod',
      fileExtension: '.zod.ts',
      clean: true,
    },
  },
});
