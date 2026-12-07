'use strict';
// Run with: npm test
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const fs = require('fs');
const os = require('os');
const markup = require('../lib/markup');
const { parseApex, MockData } = require('../lib/mockdata');
const { Project } = require('../lib/project');
const { createServer } = require('../lib/server');

const FIXTURE = path.join(__dirname, 'fixture-project');

test('markup parser keeps expressions, entities and void tags', () => {
  const ast = markup.parse('<aura:component><aura:if isTrue="{!v.a &amp;&amp; v.b}">x &lt; y<br><img src="{!v.src}"></aura:if>{!v.n > 1 ? \'a\' : \'b\'}</aura:component>');
  const root = markup.rootElement(ast);
  assert.strictEqual(root.tag, 'aura:component');
  const ifEl = root.children[0];
  assert.strictEqual(ifEl.attrs.isTrue, '{!v.a && v.b}');
  assert.strictEqual(ifEl.children[0].v, 'x < y');
  assert.strictEqual(ifEl.children[1].tag, 'br');
  assert.strictEqual(ifEl.children[2].tag, 'img');
  assert.strictEqual(root.children[1].v, "{!v.n > 1 ? 'a' : 'b'}");
});

test('markup parser tolerates mismatched closing tags', () => {
  const ast = markup.parse('<div><p>one<span>two</div><b>three</b>');
  assert.strictEqual(ast.children.length, 2);
  assert.strictEqual(ast.children[1].tag, 'b');
});

test('apex parser finds @AuraEnabled methods and wrapper fields', () => {
  const c = parseApex(`public class Foo extends Bar {
    public class Row { @AuraEnabled public String name {get;set;} @AuraEnabled public List<Integer> nums; }
    @AuraEnabled(cacheable=true) public static List<Row> rows(String a, Integer b) { String local = 'x'; return null; }
    @AuraEnabled public static Map<String, List<Account>> byKey() { return null; }
  }`);
  assert.strictEqual(c.extends, 'Bar');
  assert.deepStrictEqual(c.methods.map((m) => m.name), ['rows', 'byKey']);
  assert.strictEqual(c.methods[0].returnType, 'List<Row>');
  assert.strictEqual(c.methods[0].cacheable, true);
  assert.deepStrictEqual(c.methods[0].params.map((p) => p.name), ['a', 'b']);
  assert.deepStrictEqual(c.inner.row.fields.map((f) => f.name), ['name', 'nums']);
});

test('project scan finds bundles, labels, resources, pages and menus', () => {
  const p = new Project(FIXTURE);
  const cat = p.catalog();
  assert.ok(cat.counts.aura >= 9);
  assert.strictEqual(cat.counts.lwc, 1);
  assert.strictEqual(cat.counts.labels, 3);
  assert.deepStrictEqual(cat.themeLayouts, ['siteTheme']);
  assert.strictEqual(p.labels().Save_Button, 'Save & continue');
  const def = p.auraDef('c:accountList');
  assert.ok(def.deps.includes('c:accountBadge'));
  const closure = p.auraClosure(['c:demoHome']);
  assert.ok(closure['c:demoHome'] && closure['c:basePanel'] && closure['c:accountList']);
  assert.strictEqual(p.flexipage('Account_Record_Page').sobjectType, 'Account');
  assert.deepStrictEqual(p.navMenu('Main_Menu').items.map((i) => i.label), ['Home', 'Orders', 'Support']);
});

test('sample data follows Apex return types and object fields', () => {
  const p = new Project(FIXTURE);
  const m = new MockData(p, fs.mkdtempSync(path.join(os.tmpdir(), 'harness-')));
  const rows = m.call('AccountListController', 'getRows', {}).returnValue;
  assert.strictEqual(rows.length, 3);
  assert.deepStrictEqual(Object.keys(rows[0]), ['name', 'revenue', 'isActive', 'tags']);
  const accs = m.call('AccountListController', 'getAccounts', {}).returnValue;
  assert.ok(['Gold', 'Silver'].includes(accs[0].Tier__c));
  m.saveMock('AccountListController', 'getRows', '[{"name":"x"}]');
  assert.deepStrictEqual(m.call('AccountListController', 'getRows', {}).returnValue, [{ name: 'x' }]);
});

