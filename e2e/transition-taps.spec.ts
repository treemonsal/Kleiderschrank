import { expect, test } from './fixtures'

test('Tippen und Leisten bleiben während der Seitenanimation frei', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Profil', exact: true }).click()
  // Long enough to act safely in the middle of the slide.
  await page.addStyleTag({
    content:
      '::view-transition-old(*), ::view-transition-new(*) { animation-duration: 4s !important }',
  })
  const centre = async (name: string) => {
    const box = await page
      .getByRole('button', { name, exact: true })
      .boundingBox()
    return [box!.x + box!.width / 2, box!.y + box!.height / 2] as const
  }
  const home = await centre('Home')
  const back = await centre('Journal')
  await page.touchscreen.tap(...back)
  await expect(page.locator('main[data-view="journal"]')).toBeAttached()
  await page.waitForTimeout(300)
  const running = await page.evaluate(
    () =>
      document
        .getAnimations()
        .filter((animation) =>
          (animation.effect as KeyframeEffect).pseudoElement?.includes(
            'view-transition',
          ),
        ).length,
  )
  expect(running).toBeGreaterThan(0)
  // Header and tab bar are live, not a picture the page slides over.
  const live = await page.evaluate(
    ([x, y]) => !!document.elementFromPoint(x, y)?.closest('.bottom-nav'),
    home,
  )
  expect(live).toBe(true)
  await page.touchscreen.tap(...home)
  await expect(page.locator('main[data-view="home"]')).toBeAttached({
    timeout: 1500,
  })
})
