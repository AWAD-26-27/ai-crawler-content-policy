import { createSite, loopback } from './site.mjs';

const mode = process.env.SITE_MODE ?? 'C';
const port = Number(process.env.PORT ?? 3210);
if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Invalid PORT');

const server = createSite({ mode, runId: process.env.RUN_ID });
server.listen(port, loopback, () => {
  console.error(`Seminar E2 · ${mode} · http://${loopback}:${server.address().port}`);
});
