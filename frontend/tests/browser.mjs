import { strict as assert } from 'node:assert'
import { chromium } from 'playwright-core'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const errors = []
try {
  const page = await browser.newPage({ baseURL: 'http://localhost:5173', reducedMotion: 'reduce' })
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  const press = (name) =>
    page
      .getByRole('button', { name, exact: typeof name === 'string' })
      .first()
      .click()
  const see = (text) => page.getByText(text, { exact: false }).first().waitFor({ state: 'visible' })
  const role = async (label) => {
    await press('Switch demo role')
    await page.getByRole('dialog').getByRole('button', { name: label }).click()
  }
  for (const width of [360, 390, 430, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const path of [
      '/',
      '/explore',
      '/campus',
      '/pass',
      '/bids',
      '/drops',
      '/chefs',
      '/kitchen/12',
      '/reverse',
      '/orders',
      '/profile',
    ]) {
      await page.goto(path)
      await page.locator('main h1').first().waitFor()
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth),
        width,
        path + ' overflow at ' + width,
      )
    }
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page
    .getByRole('textbox', { name: /Search for food/ })
    .fill('I want homemade Bengali chicken curry under ₹120.')
  await press('Find food')
  await press('Match offers')
  await see('Review · ₹117 total')
  await page.locator('.demand').first().click()
  await press('Join request')
  await role(/Partner · Restaurant/)
  await press('Make offer')
  await press('Submit offer')
  await role(/^Student$/)
  await see('₹97 per student')
  await press('Select offer')
  await page.getByRole('radio', { name: /FoodPass/ }).check()
  await press('Confirm & pay ₹8')
  await see('Awaiting confirmation')
  await page.reload()
  await see('Awaiting confirmation')
  await role(/Partner · Restaurant/)
  await press('Accept order')
  await press('Start preparing')
  await press('Mark ready')
  await role(/^Student$/)
  await press('Simulate · Out for delivery')
  await press('Simulate · Arrived at campus')
  await page.getByRole('img', { name: 'Individual pickup QR code' }).waitFor()
  await press('Simulate scan & collect')
  await see('Net savings ₹66')
  await press('5 stars')
  await press('Submit review')
  await see('Your review')
  await role(/Campus Operations/)
  await see('1 demo checkouts')
  await press('Switch demo role')
  await page.getByRole('dialog').getByRole('button', { name: 'Reset Demo' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Reset Demo' }).click()
  await see('12 meal credits')
  assert.deepEqual(errors, [])
  console.log('Responsive layouts and connected demo passed in Chrome.')
} finally {
  await browser.close()
}
