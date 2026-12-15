const { chromium } = require("@playwright/test");
const path = require("node:path");
const fs = require("node:fs");

const [input, output, widthArg] = process.argv.slice(2);
const width = Number(widthArg) || 1400;
const dataUrl = "data:image/png;base64," + fs.readFileSync(input).toString("base64");

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  });
  const page = await browser.newPage({
    viewport: { width: Math.min(width, 2400), height: 1000 },
    deviceScaleFactor: 1,
  });
  await page.setContent(`<body style="margin:0;background:#fff"><img src="${dataUrl}" style="display:block;width:${width}px"></body>`);
  await page.waitForTimeout(300);
  await page.screenshot({ path: output, fullPage: true });
  await browser.close();
  console.log(JSON.stringify({ output }));
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
