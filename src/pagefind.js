'use strict'

const path = require('node:path').posix

// Keep Antora's URL and version order. Neither can be inferred reliably from
// the output path (unversioned components, latest aliases and prereleases).
function describePage (catalog, src, archives) {
  const component = catalog.getComponent(src.component)
  const version = catalog.getComponentVersion(component, src.version)
  const current = version === component.latest && !archives.includes(component.name)
  return {
    component: component.name,
    manual: version.title || component.name,
    version: version.version || '',
    displayVersion: version.version ? version.displayVersion || version.version : '',
    release: current ? 'current' : 'archive',
    order: component.versions.indexOf(version),
    group: [component.name, src.module, src.relative].join(':')
  }
}

function escapeAttribute (value) {
  return String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
}

function htmlForIndex (page, body, metadata) {
  const attributes = page.asciidoc?.attributes || {}
  const title = page.title || page.asciidoc?.doctitle
  const fields = Object.entries(metadata).map(([key, value]) => {
    const filter = ['component', 'version', 'release'].includes(key) && value
      ? ' data-pagefind-filter="' + key + '[content]"' : ''
    return '<meta data-pagefind-meta="' + key + '[content]" content="' + escapeAttribute(value) + '"' + filter + '>'
  })
  // Converted titles and bodies are already HTML. Keep headings and anchors
  // for section matches without indexing the surrounding navigation.
  return '<html lang="' + escapeAttribute(attributes.lang || 'en') + '"><head>' + fields.join('') +
    '</head><body>' + (title ? '<h1>' + title + '</h1>' : '') + body + '</body></html>'
}

function excluded (page) {
  if (!page.out || !page.pub?.url || path.basename(page.out.path) === '404.html') return true
  const attrs = page.asciidoc?.attributes || {}
  if ('page-noindex' in attrs || /\bnoindex\b/i.test(attrs['page-robots'])) return true
  // A custom layout may add robots directives only during page composition.
  const html = page.contents.toString()
  if (!/<meta\b[^>]*(?:noindex|refresh)/i.test(html)) return false
  const doc = require('jsdom').JSDOM.fragment(html)
  return Array.from(doc.querySelectorAll('meta[name="robots" i],meta[http-equiv="refresh" i]')).some((tag) =>
    tag.hasAttribute('name') ? /\bnoindex\b/i.test(tag.getAttribute('content')) : /;\s*url\s*=/i.test(tag.getAttribute('content')))
}

function check (result, operation) {
  if (result.errors.length) throw new Error('Pagefind ' + operation + ': ' + result.errors.join(', '))
  return result
}

// Group by Antora resource identity, never by title or a version-looking
// path segment. A result can then link to its other editions without loading
// all matching fragments in the browser.
function editions (pages, catalog, archives) {
  const groups = new Map()
  for (const [page, body] of pages) {
    if (excluded(page)) continue
    const metadata = describePage(catalog, page.src, archives)
    if (!groups.has(metadata.group)) groups.set(metadata.group, [])
    groups.get(metadata.group).push({ url: page.pub.url, body, page, metadata })
  }
  for (const group of groups.values()) {
    if (group.length < 2) continue
    group.sort((a, b) => a.metadata.order - b.metadata.order)
    for (const entry of group) {
      entry.metadata.alternates = JSON.stringify(group.filter((it) => it !== entry).map(({ metadata, url }) => ({
        version: metadata.displayVersion || metadata.version, url
      })))
    }
  }
  return groups
}

async function generate (pages, contentCatalog, siteCatalog, options, logger) {
  const pagefind = await import('pagefind')
  const { index } = check(await pagefind.createIndex({ forceLanguage: options.forceLanguage }), 'initialization')
  let count = 0
  try {
    for (const group of editions(pages, contentCatalog, options.archiveComponents || []).values()) {
      for (const { page, body, url, metadata } of group) {
        check(await index.addHTMLFile({ url, content: htmlForIndex(page, body, metadata) }), url)
        count++
      }
    }
    if (!count) throw new Error('Pagefind found no publishable pages')
    const { files } = check(await index.getFiles(), 'output')
    // Pagefind omits empty documents. Report the pages users can actually find.
    const entry = files.find((file) => file.path === 'pagefind-entry.json')
    const { languages } = JSON.parse(Buffer.from(entry.content))
    const indexed = Object.values(languages).reduce((total, lang) => total + lang.page_count, 0)
    if (!indexed) throw new Error('Pagefind found no searchable content')
    for (const file of files) {
      const out = path.join('pagefind', file.path)
      siteCatalog.addFile({
        out: { path: out, dirname: path.dirname(out), basename: path.basename(out) },
        contents: Buffer.from(file.content)
      })
    }
    logger.info('Pagefind indexed ' + indexed + ' of ' + count + ' published pages')
  } finally {
    await index.deleteIndex()
  }
}

function register ({ config = {} }) {
  const options = config.pagefind || {}
  if (options !== true && (typeof options !== 'object' || Array.isArray(options))) {
    throw new TypeError('Expected pagefind: true or a Pagefind configuration')
  }
  for (const key of Object.keys(options)) {
    if (!['archiveComponents', 'forceLanguage'].includes(key)) throw new Error('Unknown pagefind option: ' + key)
  }
  const archives = options.archiveComponents || []
  if (!Array.isArray(archives) || archives.some((item) => typeof item !== 'string')) {
    throw new TypeError('pagefind.archiveComponents must be an array of component names')
  }
  const logger = this.getLogger('pagefind')
  const pages = new Map()
  this.once('documentsConverted', ({ playbook, contentCatalog }) => {
    playbook.env.SITE_PAGEFIND = 'true'
    for (const page of contentCatalog.getPages((file) => file.out)) pages.set(page, page.contents)
  })
  this.once('beforePublish', async ({ playbook, contentCatalog, siteCatalog }) => {
    delete playbook.env.SITE_PAGEFIND
    await generate(pages, contentCatalog, siteCatalog, options, logger)
  })
}

module.exports = { register }
