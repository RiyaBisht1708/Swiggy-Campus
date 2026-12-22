import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { createMcpHandler } from './server/mcp.mjs'

// Stop the tools from searching parent folders (e.g. your home folder) for config files,
// which fails with EPERM when the editor is not allowed to read them.
export default defineConfig(({ mode }) => {
  const serverEnv = { ...loadEnv(mode, process.cwd(), ''), ...process.env }
  return {
    plugins: [
      react({
        babel: {
          babelrc: false,
          configFile: false,
          browserslistConfigFile: false,
        },
      }),
      tailwind(),
      {
        name: 'swiggy-mcp-api',
        configureServer(server) {
          const geocodingKeyPresent = Boolean(serverEnv.GOOGLE_MAPS_GEOCODING_API_KEY?.trim())
          console.info(`[swiggy-mcp] Google Geocoding key configured: ${geocodingKeyPresent ? 'yes' : 'no'}`)
          const mcpHandler = createMcpHandler(serverEnv)
          server.middlewares.use(async (req, res, next) => {
            if (!req.url?.startsWith('/api/mcp')) return next()
            const handled = await mcpHandler(req, res)
            if (!handled) {
              res.statusCode = 404
              res.end('Not found')
            }
          })
        },
      },
    ],
    css: { postcss: {} },
    server: {
      fs: { allow: ['.'] },
      middlewareMode: false,
    },
  }
})
