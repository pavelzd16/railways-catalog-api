const { test } = require('node:test');
const assert = require('node:assert/strict');
process.env.DOTENV_CONFIG_QUIET = 'true';
process.env.SITE_URL = 'https://catalog.example';
const { SeoService } = require('../dist/src/seo/seo.service');
const { engineeringPaths } = require('../dist/src/seo/engineering-paths');
const { getSiteUrl, productPath, escapeXml } = require('../dist/src/seo/site-url');

test('URL paths support products with and without a subcategory', () => {
  assert.equal(productPath({ category: { slug: 'rails' }, subcategory: null, slug: 'rail-50' }), '/catalog/rails/product/rail-50');
  assert.equal(productPath({ category: { slug: 'rails' }, subcategory: { slug: 'new' }, slug: 'рельс' }), '/catalog/rails/new/product/%D1%80%D0%B5%D0%BB%D1%8C%D1%81');
  assert.equal(escapeXml('a&b<"\'>'), 'a&amp;b&lt;&quot;&apos;&gt;');
});
test('site origin comes from configuration and refuses paths or credentials', () => {
  assert.equal(getSiteUrl(), 'https://catalog.example');
  for (const value of ['https://host/path', 'https://user:pass@host', 'file:///tmp', 'https://host/?secret=1']) {
    process.env.SITE_URL = value;
    assert.throws(getSiteUrl);
  }
  process.env.SITE_URL = 'https://catalog.example';
});
test('sitemap includes database products and services with real update dates, excluding private pages', async () => {
  const updatedAt = new Date('2026-03-01T12:30:00Z');
  const seo = new SeoService({
    product: { findMany: async () => [{ slug: 'rail', category: { slug: 'rails' }, subcategory: null, updatedAt }] },
    service: { findMany: async () => [{ slug: 'cutting', updatedAt }] },
    article: { findMany: async () => [] }, normDocument: { findMany: async () => [] },
    category: { findMany: async () => [{ slug: 'rails&more', subcategories: [] }] },
  });
  const xml = await seo.sitemap();
  assert.match(xml, /https:\/\/catalog\.example\/catalog\/rails\/product\/rail/);
  assert.match(xml, /https:\/\/catalog\.example\/services\/cutting/);
  assert.match(xml, /2026-03-01T12:30:00.000Z/);
  assert.ok(xml.includes('<loc>https://catalog.example/calculator</loc>'), 'страница калькулятора должна быть в карте сайта');
  assert.ok(xml.includes('<loc>https://catalog.example/faq</loc>'), 'страница «Частые вопросы» должна быть в карте сайта');
  assert.ok(!xml.includes('/admin') && !xml.includes('/cart'));
  assert.ok(xml.includes('<loc>https://catalog.example/faq</loc></url>'));
  assert.match(seo.robots(), /Sitemap: https:\/\/catalog\.example\/sitemap.xml/);
});
test('robots allows public crawling for all named AI bots and blocks private paths', () => {
  const robots = new SeoService({}).robots();
  const bots = ['GPTBot', 'OAI-SearchBot', 'ClaudeBot', 'PerplexityBot', 'YandexGPTBot', 'Google-Extended'];
  const group = robots.split('\n\n').find((block) => block.startsWith('User-agent: GPTBot\n'));
  assert.deepEqual(group?.split('\n'), [...bots.map((bot) => `User-agent: ${bot}`), 'Allow: /', 'Disallow: /admin', 'Disallow: /cart']);
  assert.ok(robots.startsWith('User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /cart\n'));
  assert.ok(robots.endsWith('\n\nSitemap: https://catalog.example/sitemap.xml\n'));
});
test('sitemap lists the catalog tree on static addresses, as the site canonical', async () => {
  let query;
  const seo = new SeoService({
    product: { findMany: async () => [] },
    service: { findMany: async () => [] },
    article: { findMany: async () => [] }, normDocument: { findMany: async () => [] },
    category: { findMany: async (args) => { query = args; return [{ slug: 'rails', subcategories: [{ slug: 'r-65' }, { slug: 'узкая' }] }, { slug: 'bolts', subcategories: [] }]; } },
  });
  const xml = await seo.sitemap();
  assert.ok(xml.includes('<loc>https://catalog.example/catalog/rails</loc>'));
  assert.ok(xml.includes('<loc>https://catalog.example/catalog/rails/r-65</loc></url>'), 'a public subcategory without products stays in the sitemap');
  assert.ok(xml.includes('<loc>https://catalog.example/catalog/rails/%D1%83%D0%B7%D0%BA%D0%B0%D1%8F</loc>'));
  assert.ok(xml.includes('<loc>https://catalog.example/catalog/bolts</loc>'));
  assert.ok(!/<loc>[^<]*[?=]/.test(xml), 'в карте нет адресов с параметрами');
  assert.equal(query.select.subcategories.where, undefined);
});
test('engineering URLs are unique, public, unfiltered and retain real timestamps after migration', async () => {
  const slug = 'elastichnye-krepleniya-podkranovyh-relsov';
  const path = '/catalog/' + slug + '/boltovye-prizhimy/product/sinchold-3124-15-42';
  assert.equal(new Set(engineeringPaths).size, engineeringPaths.length);
  for (const url of engineeringPaths) assert.match(url, /^\/(?:atlas|chertezhi|catalog|prays|postavki|proizvodstvo|novosti|services)(?:\/[a-z0-9-]+)*$/);
  const empty = { findMany: async () => [] };
  const seo = new SeoService({
    category: empty, article: empty, normDocument: empty, service: empty,
    product: { findMany: async () => [{ slug: 'sinchold-3124-15-42', category: {slug}, subcategory: {slug:'boltovye-prizhimy'}, updatedAt:new Date('2026-03-01') }] },
  });
  const xml = await seo.sitemap();
  for (const item of ['/chertezhi','/chertezhi/rels-r65','/chertezhi/krepleniya/a120','/atlas',path,
    ...['s20','s24','s30','s31','s33','s41a','s49','uic54'].map(code => '/chertezhi/rels-' + code),
    '/postavki','/prays','/catalog/relsy-r65','/proizvodstvo','/proizvodstvo/bolty-i-shpilki',
    '/novosti','/novosti/gost-34664-2026','/services/podbor-relsa-po-foto']) {
    assert.ok(engineeringPaths.includes(item));
    assert.equal(xml.split(item + '</loc>').length, 2);
  }
  assert.ok(xml.includes(path + '</loc><lastmod>2026-03-01'));
});

