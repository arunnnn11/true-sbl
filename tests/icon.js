const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const p = await b.newPage({ viewport: { width: 512, height: 512 } });
  await p.goto('file://' + __dirname + '/../icon.svg');
  await p.screenshot({ path: __dirname + '/../icon-512.png', omitBackground: true });
  await b.close();
})();
