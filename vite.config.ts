import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  define: { __BUILT_AT__: JSON.stringify(new Date().toISOString()) },
});
