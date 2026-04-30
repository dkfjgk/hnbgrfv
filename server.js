import http from 'node:http';

const PORT = Number(process.env.PORT || 10000);
const TARGET = process.env.TARGET_ORIGIN; // example: https://xray.example.com:2096
const RELAY_PATH = process.env.RELAY_PATH || '/yourpath';

if (!TARGET) {
  console.error('Missing required env var: TARGET_ORIGIN');
  process.exit(1);
}

let targetUrl;
try {
  targetUrl = new URL(TARGET);
} catch (err) {
  console.error('TARGET_ORIGIN must be a valid URL, for example https://xray.example.com:2096');
  process.exit(1);
}

const server = http.createServer(async (req, res) => {
  try {
    const requestUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

    if (requestUrl.pathname === '/' && req.method === 'GET') {
      res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('ok');
      return;
    }

    if (requestUrl.pathname !== RELAY_PATH) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('not found');
      return;
    }

    const upstream = new URL(targetUrl.toString());
    upstream.pathname = RELAY_PATH;
    upstream.search = requestUrl.search;

    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers)) {
      if (!value) continue;
      if (['host', 'connection', 'content-length', 'transfer-encoding'].includes(key.toLowerCase())) continue;
      headers.set(key, Array.isArray(value) ? value.join(', ') : value);
    }
    headers.set('host', targetUrl.host);

    const init = {
      method: req.method,
      headers,
      redirect: 'manual',
      // Node fetch requires duplex for streaming request bodies.
      duplex: 'half'
    };

    if (!['GET', 'HEAD'].includes(req.method || '')) {
      init.body = req;
    }

    const upstreamResponse = await fetch(upstream, init);

    const responseHeaders = {};
    upstreamResponse.headers.forEach((value, key) => {
      if (!['content-encoding', 'transfer-encoding', 'connection'].includes(key.toLowerCase())) {
        responseHeaders[key] = value;
      }
    });

    res.writeHead(upstreamResponse.status, responseHeaders);

    if (!upstreamResponse.body) {
      res.end();
      return;
    }

    const reader = upstreamResponse.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!res.write(Buffer.from(value))) {
        await new Promise(resolve => res.once('drain', resolve));
      }
    }
    res.end();
  } catch (error) {
    console.error(error);
    if (!res.headersSent) {
      res.writeHead(502, { 'content-type': 'text/plain; charset=utf-8' });
    }
    res.end('bad gateway');
  }
});

server.requestTimeout = 0;
server.headersTimeout = 0;
server.keepAliveTimeout = 65000;

server.listen(PORT, '0.0.0.0', () => {
  console.log(`XHTTP relay listening on 0.0.0.0:${PORT}`);
  console.log(`Forwarding ${RELAY_PATH} -> ${targetUrl.origin}${RELAY_PATH}`);
});
