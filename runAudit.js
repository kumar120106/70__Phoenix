// server/src/runAudit.js
import puppeteer from "puppeteer";
import axeCore from "axe-core";

export async function runAudit(targetUrl) {
  let browser;
  try {
    browser = await puppeteer.launch({
      headless: true,
      args: ["--no-sandbox", "--disable-setuid-sandbox"],
    });

    const page = await browser.newPage();
    await page.goto(targetUrl, { waitUntil: "networkidle2", timeout: 60000 });

    const results = {
      url: targetUrl,
      timestamp: new Date().toISOString(),
      security: [],
      performance: [],
      seo: [],
      accessibility: [],
      summary: {},
    };

    // SECURITY CHECKS
    const headers = await page.evaluate(() => {
      const headers = {};
      document.querySelectorAll("meta[http-equiv]").forEach((meta) => {
        headers[meta.getAttribute("http-equiv")] = meta.getAttribute("content");
      });
      return headers;
    });

    if (!headers["Content-Security-Policy"]) {
      results.security.push({
        issue: "Missing Content Security Policy (CSP)",
        recommendation: "Add a Content Security Policy header to prevent XSS attacks.",
      });
    }

    const forms = await page.$$eval("form", (forms) =>
      forms.map((f) => f.getAttribute("action") || "")
    );
    if (forms.some((action) => action.startsWith("http://"))) {
      results.security.push({
        issue: "Insecure form action",
        recommendation: "Use HTTPS for all form submissions.",
      });
    }

    // PERFORMANCE CHECKS
    const perfTiming = JSON.parse(
      await page.evaluate(() => JSON.stringify(window.performance.timing))
    );

    const loadTime = perfTiming.loadEventEnd - perfTiming.navigationStart;
    if (loadTime > 3000) {
      results.performance.push({
        issue: `Slow load time: ${loadTime} ms`,
        recommendation: "Optimize images, enable caching, and use a CDN.",
      });
    }

    const imagesWithoutAlt = await page.$$eval("img:not([alt])", (imgs) => imgs.length);
    if (imagesWithoutAlt > 0) {
      results.performance.push({
        issue: `${imagesWithoutAlt} images missing alt attributes`,
        recommendation: "Add descriptive alt attributes to all images.",
      });
    }

    // SEO CHECKS
    const seoData = await page.evaluate(() => ({
      title: document.title,
      metaDescription: document.querySelector("meta[name='description']")?.getAttribute("content"),
      h1: document.querySelector("h1")?.innerText,
    }));

    if (!seoData.title || seoData.title.length < 10) {
      results.seo.push({
        issue: "Weak or missing title tag",
        recommendation: "Add a descriptive and keyword-rich title.",
      });
    }
    if (!seoData.metaDescription) {
      results.seo.push({
        issue: "Missing meta description",
        recommendation: "Add a meta description to improve search engine visibility.",
      });
    }
    if (!seoData.h1) {
      results.seo.push({
        issue: "Missing H1 tag",
        recommendation: "Include a main heading (H1) to structure your content.",
      });
    }

    // ACCESSIBILITY CHECKS (using axe-core)
    await page.addScriptTag({ content: axeCore.source });
    const accessibilityReport = await page.evaluate(async () => {
      return await axe.run();
    });

    accessibilityReport.violations.forEach((violation) => {
      results.accessibility.push({
        issue: violation.help,
        recommendation: violation.helpUrl,
      });
    });

    // SUMMARY
    results.summary = {
      securityScore: Math.max(0, 100 - results.security.length * 10),
      performanceScore: Math.max(0, 100 - results.performance.length * 10),
      seoScore: Math.max(0, 100 - results.seo.length * 10),
      accessibilityScore: Math.max(0, 100 - results.accessibility.length * 5),
    };

    return results;
  } catch (err) {
    console.error("Audit error:", err);
    return { error: `Failed to audit ${targetUrl}: ${err.message}` };
  } finally {
    if (browser) await browser.close();
  }
}
