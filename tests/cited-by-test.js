'use strict'

const assert = require('node:assert/strict')
const { EventEmitter } = require('node:events')
const { JSDOM } = require('jsdom')
const { describe, it } = require('mocha')
const { register } = require('../src/cited-by')

function page (url, body, attributes = {}) {
  const [, component, version] = url.split('/')
  return {
    src: { component, version },
    out: { path: url.slice(1) },
    pub: { url },
    asciidoc: { doctitle: 'Flow &amp; <em>energy</em>', attributes },
    contents: Buffer.from(body)
  }
}

function index (url = '/guide/current/works.html') {
  return page(url, '<p>Introduction</p>', { 'page-cited-by': '' })
}

function article (id, source = '', count = 1, title = 'Paper') {
  const ids = Array.from({ length: count }, (_, i) => 'cite-' + id + '-' + (i + 1))
  const calls = ids.map(anchor => `<a class="citation" id="${anchor}" href="#ref-${id}">[1]</a>`).join(' ')
  const back = ids.map(anchor => `<a data-pagefind-ignore href="#${anchor}">↩</a>`).join(' ')
  return calls + `<ol class="references"><li id="ref-${id}"><p>${title} ${source} ${back}</p></li></ol>`
}

function convert (pages) {
  const ctx = new EventEmitter()
  let snapshot
  ctx.once('documentsConverted', () => { snapshot = pages[0]?.contents })
  register.call(ctx)
  ctx.emit('documentsConverted', { contentCatalog: { getPages: filter => pages.filter(filter) } })
  return JSDOM.fragment(snapshot.toString())
}

describe('Cited works index', () => {
  it('groups DOI variants by work, counts distinct pages and links all occurrences before Pagefind', () => {
    const a = page('/manual/1/a.html', article('old', '<a href="https://doi.org/10.1234/AB%281%29">doi</a>', 2))
    const b = page('/book/2/folder/', article('new', '<a href="https://doi.org/10.1234/ab(1)">doi</a>'))
    const original = a.contents
    const doc = convert([index(), a, b])
    assert.equal(a.contents, original)
    assert.equal(doc.firstChild.textContent, 'Introduction')
    assert.equal(doc.querySelectorAll('.cited-by-index > ol > li').length, 1)
    assert.equal(doc.querySelector('strong').textContent, 'Cited by 2 pages')
    assert.match(doc.textContent, /Flow & energy \(manual · 1\)/)
    assert.ok(!doc.textContent.includes('↩'))
    const links = Array.from(doc.querySelectorAll('ul a'), a => a.getAttribute('href'))
    assert.deepEqual(links, [
      './../../book/2/folder/#ref-new',
      './../../book/2/folder/#cite-new-1',
      './../../manual/1/a.html#ref-old',
      './../../manual/1/a.html#cite-old-1',
      './../../manual/1/a.html#cite-old-2'
    ])
    assert.equal(convert([index(), b, a]).lastChild.outerHTML, doc.lastChild.outerHTML)
  })

  it('scopes bare keys to a component version and groups exact HTTPS sources across manuals', () => {
    const source = '<a href="https://example.org/guide">Source</a>'
    const doc = convert([
      index('/guide/current/works/'),
      page('/a/1/one.html', article('same')),
      page('/a/1/two.html', article('same')),
      page('/a/2/three.html', article('same')),
      page('/b/1/four.html', article('same')),
      page('/a/1/a.html', article('a', source)),
      page('/b/2/b.html', article('b', source))
    ])
    assert.equal(doc.querySelectorAll('strong').length, 4)
    assert.equal(doc.querySelectorAll('a[href="https://example.org/guide"]').length, 1)
    assert.equal(doc.querySelectorAll('a[href="./../../../a/1/one.html#cite-same-1"]').length, 1)
    assert.equal(doc.querySelectorAll('[data-pagefind-ignore] a').length, 6)
  })

  it('ignores unpublished, noindex and literal pages and requires a matching return link', () => {
    const body = article('hidden')
    const doc = convert([
      index(), { ...page('/a/1/draft.html', body), out: undefined },
      page('/a/1/404.html', body), page('/a/1/x.html', body, { 'page-noindex': '' }),
      page('/a/1/y.html', body, { 'page-robots': 'nofollow, NOINDEX' }),
      page('/a/1/z.html', '<pre><code>' + body + '</code></pre>'),
      page('/a/1/no.html', body.replace('href="#cite-hidden-1"', 'href="#other"'))
    ])
    assert.equal(doc.lastChild.textContent, 'No cited works.')
  })

  it('treats metadata as text and rejects unsafe source links', () => {
    const unsafe = '<a href="https://user:pass@example.org/">Source</a>'
    const a = page('/a/1/flow.html', article('key', unsafe, 1, '&lt;img src=x&gt;'))
    a.title = '&lt;script&gt;'
    const doc = convert([index(), a])
    assert.ok(doc.textContent.includes('<img src=x>'))
    assert.ok(doc.textContent.includes('<script>'))
    assert.equal(doc.querySelector('script, img, a[href^="https:"]'), null)
    assert.ok(!doc.lastChild.outerHTML.includes('pass@'))
  })

  it('requires an index and rejects two indexes in the same edition', () => {
    assert.throws(() => convert([page('/a/1/x.html', '')]), /page-cited-by.*found 0/)
    assert.throws(() => convert([index(), index('/other/current/works.html')]), /page-cited-by.*found 2/)
  })

  it('keeps transversal indexes and references within each published edition', () => {
    const current = index('/guide/latest/works.html')
    const archived = index('/guide/0.112/works.html')
    const source = '<a href="https://doi.org/10.1234/ab">doi</a>'
    const currentPage = page('/guide/latest/current.html', article('paper', source))
    const archivedPage = page('/guide/0.112/frozen.html', article('paper', source))
    const otherArchivedPage = page('/other/0.112/other.html', article('same', source))
    const doc = convert([current, archived, currentPage, archivedPage, otherArchivedPage])
    const old = JSDOM.fragment(archived.contents.toString())
    assert.equal(doc.querySelector('strong').textContent, 'Cited by 1 page')
    assert.equal(old.querySelector('strong').textContent, 'Cited by 2 pages')
    assert.ok(doc.querySelector('a[href="./current.html#cite-paper-1"]'))
    assert.ok(old.querySelector('a[href="./frozen.html#cite-paper-1"]'))
    assert.ok(old.querySelector('a[href="./../../other/0.112/other.html#cite-same-1"]'))
    assert.ok(!doc.textContent.includes('0.112'))
    assert.ok(!old.textContent.includes('latest'))
  })
})
