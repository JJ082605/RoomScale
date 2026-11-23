import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { defineConfig } from '@playwright/test'

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'roombuilder-e2e-'))

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  workers: 1,
  use: { baseURL: 'http://localhost:5173', trace: 'retain-on-failure' },
  webServer: {
    // Windows: use ..\venv\Scripts\python instead.
    command: '../venv/bin/python ../scripts/dev.py',
    url: 'http://localhost:5173',
    reuseExistingServer: false,
    timeout: 60_000,
    env: { ...(process.env as Record<string, string>), ROOMBUILDER_DATA_DIR: dataDir },
  },
})
