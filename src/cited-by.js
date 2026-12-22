'use strict'

const path = require('node:path').posix
const { JSDOM } = require('jsdom')

function escape (text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function published (page) {
  const attrs = page.asciidoc?.attributes || {}
  return page.out && page.pub?.url && path.basename(page.out.path) !== '404.html' &&
    !('page-noindex' in attrs) && !/\bnoindex\b/i.test(attrs['page-robots'])
}

// Antora URLs are relative to the site root. Preserve directory-style URLs
// and do not assume that the site is deployed at the domain root.
function relativeUrl (index, page) {
  const from = index.pub.url
  const to = page.pub.url
  const relative = path.relative(from.endsWith('/') ? from : path.dirname(from), to)
  return './' + relative + (relative && to.endsWith('/') ? '/' : '')
}

function sourceOf (entry) {
  const link = entry.querySelector('a[href^="https://"]')
  if (!link) return
  try {
    const url = new URL(link.getAttribute('href'))
    if (url.username || url.password || url.search || url.hash) return
    if (url.hostname === 'doi.org') {
      const doi = decodeURIComponent(url.pathname.slice(1)).toLowerCase()
      return { id: 'doi:' + doi, label: 'doi:' + doi, href: url.href }
    }
    return { id: url.href, label: 'Source', href: url.href }
  } catch {
    // Keep a malformed source local to the edition and never copy its URL.
  }
}

function collect (works, page) {
  // Avoid parsing every page of a large manual. Only inspect the converted
  // result, never the CSL registry or AsciiDoc examples in the source.
  if (!page.contents.includes('href="#ref-')) return
  const doc = JSDOM.fragment(page.contents.toString())
  const title = JSDOM.fragment(page.title || page.asciidoc?.doctitle || '').textContent.trim() || page.pub.url
  const { component, version } = page.src
  const edition = [component, version].filter(Boolean).join(' · ')
  const calls = new Map()
  for (const link of doc.querySelectorAll('a.citation[id^="cite-"][href^="#ref-"]')) {
    if (link.closest('pre, code, .listingblock, .literalblock')) continue
    const id = link.getAttribute('href').slice(1)
    if (!calls.has(id)) calls.set(id, [])
    calls.get(id).push(link)
  }

  for (const [id, links] of calls) {
    const entry = doc.getElementById(id)
    if (!entry?.matches('ol.references > li')) continue
    const returns = new Set(Array.from(entry.querySelectorAll('a[href^="#cite-"]'), a => a.getAttribute('href')))
    const occurrences = links.filter(a => returns.has('#' + a.id))
    if (!occurrences.length) continue

    const source = sourceOf(entry)
    // An editorial key only identifies a work within its component version.
    const key = source?.id || JSON.stringify([component, version, id])
    if (!works.has(key)) {
      entry.querySelectorAll('a').forEach(a => a.remove())
      works.set(key, { text: entry.textContent.trim(), source, pages: new Map() })
    }
    const pages = works.get(key).pages
    if (!pages.has(page)) pages.set(page, { title, edition, id, occurrences: [] })
    for (const call of occurrences) pages.get(page).occurrences.push(call.id)
  }
}

function renderWork (work, index) {
  const { source, pages } = work
  const reference = escape(work.text) +
    (source ? ' <a href="' + escape(source.href) + '">' + escape(source.label) + '</a>' : '')
  const rows = []
  for (const [page, { title, edition, id, occurrences }] of pages) {
    const url = escape(relativeUrl(index, page))
    const links = occurrences.map((anchor, i) => {
      const label = 'Occurrence ' + (i + 1)
      return '<a href="' + url + '#' + escape(anchor) + '" aria-label="' + label + ' in ' +
        escape(title) + ' (' + escape(edition) + ')">' + label + '</a>'
    })
    rows.push('<li><p><a href="' + url + '#' + escape(id) + '">' + escape(title) +
      '</a> <small>(' + escape(edition) + ')</small><br>' +
      '<span data-pagefind-ignore>' + links.join(' · ') + '</span></p></li>')
  }
  return '<li><p>' + reference + '</p><p><strong>Cited by ' + pages.size + (pages.size === 1 ? ' page' : ' pages') +
    '</strong></p><ul>' + rows.join('') + '</ul></li>'
}

function renderIndex (index, pages) {
  const works = new Map()
  // Keep the representative notice and the order of citing pages deterministic.
  pages.sort((a, b) => a.pub.url.localeCompare(b.pub.url, 'en'))
  for (const page of pages) collect(works, page)
  const entries = Array.from(works.values()).sort((a, b) => a.text.localeCompare(b.text, 'en'))
  const body = entries.length
    ? '<ol>' + entries.map(work => renderWork(work, index)).join('\n') + '</ol>'
    : '<p>No cited works.</p>'
  index.contents = Buffer.concat([index.contents, Buffer.from('\n<div class="olist cited-by-index">' + body + '</div>')])
}

function buildIndex ({ contentCatalog }) {
  const pages = contentCatalog.getPages(published)
  const targets = pages.filter(page => 'page-cited-by' in (page.asciidoc?.attributes || {}))
  if (!targets.length) throw new Error('Expected a published :page-cited-by: page, found 0')
  if (targets.length === 1) {
    renderIndex(targets[0], pages)
    return
  }

  // A documentation edition can extend across several components.
  // Multiple editions each retain their own transversal bibliography.
  const byVersion = new Map()
  for (const index of targets) {
    const { version } = index.src
    if (byVersion.has(version)) {
      throw new Error('Expected one published :page-cited-by: page for edition ' + version + ', found 2')
    }
    byVersion.set(version, index)
  }
  for (const [version, index] of byVersion) {
    renderIndex(index, pages.filter(page => page.src.version === version))
  }
}

function register () {
  // Pagefind snapshots the converted bodies at this same event.
  this.prependOnceListener('documentsConverted', buildIndex)
}

module.exports = { register }
