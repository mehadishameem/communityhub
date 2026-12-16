import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { QueryClient } from '@tanstack/react-query'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister'
import './index.css'
import './i18n'
import { routes } from './router'
import { SessionProvider } from './lib/session'
import { DEMO } from './api/client'
import { SlowServerNotice } from './components/common'

async function start() {
  // Demo mode (VITE_DEMO=1): the sample data runs in the browser instead of the real API.
  if (DEMO) {
    const { worker } = await import('./mocks/browser')
    await worker.start({ onUnhandledFrame: 'bypass', quiet: true })
  }

  // Pages open instantly from the last copy kept on this device, then refresh in the background.
  const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, gcTime: 24 * 3600_000, retry: 1 } } })
  const persister = createSyncStoragePersister({ storage: window.localStorage, key: 'communityhub-cache-v1', throttleTime: 2000 })
  const router = createBrowserRouter(routes)

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <PersistQueryClientProvider client={queryClient} persistOptions={{ persister, maxAge: 24 * 3600_000, buster: DEMO ? 'demo' : 'live-2' }}>
        <SessionProvider>
          <SlowServerNotice />
          <RouterProvider router={router} />
        </SessionProvider>
      </PersistQueryClientProvider>
    </StrictMode>,
  )
}

start()
