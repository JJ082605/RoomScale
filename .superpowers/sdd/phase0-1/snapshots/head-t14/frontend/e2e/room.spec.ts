import { expect, test } from '@playwright/test'

test('draw room, measure, absorb gap, add door, save, reopen', async ({ page }) => {
  page.on('dialog', (d) => (d.type() === 'prompt' ? d.accept('E2E') : d.accept()))
  await page.goto('/')
  await page.getByRole('button', { name: 'New project' }).click()
  await expect(page.getByText('E2E').first()).toBeVisible()

  // wait for the lazy 3D chunk first so a dev-server reload can't wipe unsaved edits
  await expect(page.locator('canvas').first()).toBeVisible()
  await page.getByRole('button', { name: 'Rectangle room' }).click()
  await page.getByLabel('Width', { exact: true }).fill('400')
  await page.getByLabel('Length', { exact: true }).fill('300')
  await page.getByRole('button', { name: 'Create' }).click()

  const measure = async (n: number, cm: string) => {
    await page.getByTestId(`wall-${n}`).click()
    await expect(page.getByRole('heading', { name: `Wall ${n}`, exact: true })).toBeVisible()
    const f = page.getByLabel('Length (tape measure)')
    // typing the value the drawing already has stores nothing, so enter a different one first
    if (parseFloat(cm) === parseFloat(await f.inputValue())) {
      await f.fill('1'); await f.press('Enter')
    }
    await f.fill(cm)
    await f.press('Enter')
    await expect(page.getByTestId(`wall-label-${n}`)).toContainText('M')
  }
  await measure(1, '400')
  await measure(2, '300')
  await measure(3, '400')
  await measure(4, '303.2')

  const banner = page.getByRole('status').filter({ hasText: /walls don't meet|absorbs/ })
  await expect(banner).toContainText('3.2 cm')
  await expect(banner).toContainText("The walls don't meet")

  await page.getByTestId('wall-2').click()
  await page.getByRole('button', { name: 'Use this wall to absorb the gap' }).click()
  await expect(banner).toContainText('Wall 2 absorbs the 3.2 cm gap')

  await page.getByTestId('wall-1').click()
  await page.getByRole('button', { name: 'Add door' }).click()
  await expect(page.locator('[data-testid^="door-"]')).toHaveCount(1)

  // wait for autosave to land on the server
  const id = new URL(page.url()).pathname.split('/').pop()
  await expect
    .poll(async () => {
      const r = await page.request.get(`/api/projects/${id}`)
      return (await r.json()).room?.doors?.length
    })
    .toBe(1)

  await page.reload()
  await expect(page.getByTestId('wall-label-1')).toContainText('400.0 cm')
  await expect(page.getByTestId('wall-label-1')).toContainText('M')
  await expect(page.locator('[data-testid^="door-"]')).toHaveCount(1)
  await expect(page.getByRole('status').filter({ hasText: 'Wall 2 absorbs the 3.2 cm gap' })).toBeVisible()
  await expect(page.locator('canvas').first()).toBeVisible()
})