test('server serves pages, resources, compiled LWC and sample data', async () => {
  const p = new Project(FIXTURE);
  const server = createServer(p, { dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'harness-')) });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const get = async (u, opts) => { const r = await fetch(base + u, opts); return { status: r.status, type: r.headers.get('content-type'), text: await r.text() }; };
  try {
    assert.match((await get('/')).text, /SF Harness/);
    assert.match((await get('/preview?type=aura&name=c:demoHome')).text, /importmap/);
    assert.match((await get('/resource/PortalTheme/css/theme.css')).text, /portal-banner/);
    assert.match((await get('/resource/1700000000000/PortalTheme/css/theme.css')).text, /portal-banner/);
    assert.match((await get('/resource/ExtraLib/js/extra.js')).text, /ExtraLib/);
    assert.strictEqual((await get('/resource/Nope/x.css')).status, 404);
    const lwc = await get('/lwc/m/c/greetingCard');
    assert.match(lwc.type, /javascript/);
    assert.match(lwc.text, /registerComponent/);
    assert.match((await get('/lwc/m/c/greetingCard/greetingCard.html')).text, /registerTemplate/);
    assert.match((await get('/lwc/sf/label/c.Greeting_Text')).text, /Hello from a label/);
    assert.match((await get('/lwc/sf/resourceUrl/PortalTheme')).text, /\/resource\/PortalTheme/);
    const defs = JSON.parse((await get('/api/aura/defs?names=c:detailPanel')).text).defs;
    assert.ok(defs['c:detailPanel'] && defs['c:basePanel']);
    const apex = JSON.parse((await get('/api/apex', { method: 'POST', body: JSON.stringify({ cls: 'AccountListController', method: 'getCounts' }) })).text);
    assert.strictEqual(apex.state, 'SUCCESS');
    assert.strictEqual(typeof apex.returnValue.key1, 'number');
    assert.ok((await get('/slds/styles/salesforce-lightning-design-system.min.css')).text.length > 1000);
    assert.strictEqual((await get('/runtime/../lib/server.js')).status !== 200 || !(await get('/runtime/../lib/server.js')).text.includes('createServer'), true);
  } finally {
    server.close();
  }
});

test('tokens: standard values, branding set, project bundle and references', () => {
  const tokens = require('../lib/tokens');
  const p = new Project(FIXTURE);
  const th = tokens.theme(p, {});
  assert.ok(th.standardCount > 1000);
  assert.strictEqual(th.active, 'Portal_Branding');
  assert.strictEqual(th.sets[0].values.ActionColor, '#2e844a');
  assert.strictEqual(th.tokens.colorBrand, '#2e844a');        // branding -> mapped standard token
  assert.strictEqual(th.tokens.heroBackground, '#2e844a');    // project token referencing {!colorBrand}
  assert.strictEqual(th.tokens.cardRadius, '12px');
  const css = tokens.themeCss(th);
  assert.match(css, /--lwc-colorBrand:#2e844a;/);
  assert.match(css, /--slds-c-button-brand-color-background:#2e844a/);
  // manual override and "no branding set"
  assert.strictEqual(tokens.theme(p, { branding: { values: { ActionColor: '#123456' } } }).tokens.colorBrand, '#123456');
  const none = tokens.theme(p, { branding: { set: '' } });
  assert.strictEqual(none.tokens.colorBrand, tokens.standardTokens().colorBrand);
  assert.doesNotMatch(tokens.themeCss(none), /branding applied/);
});

test('sample values: design defaults, generated values, switches left alone', () => {
  const samples = require('../lib/samples');
  const p = new Project(FIXTURE);
  const m = new MockData(p, fs.mkdtempSync(path.join(os.tmpdir(), 'harness-')));
  const s = samples.auraSamples(m, p.auraDef('c:profileCard'));
  assert.deepStrictEqual(s.subtitle, { value: 'Everything about your account in one place', from: 'design' });
  assert.strictEqual(s.memberCount.value, 3);
  assert.match(s.email.value, /@example\.com$/);
  assert.ok(s.account.value.Name);
  assert.strictEqual(s.items.value.length, 3);
  assert.ok(!s.errorMessage && !s.showDetails);
  const l = samples.lwcSamples(m, p, 'greetingCard');
  assert.ok(l.tagline && !l.isCompact && !l.recordId && !l.name);
  assert.deepStrictEqual(samples.lwcPublicProps(p, 'greetingCard'), ['name', 'recordId', 'tagline', 'isCompact']);
});
