import { defineConfig } from 'vite';

const BUILT_AT = new Date().toISOString();

export default defineConfig({
  base: './',
  define: { __BUILT_AT__: JSON.stringify(BUILT_AT) },
  // version.txt: this build's time, so a game left open in the background can tell a newer one has been deployed.
  plugins: [{ name: 'version', apply: 'build', generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.txt', source: BUILT_AT }); } }],
});
