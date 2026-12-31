import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const home = 'https://secure-auth.tgoliveira11.tech';
const read = file => readFileSync(new URL('public/' + file, import.meta.url), 'utf8');

test('only the public root is indexed', () => {
  assert.match(read('index.html'), /rel="canonical" href="https:\/\/secure-auth\.tgoliveira11\.tech\/"/);
  assert.deepEqual([...read('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]), [home + '/']);
  assert.ok(read('robots.txt').includes('Sitemap: ' + home + '/sitemap.xml'));
  assert.ok(read('metrics.html').includes('noindex'));
});

test('the analytics frame accepts only a fixed message from the canonical parent', () => {
  for (const origin of [home, 'https://preview.invalid']) {
    let receive;
    const tags = [];
    const parent = {};
    const window = { addEventListener: (_, fn) => { receive = fn; } };
    runInNewContext(read('metrics.js'), {
      window, parent, location: { href: 'https://secure-auth-eight-gold.vercel.app/metrics.html' },
      document: { createElement: () => ({}), head: { append: tag => tags.push(tag) } }
    });
    receive({ source: parent, origin, data: 'public-view' });
    if (origin !== home) {
      assert.equal(tags.length, 0);
      continue;
    }
    assert.equal(tags.length, 1);
    assert.match(tags[0].src, /^https:\/\/www\.googletagmanager\.com\/gtag\/js\?id=G-[A-Z0-9]+$/);
    const config = window.dataLayer.find(args => args[0] === 'config')[2];
    assert.equal(config.page_location, home + '/');
    assert.equal(config.page_referrer, '');
    assert.equal(config.send_page_view, false);
    assert.equal(window.dataLayer.filter(args => args[1] === 'page_view').length, 1);
  }
});
