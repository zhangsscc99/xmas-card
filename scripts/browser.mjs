import { chromium } from 'playwright';
import { existsSync } from 'node:fs';

// Local file modules and fonts only. The source trees stay read-only.
export async function openBrowser() {
  const options = { args: ['--allow-file-access-from-files'] };
  if (process.env.CHROME_PATH) options.executablePath = process.env.CHROME_PATH;
  else if (existsSync('/Applications/Google Chrome.app')) options.channel = 'chrome';
  return chromium.launch(options);
}

export function entry(project, query = '') {
  return new URL('../' + project + '/index.html' + query, import.meta.url).href;
}
