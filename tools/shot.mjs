// Screenshots and scripted play in headless Chromium.
// In a script: import {open} from '<repo>/tools/shot.mjs'; const {page, close} = await open(url, 'phone')
// Needs playwright-core once: npm i --prefix /tmp/pw playwright-core@1.66.1
import {createRequire} from 'module';
const {chromium} = createRequire('/tmp/pw/package.json')('playwright-core');
const SIZE = {
  phone: {viewport: {width: 393, height: 659}, deviceScaleFactor: 3, isMobile: true, hasTouch: true}, // iPhone in Safari, bars showing
  keyboard: {viewport: {width: 393, height: 360}, deviceScaleFactor: 3, isMobile: true, hasTouch: true}, // what the iOS keyboard leaves visible
  small: {viewport: {width: 375, height: 548}, deviceScaleFactor: 2, isMobile: true, hasTouch: true},
  ipad: {viewport: {width: 820, height: 1106}, deviceScaleFactor: 2, isMobile: true, hasTouch: true},
  laptop: {viewport: {width: 1440, height: 800}, deviceScaleFactor: 1},
};
export async function open(url, size = 'phone') {
  const browser = await chromium.launch({executablePath: '/usr/bin/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
  const page = await (await browser.newContext(SIZE[size])).newPage();
  page.on('console', m => m.type() === 'error' && console.log('CONSOLE', m.text()));
  page.on('pageerror', e => console.log('PAGEERROR', e.message));
  await page.goto(url, {waitUntil: 'networkidle'});
  return {page, close: () => browser.close()};
}
