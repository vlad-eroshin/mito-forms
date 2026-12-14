import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';
import { agentDevPlugin } from './server/devPlugin';

const fromHere = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig(({ mode }) => {
  // Every variable from .env.local, not only VITE_ ones: these stay on the server.
  const env = loadEnv(mode, fromHere('.'), '');
  return {
  plugins: [react(), tailwindcss(), agentDevPlugin(env, fromHere('./failure-log.jsonl'))],
  resolve: {
    alias: [
      // Use the libraries' sources, not their published builds, so local changes apply immediately.
      { find: /^@mito-forms\/core$/, replacement: fromHere('../../libs/core/src/index.ts') },
      { find: /^@mito-forms\/shadcn$/, replacement: fromHere('../../libs/shadcn/src/index.tsx') },
      { find: /^@mito-forms\/a2ui-catalog$/, replacement: fromHere('../../libs/a2ui-catalog/src/index.ts') },
      // The adapter's entry imports its own stylesheet. Point that import at the app stylesheet
      // (which itself imports the adapter's) so Tailwind is built once, with both source trees.
      { find: /^\.\/globals\.css$/, replacement: fromHere('./src/index.css') },
    ],
    dedupe: ['react', 'react-dom'],
  },
  server: { port: 5183 },
  };
});
