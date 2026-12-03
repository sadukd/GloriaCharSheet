import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

declare const process: { env: Record<string, string | undefined> };

export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/react-dom/') || id.includes('/node_modules/react/')) return 'vendor-react';
          if (id.includes('/node_modules/react-router/')) return 'vendor-router';
          if (id.includes('/node_modules/zod/')) return 'vendor-validation';
          if (id.includes('/node_modules/zustand/')) return 'vendor-state';
        },
      },
    },
  },
  test: { setupFiles: ['./src/test/setup.ts'] },
});
