import { resolve } from 'node:path';
import preact from '@preact/preset-vite';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  plugins: [preact()],
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
    rollupOptions: {
      input: {
        index: resolve(import.meta.dirname, 'index.html'),
        bench: resolve(import.meta.dirname, 'bench.html'),
        hands: resolve(import.meta.dirname, 'hands.html'),
        numbers: resolve(import.meta.dirname, 'numbers.html'),
        practice: resolve(import.meta.dirname, 'practice.html'),
        testset: resolve(import.meta.dirname, 'testset.html'),
        proof: resolve(import.meta.dirname, 'proof.html'),
        notfound: resolve(import.meta.dirname, '404.html'),
      },
    },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    pool: 'threads',
    maxWorkers: 2,
    testTimeout: 60000,
  },
} as import('vite').UserConfig);