test('large catalogs split into valid sitemap chunks', async () => {
  const seo = new SeoService({
    product: { findMany: async () => Array.from({ length: 45001 }, (_, index) => ({ slug: `p-${index}`, category: { slug: 'rails' }, subcategory: null, updatedAt: new Date('2026-01-01') })) },
    service: { findMany: async () => [] },
    article: { findMany: async () => [] }, normDocument: { findMany: async () => [] }, category: { findMany: async () => [] },
  });
  assert.match(await seo.sitemap(), /<sitemapindex/);
  assert.equal(((await seo.sitemap(1)).match(/<url>/g) || []).length, 45000);
  assert.equal(((await seo.sitemap(2)).match(/<url>/g) || []).length, 12 + engineeringPaths.length);
  await assert.rejects(seo.sitemap(3), error => error.getStatus() === 404);
});
test('sitemap dates reflect the relevant entries and are omitted when unknown', async () => {
  const day = (value) => new Date(`2026-09-${value}T10:00:00Z`);
  const seo = new SeoService({
    product: { findMany: async () => [
      { slug: 'r65-new', category: { slug: 'rails' }, subcategory: { slug: 'r-65' }, updatedAt: day(10) },
      { slug: 'r65-old', category: { slug: 'rails' }, subcategory: { slug: 'r-65' }, updatedAt: day('05') },
      { slug: 'r50', category: { slug: 'rails' }, subcategory: { slug: 'r-50' }, updatedAt: day(20) },
      { slug: 'bolt', category: { slug: 'bolts' }, subcategory: null, updatedAt: day(12) },
    ] },
    service: { findMany: async () => [{ slug: 'cutting', updatedAt: day(25) }, { slug: 'welding', updatedAt: day('01') }] },
    article: { findMany: async () => [] }, normDocument: { findMany: async () => [] },
    category: { findMany: async () => [
      { slug: 'rails', subcategories: [{ slug: 'r-50' }, { slug: 'r-65' }] },
      { slug: 'bolts', subcategories: [] },
      { slug: 'empty', subcategories: [] },
    ] },
  });
  const xml = await seo.sitemap();
  const lastmod = (path) => {
    const loc = `<loc>https://catalog.example${path.replaceAll('&', '&amp;')}</loc><lastmod>`;
    const start = xml.indexOf(loc);
    return start < 0 ? undefined : xml.slice(start + loc.length, xml.indexOf('</lastmod>', start));
  };
  assert.equal(lastmod('/catalog/rails'), day(20).toISOString());
  assert.equal(lastmod('/catalog/rails/r-65'), day(10).toISOString());
  assert.equal(lastmod('/catalog/rails/r-50'), day(20).toISOString());
  assert.equal(lastmod('/catalog/bolts'), day(12).toISOString());
  assert.equal(lastmod('/catalog/empty'), undefined);
  assert.equal(lastmod('/catalog'), day(20).toISOString());
  assert.equal(lastmod('/services'), day(25).toISOString());
  for (const path of ['/', '/about', '/contacts', '/delivery', '/calculator', '/faq', '/privacy', '/stati', '/normativ'])
    assert.equal(lastmod(path), undefined, path);
});
test('robots.txt closes the cart and tells Yandex to ignore tracking parameters, keeping category filters', () => {
  const robots = new SeoService({}).robots();
  assert.ok(robots.includes('Disallow: /admin\n'));
  assert.ok(robots.includes('Disallow: /cart\n'));
  assert.ok(robots.includes('Clean-param: utm_source&utm_medium&utm_campaign&utm_content&utm_term&yclid&gclid&ysclid&from\n'));
  assert.ok(robots.includes('Clean-param: search&gost&priceMin&priceMax&condition&stock&sort&limit /catalog\n'));
  assert.ok(!/category|subcategory|page/.test(robots), 'старые адреса разделов должны дойти до 301, страницы — до своего canonical');
  assert.match(robots, /Sitemap: https:\/\/catalog\.example\/sitemap.xml\n$/);
});
test('a category name repeated in two sections gets the date of its own products', async () => {
  const day = (value) => new Date(`2026-09-${value}T10:00:00Z`);
  const seo = new SeoService({
    product: { findMany: async () => [
      { slug: 'a', category: { slug: 'rails' }, subcategory: { slug: 'new' }, updatedAt: day(10) },
      { slug: 'b', category: { slug: 'bolts' }, subcategory: { slug: 'new' }, updatedAt: day(20) },
    ] },
    service: { findMany: async () => [] },
    article: { findMany: async () => [] }, normDocument: { findMany: async () => [] },
    category: { findMany: async () => [{ slug: 'rails', subcategories: [{ slug: 'new' }] }, { slug: 'bolts', subcategories: [{ slug: 'new' }] }] },
  });
  const xml = await seo.sitemap();
  assert.ok(xml.includes(`<loc>https://catalog.example/catalog/rails/new</loc><lastmod>${day(10).toISOString()}</lastmod>`));
  assert.ok(xml.includes(`<loc>https://catalog.example/catalog/bolts/new</loc><lastmod>${day(20).toISOString()}</lastmod>`));
});
test('published articles are listed under /stati with their own lastmod; the section date is the newest article', async () => {
  const updatedAt = new Date('2026-10-20T09:00:00Z');
  let query;
  const seo = new SeoService({
    product: { findMany: async () => [] },
    service: { findMany: async () => [] },
    article: { findMany: async (args) => { query = args; return [{ slug: 'relsy-r65', updatedAt }]; } },
    normDocument: { findMany: async () => [] },
    category: { findMany: async () => [] },
  });
  const xml = await seo.sitemap();
  assert.ok(xml.includes('<loc>https://catalog.example/stati</loc>'));
  assert.ok(xml.includes(`<loc>https://catalog.example/stati/relsy-r65</loc><lastmod>${updatedAt.toISOString()}</lastmod>`));
  assert.ok(xml.includes(`<loc>https://catalog.example/stati</loc><lastmod>${updatedAt.toISOString()}</lastmod>`), '/stati — дата самой свежей статьи');
  assert.equal(query.where.published, true, 'в карту попадают только опубликованные статьи');
});
test('published norm documents are listed under /normativ with their own lastmod; the section date is the newest document', async () => {
  const updatedAt = new Date('2026-10-23T09:00:00Z');
  let query;
  const seo = new SeoService({
    product: { findMany: async () => [] },
    service: { findMany: async () => [] },
    article: { findMany: async () => [] },
    normDocument: { findMany: async (args) => { query = args; return [{ slug: 'gost-4121-96', updatedAt }]; } },
    category: { findMany: async () => [] },
  });
  const xml = await seo.sitemap();
  assert.ok(xml.includes(`<loc>https://catalog.example/normativ</loc><lastmod>${updatedAt.toISOString()}</lastmod>`), '/normativ — дата самого свежего документа');
  assert.ok(xml.includes(`<loc>https://catalog.example/normativ/gost-4121-96</loc><lastmod>${updatedAt.toISOString()}</lastmod>`));
  assert.equal(query.where.published, true, 'в карту попадают только опубликованные документы');
});
