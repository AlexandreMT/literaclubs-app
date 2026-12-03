import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const src = fileURLToPath(new URL('./src', import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': src,
      // `server-only` throws outside a React Server Component; tests import server modules directly.
      'server-only': fileURLToPath(new URL('./src/test/server-only.mock.ts', import.meta.url)),
    },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/__tests__/unit/**/*.test.{ts,tsx}'],
    setupFiles: ['src/test/setup.ts'],
  },
});
