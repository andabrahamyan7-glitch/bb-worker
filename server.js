import express from 'express';
import { chromium } from 'playwright';

const app = express();
app.use(express.json());

app.post('/run', async (req, res) => {
  const {
    connectUrl,
    url,
    containerSelector = '#earn-table-working-area',
    selectors = ['#task0 .div-center', '#task1 .div-center', '#task0', '#task1'],
    buttonText = 'Get +'
  } = req.body;

  if (!connectUrl) {
    return res.status(400).json({ success: false, error: 'connectUrl is required' });
  }

  let browser;
  try {
    browser = await chromium.connectOverCDP(connectUrl);
    const context = browser.contexts()[0] || (await browser.newContext());
    const page = context.pages()[0] || (await context.newPage());

    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForSelector(containerSelector, { timeout: 15000 });

    const popupPromise = context.waitForEvent('page', { timeout: 8000 }).catch(() => null);

    let clicked = false;
    let clickedMethod = 'not_found';

    for (const sel of selectors) {
      if (!sel) continue;
      const loc = page.locator(sel).first();
      if (await loc.count()) {
        await loc.click();
        clicked = true;
        clickedMethod = sel;
        break;
      }
    }

    if (!clicked && buttonText) {
      const loc = page
        .locator(
          `${containerSelector} :text-is("${buttonText}"), ${containerSelector} :has-text("${buttonText}")`
        )
        .first();
      if (await loc.count()) {
        await loc.click();
        clicked = true;
        clickedMethod = 'buttonText';
      }
    }

    const popup = await popupPromise;
    let popupUrl = null;
    if (popup) {
      await popup.waitForLoadState('domcontentloaded').catch(() => {});
      popupUrl = popup.url();
    }

    res.json({
      success: clicked,
      clickedMethod,
      mainUrl: page.url(),
      openedTabUrl: popupUrl
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  } finally {
    await browser?.close().catch(() => {});
  }
});

const port = process.env.PORT || 3001;
app.listen(port, () => console.log(`Worker listening on ${port}`));
