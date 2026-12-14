// The live envelope is an HTML/CSS/SVG animation, not a Canvas export.
// Freeze the original transitions at fixed times and pack transparent frames.
import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { PNG } from 'pngjs';
import { openBrowser, entry } from './browser.mjs';
import { PALETTES, NAMES, HANDWRITE_FONTS } from '../douyin/card-data.js';

const out = new URL('../douyin/envelopes/', import.meta.url);
await mkdir(out, { recursive: true });
const browser = await openBrowser();
const width = 422, height = 418;
try {
  const page = await browser.newPage({ viewport: { width, height } });
  for (const { id } of PALETTES) {
    await page.goto(entry('web', '?n=A&m=Joy&f=longcang&s=1&c=' + id));
    await page.waitForSelector('#envelope-card');
    await page.addStyleTag({ content: `
      html,body {background: transparent}
      body * {visibility: hidden}
      #envelope-card, #envelope-card * {visibility: visible; animation: none}
      #envelope-card {position:fixed; left:48px; top:128px; pointer-events:none}
      #envelope-recipient {visibility:hidden}
    ` });
    await page.evaluate(() => {
      const el = document.querySelector('#envelope-card');
      el.getBoundingClientRect();
      el.classList.add('is-opening');
      el.getAnimations({subtree:true}).forEach(a => {a.pause(); a.currentTime=0;});
    });
    const sheet = new PNG({width: width*3, height: height*3});
    for (let i = 0; i < 9; i++) {
      await page.evaluate(ms => {
        const el = document.querySelector('#envelope-card');
        el.getAnimations({subtree:true}).forEach(a => a.currentTime=ms);
      }, i * 80);
      const frame = PNG.sync.read(await page.screenshot({omitBackground:true}));
      PNG.bitblt(frame, sheet, 0, 0, width, height, i%3*width, Math.floor(i/3)*height);
    }
    await writeFile(new URL(id+'.png', out), await sharp(PNG.sync.write(sheet)).png({palette:true, dither:0, effort:7}).toBuffer());
  }
  // Extract the name layer in the same coordinate system, including original typography.
  const names = new PNG({width: width*HANDWRITE_FONTS.length, height: 64*NAMES.length});
  for (const [col, font] of HANDWRITE_FONTS.entries()) {
    await page.goto(entry('web', '?n=A&m=Joy&s=1&c=rose&f='+font.id));
    await page.waitForSelector('body[data-font-ready=true] #envelope-recipient');
    await page.addStyleTag({content:`
      html,body {background: transparent}
      body *,body *::before,body *::after {visibility:hidden; animation:none!important}
      #envelope-card {position:fixed;left:48px;top:128px;pointer-events:none}
      #envelope-recipient {visibility:visible}
    `});
    for (const [row, name] of NAMES.entries()) {
      await page.locator('#envelope-recipient').evaluate((e, value) => e.textContent=value, name.label);
      const frame = PNG.sync.read(await page.screenshot({omitBackground:true}));
      PNG.bitblt(frame,names,0,304,width,64,col*width,row*64);
    }
  }
  await writeFile(new URL('names.png',out), PNG.sync.write(names));
} finally {
  await browser.close();
}
