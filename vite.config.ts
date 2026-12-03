import { defineConfig } from 'vite'
import path from 'path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [
    // React (JSX, fast refresh) and Tailwind CSS (the utility classes used by
    // every page and component).
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      // Alias @ to the src directory
      '@': path.resolve(__dirname, './src'),
      // Business rules and types shared with the server
      '@shared': path.resolve(__dirname, './shared'),
    },
  },

  // In development the API server runs separately (npm run dev starts both).
  server: {
    proxy: {
      '/api': 'http://localhost:3001',
    },
  },

  // File types to support raw imports. Never add .css, .tsx, or .ts files to this.
  assetsInclude: ['**/*.svg', '**/*.csv', '**/*.jpeg', '**/*.jpg'],
})
