import { defineConfig } from 'vite';

// GitHub Pages 的網址是 https://yaze01112.github.io/kaohsiung-night-flight/，
// 打包（與 vite preview）時資源路徑要帶上 repo 名稱；本機 npm run dev 仍在根目錄。
const PAGES_BASE = '/kaohsiung-night-flight/';

export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? PAGES_BASE : '/',
  server: { port: 5191, strictPort: true },
  preview: { port: 5192, strictPort: true },
  build: { chunkSizeWarningLimit: 900 },
}));
