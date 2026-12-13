const { afterEach, beforeEach, describe, it } = require('mocha')
const { expect } = require('chai')
const fs = require('fs')
const os = require('os')
const path = require('path')

describe('Lunr extension', () => {
  const { generateSearchIndex, getSitePath, register } = require('../src/lunr.js')
  
  it('should export a register function', () => {
    expect(register).to.be.a('function')
  })
  
  it('should register with Antora context', () => {
    let eventRegistered = false
    const mockContext = {
      getLogger: () => ({
        info: () => {},
        error: () => {},
        debug: () => {},
        warn: () => {}
      }),
      once: (event, handler) => {
        if (event === 'sitePublished') {
          eventRegistered = true
        }
      }
    }
    
    const config = {}
    const playbook = { output: { dir: 'build/site' } }
    
    register.call(mockContext, { config, playbook })
    
    expect(eventRegistered).to.be.true
  })

  it('normalizes deployment paths with and without a trailing slash', () => {
    expect(getSitePath('https://docs.example.org')).to.equal('/')
    expect(getSitePath('https://docs.example.org/course-rom')).to.equal('/course-rom/')
    expect(getSitePath('https://docs.example.org/course-rom/')).to.equal('/course-rom/')
  })

  describe('generated documents', () => {
    let outputDir
    const logger = { debug: () => {}, info: () => {}, warn: (msg) => { throw new Error(msg) } }

    beforeEach(() => {
      outputDir = fs.mkdtempSync(path.join(os.tmpdir(), 'feelpp-lunr-'))
    })

    afterEach(() => {
      fs.rmSync(outputDir, { recursive: true, force: true })
    })

    function writePage(file, html) {
      const target = path.join(outputDir, file)
      fs.mkdirSync(path.dirname(target), { recursive: true })
      fs.writeFileSync(target, html)
    }

    function indexPages(options = {}) {
      generateSearchIndex(outputDir, options, logger)
      const file = path.join(outputDir, options.indexFile || 'search-index.json')
      return JSON.parse(fs.readFileSync(file, 'utf8')).documents
    }

    it('preserves the deployment pathname in indexed URLs', () => {
      writePage('rom/index.html', '<title>ROM</title><main>Reduced models overview.</main>')
      const documents = indexPages({ minContentLength: 1, siteUrl: 'https://feelpp.github.io/course-rom/' })
      expect(documents).to.deep.equal([{
        id: 1,
        title: 'ROM',
        content: 'Reduced models overview.',
        url: '/course-rom/rom/'
      }])
    })

    it('keeps article text while skipping navigation, redirects, error and noindex pages', () => {
      const page = '<html><head><title>Krylov methods</title></head>' +
        '<body><nav>Manuals</nav><main><div class="toolbar">Edit</div>' +
        '<article><h1>Krylov methods</h1> <p>BiCGStab</p><script>hidden</script></article>' +
        '<aside class="toc">Contents</aside></main></body></html>'
      writePage('krylov.html', page)
      writePage('404.html', page)
      writePage('excluded.html', page.replace('<head>', '<head><meta name="ROBOTS" content="follow, NOINDEX">'))
      writePage('index.html', '<meta http-equiv="refresh" content="0; URL=krylov.html"><h1>Redirect</h1>')
      expect(indexPages({ minContentLength: 1 })).to.deep.equal([{
        id: 1, url: '/krylov.html', title: 'Krylov methods', content: 'Krylov methods BiCGStab'
      }])
    })

    it('uses the body without duplicating the title when there is no main element', () => {
      writePage('short.html', '<title>Overview</title><body>Short guide</body>')
      writePage('empty.html', '<title>Empty</title><nav>Only a menu</nav>')
      expect(indexPages()).to.be.empty
      expect(indexPages({ minContentLength: 1 })).to.deep.equal([{
        id: 1, url: '/short.html', title: 'Overview', content: 'Short guide'
      }])
    })

    it('indexes a large manual within the CI heap limit and respects content limits', function () {
      this.timeout(20000)
      const text = 'Numerical methods. '.repeat(100) + 'GMRES'
      for (let i = 0; i < 300; i++) {
        writePage('manual/' + i + '.html', '<h1>Solver ' + i + '</h1><article>' + text + '</article>')
      }
      const docs = indexPages({ maxContentLength: 5000 })
      expect(docs).to.have.length(300)
      expect(new Set(docs.map(doc => doc.url)).size).to.equal(300)
      expect(docs.every(doc => doc.content === text)).to.equal(true)
      const limited = indexPages()
      expect(limited).to.have.length(300)
      expect(limited.every(doc => doc.content === text.slice(0, 1000))).to.equal(true)
    })
  })
})
