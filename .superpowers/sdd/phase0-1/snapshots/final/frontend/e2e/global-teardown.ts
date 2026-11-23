import fs from 'node:fs'

export default function globalTeardown() {
  const dir = process.env.ROOMBUILDER_E2E_DATA_DIR
  if (dir) fs.rmSync(dir, { recursive: true, force: true })
}
