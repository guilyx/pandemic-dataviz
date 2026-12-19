import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `--mode preview` produces one self-contained HTML file (dist-preview/index.html).
// The default build is the GitHub Pages site, served from /pandemic-dataviz/.
export default defineConfig(({ mode }) =>
  mode === 'preview'
    ? { base: './', plugins: [viteSingleFile()], build: { outDir: 'dist-preview' } }
    : { base: process.env.BASE_PATH ?? '/pandemic-dataviz/' },
);
