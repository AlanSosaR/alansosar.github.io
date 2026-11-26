const TARGET = 'http://140.238.65.234:8080';
const DEFAULT_API_KEY = '429683C4C977415CAAFCCE10F7D57E11';

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, apikey');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const parsed = new URL(req.url || '/', 'http://localhost');
  let rawPath = req.query?.path || parsed.searchParams.get('path') || '';
  if (!rawPath) {
    rawPath = parsed.pathname.replace(/^\/api\/wa-proxy\/?/, '');
  }
  parsed.searchParams.delete('path');

  let extraFromPath = '';
  const nestedQ = rawPath.indexOf('?');
  if (nestedQ !== -1) {
    extraFromPath = rawPath.slice(nestedQ + 1);
    rawPath = rawPath.slice(0, nestedQ);
  }

  const qsParts = [];
  const remainingQs = parsed.searchParams.toString();
  if (remainingQs) qsParts.push(remainingQs);
  if (extraFromPath) qsParts.push(extraFromPath);

  const cleanPath = String(rawPath).replace(/^\/+/, '');
  const targetUrl = `${TARGET}/${cleanPath}${qsParts.length ? '?' + qsParts.join('&') : ''}`;

  const headers = {
    apikey: req.headers['apikey'] || process.env.EVOLUTION_API_KEY || DEFAULT_API_KEY
  };
  if (req.headers['content-type']) headers['Content-Type'] = req.headers['content-type'];

  const fetchOptions = { method: req.method, headers };

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    const body = await new Promise((resolve) => {
      let data = '';
      req.on('data', chunk => data += chunk);
      req.on('end', () => resolve(data));
    });
    if (body) fetchOptions.body = body;
  }

  try {
    const response = await fetch(targetUrl, fetchOptions);
    const data = await response.text();
    res.statusCode = response.status;
    response.headers.forEach((value, key) => {
      if (!['content-encoding', 'transfer-encoding', 'content-length'].includes(key.toLowerCase()))
        res.setHeader(key, value);
    });
    res.end(data);
  } catch (err) {
    res.statusCode = 502;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: err.message }));
  }
};
