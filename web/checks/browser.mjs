import { existsSync } from 'node:fs'
import { chromium } from 'playwright'
export const local = process.env.HINDCAST_URL || 'http://127.0.0.1:4173/hindcast/'
export const live = 'https://smb17118-ctrl.github.io/hindcast/'
export const routes = ['/', '/evidence', '/method', '/limits', '/about']
export const locations = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
]
export const executablePath = locations.find((x) => x && existsSync(x))
export const launch = () => chromium.launch({ headless: true, executablePath })
export async function settle(page, route) {
  await page.locator('main h1').waitFor({ state: 'visible' })
  if (route === '/')
    await page.locator('.answer[aria-busy=false] .frequency').waitFor({ state: 'visible' })
  if (route === '/evidence') await page.locator('#robustness').waitFor()
  if (route === '/method') await page.locator('.then').waitFor()
  await page.evaluate(async () => {
    await document.fonts.ready
    await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))
  })
}
