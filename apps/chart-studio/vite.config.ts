import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

const fromHere = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: [
      // Use the libraries' sources, not their published builds, so local changes apply immediately.
      { find: /^@mito-forms\/core$/, replacement: fromHere('../../libs/core/src/index.ts') },
      { find: /^@mito-forms\/shadcn$/, replacement: fromHere('../../libs/shadcn/src/index.tsx') },
      // The adapter's entry imports its own stylesheet. Point that import at the app stylesheet
      // (which itself imports the adapter's) so Tailwind is built once, with both source trees.
      { find: /^\.\/globals\.css$/, replacement: fromHere('./src/index.css') },
    ],
    dedupe: ['react', 'react-dom'],
  },
  server: { port: 5183 },
});
