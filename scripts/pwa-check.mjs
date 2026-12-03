import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const dist = path.resolve('dist');
const htmlPath = path.join(dist, 'index.html');
const workerPath = path.join(dist, 'sw.js');
const manifestPath = path.join(dist, 'manifest.webmanifest');
const errors = [];

for (const file of [htmlPath, workerPath, manifestPath, path.join(dist, 'icon.svg')]) {
  if (!fs.existsSync(file)) errors.push(`Build artifact is missing: ${path.relative(dist, file)}`);
}

if (fs.existsSync(htmlPath)) {
  const html = fs.readFileSync(htmlPath, 'utf8');
  const urls = [...html.matchAll(/(?:src|href)="([^\"]+)"/g)].map((match) => match[1]);
  for (const assetUrl of urls) {
    if (/^(?:https?:|data:|#)/.test(assetUrl)) continue;
    const url = new URL(assetUrl, 'https://pages.invalid/');
    const marker = '/assets/';
    const assetIndex = url.pathname.lastIndexOf(marker);
    const relativeAsset =
      assetIndex >= 0 ? `assets/${url.pathname.slice(assetIndex + marker.length)}` : path.basename(url.pathname);
    if (!fs.existsSync(path.join(dist, relativeAsset))) errors.push(`HTML asset is missing: ${assetUrl}`);
  }
  if (!html.includes('rel="manifest"')) errors.push('index.html does not link a manifest.');
}

if (fs.existsSync(manifestPath)) {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (manifest.scope !== './' || manifest.start_url !== './#/library')
    errors.push('Manifest scope/start_url must be base-relative and open the local character library.');
}

if (fs.existsSync(workerPath)) {
  const worker = fs.readFileSync(workerPath, 'utf8');
  if (!worker.includes("new URL('./', self.location.href)"))
    errors.push('Service worker base is not derived from its deployed path.');
  if (!worker.includes('cache.addAll([...appShell.slice(1), ...assets])'))
    errors.push('Service worker does not precache the built app shell and assets.');
}

if (fs.existsSync(htmlPath) && fs.existsSync(workerPath)) {
  const html = fs.readFileSync(htmlPath, 'utf8');
  const firstAsset = [...html.matchAll(/(?:src|href)="([^\"]*\/assets\/[^\"]+)"/g)][0]?.[1];
  if (!firstAsset) {
    errors.push('Could not determine the deployed base path from the built HTML.');
  } else {
    const origin = 'https://pages.invalid';
    const assetUrl = new URL(firstAsset, `${origin}/`);
    const basePath = assetUrl.pathname.slice(0, assetUrl.pathname.lastIndexOf('/assets/') + 1);
    const baseUrl = new URL(basePath, origin);
    const workerUrl = new URL('sw.js', baseUrl);
    const entries = new Map();
    let online = true;
    const responseFor = (url) => {
      if (!online) throw new Error('simulated offline');
      const requestUrl = new URL(url);
      if (requestUrl.origin !== origin || !requestUrl.pathname.startsWith(basePath))
        return new Response('outside built app', { status: 404 });
      const relativePath = requestUrl.pathname.slice(basePath.length);
      const filePath = path.join(dist, relativePath || 'index.html');
      if (!fs.existsSync(filePath)) return new Response('missing built file', { status: 404 });
      return new Response(fs.readFileSync(filePath));
    };
    const normalizeKey = (request) => new URL(typeof request === 'string' ? request : request.url).href;
    const cache = {
      async put(request, response) {
        entries.set(normalizeKey(request), response.clone());
      },
      async addAll(requests) {
        for (const request of requests) {
          const response = await responseFor(request);
          if (!response.ok) throw new Error(`Precache failed: ${request}`);
          await this.put(request, response);
        }
      },
      async match(request) {
        return entries.get(normalizeKey(request))?.clone();
      },
    };
    const listeners = new Map();
    const self = {
      location: workerUrl,
      clients: { claim: async () => {} },
      addEventListener(type, listener) {
        listeners.set(type, listener);
      },
      skipWaiting: async () => {},
    };
    const caches = {
      open: async () => cache,
      keys: async () => ['gloria-app-v1'],
      delete: async () => true,
      match: async (request) => cache.match(request),
    };
    const context = vm.createContext({
      URL,
      Response,
      caches,
      fetch: async (request) => responseFor(request),
      self,
    });
    try {
      vm.runInContext(fs.readFileSync(workerPath, 'utf8'), context, { filename: workerPath });
      const pendingInstall = [];
      listeners.get('install')({ waitUntil: (promise) => pendingInstall.push(promise) });
      await Promise.all(pendingInstall);
      const cachedAssetCount = entries.size;
      if (cachedAssetCount < 4)
        throw new Error(`Expected app shell and assets to be cached, found ${cachedAssetCount}.`);

      online = false;
      let navigationResponse;
      listeners.get('fetch')({
        request: { url: baseUrl.href, method: 'GET', mode: 'navigate' },
        respondWith: (promise) => {
          navigationResponse = promise;
        },
      });
      const offlinePage = await navigationResponse;
      if (!offlinePage?.ok || !(await offlinePage.text()).includes('<div id="root"></div>'))
        throw new Error('Cached app shell was not served for an offline navigation.');

      const cachedAssetUrl = [...entries.keys()].find((url) => url.includes('/assets/'));
      let assetResponse;
      listeners.get('fetch')({
        request: { url: cachedAssetUrl, method: 'GET', mode: 'no-cors' },
        respondWith: (promise) => {
          assetResponse = promise;
        },
      });
      if (!(await assetResponse)?.ok) throw new Error('A precached asset was not available offline.');
    } catch (error) {
      errors.push(
        `Service worker offline runtime check failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}

if (errors.length) {
  console.error(`PWA artifact check failed (${errors.length}):\n${errors.map((error) => `- ${error}`).join('\n')}`);
  process.exitCode = 1;
} else {
  console.log(
    'PWA artifact and simulated offline runtime checks passed (index, manifest, service worker, icon, assets and cached navigation).',
  );
}
