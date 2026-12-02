import { defineConfig } from 'astro/config';
export default defineConfig({
  site: 'https://islamelsadiq.github.io',
  base: '/AuscoRadiology',
  trailingSlash: 'always',
  build: { inlineStylesheets: 'auto' },
});
