/**
 * Antora extension for automatic Lunr.js search index generation
 * 
 * This extension automatically generates a Lunr.js compatible search index
 * after the site is published. It extracts content from all HTML files
 * and creates a JSON index that can be used for client-side search.
 */

const fs = require('fs')
const path = require('path')
const { URL } = require('url')

// Lazy load JSDOM only when needed
let JSDOM
function loadJSDOM() {
  if (!JSDOM) {
    try {
      JSDOM = require('jsdom').JSDOM
    } catch (error) {
      throw new Error('JSDOM is required for the Lunr extension. Install it with: npm install jsdom')
    }
  }
  return JSDOM
}

function register({ config, playbook }) {
  const logger = this.getLogger('lunr-extension')
  
  this.once('sitePublished', (event) => {
    logger.info('Generating Lunr.js search index...')
    
    try {
      // Get output directory from the playbook
      const outputDir = playbook.output?.dir || 'build/site'
      logger.info(`Output directory: ${outputDir}`)
      
      generateSearchIndex(outputDir, { ...config.lunr, siteUrl: playbook.site.url }, logger)
    } catch (error) {
      logger.error('Failed to generate search index:', error)
      throw error
    }
  })
}

function generateSearchIndex(outputDir, config = {}, logger) {
  const searchIndexFile = path.join(outputDir, config.indexFile || 'search-index.json')
  const maxContentLength = config.maxContentLength || 1000
  const minContentLength = config.minContentLength || 50
  const sitePath = getSitePath(config.siteUrl)
  
  // Find all HTML files
  const htmlFiles = walkDirectory(outputDir).filter(file => file.endsWith('.html'))
  const documents = []
  let id = 0
  
  htmlFiles.forEach(filePath => {
    try {
      if (path.basename(filePath) === '404.html') return
      const html = fs.readFileSync(filePath, 'utf8')
      const page = extractPage(html)
      if (!page || !page.content || page.content.length < minContentLength) return
      const { title, content } = page
      
      // Generate relative URL
      const relativePath = path.relative(outputDir, filePath)
      const url = sitePath + relativePath.replace(/\\/g, '/').replace(/\/index\.html$/, '/')
      
      documents.push({
        id: ++id,
        title,
        content: content.substring(0, maxContentLength),
        url: url
      })
      
      if (config.debug) {
        logger.debug(`Indexed: ${title} (${url})`)
      }
    } catch (error) {
      logger.warn(`Failed to process ${filePath}:`, error.message)
    }
  })
  
  const searchIndex = {
    documents: documents
  }
  
  // Write search index
  fs.writeFileSync(searchIndexFile, JSON.stringify(searchIndex, null, 2))
  logger.info(`Search index generated: ${documents.length} documents → ${searchIndexFile}`)
}

function getSitePath(siteUrl) {
  if (!siteUrl) return '/'
  const pathname = new URL(siteUrl).pathname
  return pathname.endsWith('/') ? pathname : `${pathname}/`
}

function extractPage(html) {
  // A fragment reuses jsdom's document. Creating a window per page retains
  // its DOM until the synchronous sitePublished handler yields to Node.
  const page = loadJSDOM().fragment(html)
  for (const meta of page.querySelectorAll('meta[name="robots" i], meta[http-equiv="refresh" i]')) {
    const value = meta.getAttribute('content') || ''
    if (meta.hasAttribute('name') && /\bnoindex\b/i.test(value)) return
    if (meta.hasAttribute('http-equiv') && /;\s*url\s*=/i.test(value)) return
  }

  const titleEl = page.querySelector('title, h1, .page-title')
  const title = titleEl?.textContent.trim() || 'Untitled'
  // Fragments have no head/body boundary. Keep the title out of fallback text.
  page.querySelectorAll('title, script, style, nav, .navbar, .footer, .toolbar, .toc, .pagination')
    .forEach(el => el.remove())
  const main = page.querySelector('main, .main, .content, article') || page
  const content = main.textContent.trim().replace(/\s+/g, ' ')
  return { title, content }
}

function walkDirectory(dir, fileList = []) {
  if (!fs.existsSync(dir)) {
    return fileList
  }
  
  const files = fs.readdirSync(dir)
  
  files.forEach(file => {
    const filePath = path.join(dir, file)
    const stat = fs.statSync(filePath)
    
    if (stat.isDirectory()) {
      walkDirectory(filePath, fileList)
    } else {
      fileList.push(filePath)
    }
  })
  
  return fileList
}

module.exports = { generateSearchIndex, getSitePath, register }
