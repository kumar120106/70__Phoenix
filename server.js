import express from 'express';
import cors from 'cors';
import { z } from 'zod';
import { runAudit } from './src/runAudit.js';


const app = express();
const PORT = process.env.PORT || 4000;
const ALLOW_ORIGIN = process.env.FRONTEND_ORIGIN || '*';


app.use(cors({ origin: ALLOW_ORIGIN }));
app.use(express.json({ limit: '1mb' }));


const bodySchema = z.object({
url: z.string().min(1)
});


const normalizeUrl = (u) => {
try {
if (!/^https?:\/\//i.test(u)) return `https://${u}`;
return u;
} catch {
return u;
}
};


app.post('/audit', async (req, res) => {
  try {
    // Extract and sanitize input
    const rawUrl = req.body.url?.trim();
    if (!rawUrl) {
      return res.status(400).json({ error: 'No URL provided' });
    }

    // Normalize URL (adds https:// if missing, removes trailing slashes, etc.)
    const url = normalizeUrl(rawUrl, { forceHttps: false });

    // Validate protocol
    try {
      const u = new URL(url);
      if (!['http:', 'https:'].includes(u.protocol)) {
        return res.status(400).json({ error: 'Only http/https URLs are allowed' });
      }
    } catch {
      return res.status(400).json({ error: 'Malformed URL' });
    }

    // Run the audit
    const report = await runAudit(url);

    // Return JSON response
    res.json(report);
  } catch (err) {
    console.error('Audit error:', err);
    res.status(500).json({
      error: 'Audit failed',
      detail: err.message,
    });
  }
});

app.get('/health', (_req, res) => res.json({ ok: true }));


app.listen(PORT, () => {
console.log(`\nAudit backend running on http://localhost:${PORT}`);
});