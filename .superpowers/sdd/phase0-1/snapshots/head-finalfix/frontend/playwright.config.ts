import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { defineConfig } from '@playwright/test'

// Config is loaded more than once (main + workers); create the temp dir only the first time.
const dataDir = (process.env.ROOMBUILDER_E2E_DATA_DIR ??= fs.mkdtempSync(path.join(os.tmpdir(), 'roombuilder-e2e-')))
const python = process.platform === 'win32' ? '..\\venv\\Scripts\\python' : '../venv/bin/python'

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  workers: 1,
  globalTeardown: './e2e/global-teardown.ts',
  use: { baseURL: 'http://localhost:5173', trace: 'retain-on-failure' },
  webServer: {
    command: `${python} ../scripts/dev.py`,
    url: 'http://localhost:5173',
    reuseExistingServer: false,
    timeout: 60_000,
    env: { ...(process.env as Record<string, string>), ROOMBUILDER_DATA_DIR: dataDir },
  },
})
