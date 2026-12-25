import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  return {
    plugins: [react(), tailwindcss()],
    server: {
      port: 5173,
      strictPort: true,
      // The API is reached through the same origin, so the session cookie stays first-party.
      proxy: { '/api': env.API_PROXY_TARGET || 'http://localhost:5000' },
    },
  };
});
