'use strict'

const assert = require('node:assert/strict')
const { gunzipSync } = require('node:zlib')
const { describe, it } = require('mocha')
const { register } = require('../src/pagefind')
const extensions = require('../src')

function example (component, version, relative = 'solver') {
  const url = '/' + [component, version, relative + '.html'].filter(Boolean).join('/')
  return {
    src: { component, version, module: 'ROOT', relative: relative + '.adoc' },
    pub: { url }, out: { path: url.slice(1) },
    asciidoc: { doctitle: 'Krylov methods', attributes: {} },
    contents: Buffer.from('<p>' + 'Some text. '.repeat(120) + 'BiCGStab</p>')
  }
}

function fixture (pages, config = {}, full = false) {
  const events = {}
  const files = {}
  const versions = ['3.0-rc', '2.0', '1.0'].map((version) => ({ version, title: 'Math & Science' }))
  const manuals = {
    math: { name: 'math', versions, latest: versions[1] },
    legacy: { name: 'legacy', versions, latest: versions[1] }
  }
  const ctx = {
    on (event, fn) { events[event] = fn },
    once (event, fn) { events[event] = fn },
    getLogger: () => ({ info () {} })
  }
  const vars = {
    playbook: { env: {} },
    contentCatalog: {
      getPages: (filter) => pages.filter(filter),
      getComponent: (name) => manuals[name],
      getComponentVersion: (component, version) => component.versions.find((item) => item.version === version)
    },
    siteCatalog: { addFile: (file) => { files[file.out.path] = file.contents } }
  }
  if (full) extensions.register(ctx, { config })
  else register.call(ctx, { config })
  return { events, vars, files }
}

describe('Pagefind extension', () => {
  it('only replaces Lunr when selected in the playbook', () => {
    const lunr = fixture([], {}, true)
    assert.equal(typeof lunr.events.sitePublished, 'function')
    assert.equal(typeof lunr.events.contentClassified, 'function')
    const pf = fixture([], { pagefind: true, jupyter: false }, true)
    assert.equal(pf.events.contentClassified, undefined)
    assert.equal(pf.events.sitePublished, undefined)
    assert.equal(typeof pf.events.documentsConverted, 'function')
  })

  it('publishes the full article, stable version, filters and site-relative links', async () => {
    const pages = [example('math', '1.0'), example('math', '2.0'), example('legacy', '2.0')]
    const { events, vars, files } = fixture(pages, { pagefind: { archiveComponents: ['legacy'] } })
    events.documentsConverted(vars)
    assert.equal(vars.playbook.env.SITE_PAGEFIND, 'true')
    for (const page of pages) page.contents = Buffer.from('<nav>Toolbar</nav>' + page.contents)
    await events.beforePublish(vars)
    assert.equal(vars.playbook.env.SITE_PAGEFIND, undefined)
    assert.ok(files['pagefind/pagefind.js'] && files['pagefind/pagefind-entry.json'])
    assert.ok(Object.keys(files).some((path) => path.startsWith('pagefind/filter/')))
    const docs = Object.keys(files).filter((path) => path.startsWith('pagefind/fragment/')).map((path) => {
      const fragment = gunzipSync(files[path]).toString()
      return JSON.parse(fragment.slice(fragment.indexOf('{')))
    })
    assert.equal(docs.length, 3)
    const current = docs.filter((doc) => doc.meta.release === 'current')
    assert.deepEqual(current.map((doc) => doc.url), ['/math/2.0/solver.html'])
    assert.equal(current[0].meta.manual, 'Math & Science')
    assert.equal(current[0].meta.version, '2.0')
    assert.deepEqual(JSON.parse(current[0].meta.alternates), [{ version: '1.0', url: '/math/1.0/solver.html' }])
    assert.equal(current[0].meta.group, docs.find((doc) => doc.meta.version === '1.0').meta.group)
    assert.ok(current[0].content.includes('BiCGStab'))
    assert.ok(!current[0].content.includes('Toolbar'))
  })

  it('excludes draft, error, redirect and noindex pages and rejects an empty index', async () => {
    const draft = example('math', '2.0', 'draft')
    delete draft.out
    const skip = example('math', '2.0', 'hidden')
    skip.asciidoc.attributes['page-noindex'] = ''
    const robots = example('math', '2.0', 'robots')
    const alias = example('math', '2.0', 'alias')
    const { events, vars } = fixture([draft, skip, robots, alias, example('math', '2.0', '404')])
    events.documentsConverted(vars)
    robots.contents = Buffer.from('<meta name="robots" content="noindex, nofollow">')
    alias.contents = Buffer.from('<meta http-equiv="refresh" content="0; URL=/">')
    await assert.rejects(events.beforePublish(vars), /no publishable pages/)
  })
})
