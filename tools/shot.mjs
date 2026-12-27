// Screenshots and scripted play in headless Chromium.
// In a script: import {open} from '<repo>/tools/shot.mjs'; const {page, close} = await open(url, 'phone')
// Needs `npm install` once, and Chromium or Chrome: set CHROME to its path if it is not /usr/bin/chromium.
// BROWSER=webkit uses the engine of Safari instead: `npx playwright-core install webkit` once.
import {chromium, webkit} from 'playwright-core';
const SIZE = {
  phone: {viewport: {width: 393, height: 659}, deviceScaleFactor: 3, isMobile: true, hasTouch: true}, // iPhone in Safari, bars showing
  keyboard: {viewport: {width: 393, height: 360}, deviceScaleFactor: 3, isMobile: true, hasTouch: true}, // what the iOS keyboard leaves visible
  test: {viewport: {width: 393, height: 659}, deviceScaleFactor: 1, isMobile: true, hasTouch: true, reducedMotion: 'reduce'}, // cheap to draw, for the test suite
  small: {viewport: {width: 375, height: 548}, deviceScaleFactor: 2, isMobile: true, hasTouch: true},
  ipad: {viewport: {width: 820, height: 1106}, deviceScaleFactor: 2, isMobile: true, hasTouch: true},
  laptop: {viewport: {width: 1440, height: 800}, deviceScaleFactor: 1},
};
export async function open(url, size = 'phone') {
  const browser = process.env.BROWSER === 'webkit' ? await webkit.launch() : await chromium.launch({executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
  const page = await (await browser.newContext(SIZE[size])).newPage();
  page.setDefaultTimeout(process.env.CI ? 45000 : 10000);   // GitHub's runner is many times slower
  page.on('console', m => m.type() === 'error' && console.log('CONSOLE', m.text()));
  page.on('pageerror', e => console.log('PAGEERROR', e.message));
  await page.goto(url, {waitUntil: 'networkidle'});
  return {page, close: () => browser.close()};
}
