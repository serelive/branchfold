import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';

export default defineConfig({
  // Disposable browser and extension profiles can exhaust the OS watch limit.
  server: { watch: { ignored: ['**/.tools/**'] } },
  build: { license: { fileName: 'third-party-licenses.md' } },
  plugins: [{
    name: 'pdf-font-license',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'NotoSansSC-LICENSE.txt',
        source: readFileSync('node_modules/@expo-google-fonts/noto-sans-sc/LICENSE_FONT') });
    },
  }],
});
