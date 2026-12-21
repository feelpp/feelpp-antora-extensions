'use strict'

const assert = require('node:assert/strict')
const { EventEmitter } = require('node:events')
const { describe, it } = require('mocha')
const { register } = require('../src/toolbox-navigation')

function page (title, slug, tags = 'case', version = 'latest') {
  return {
    title,
    asciidoc: { attributes: { 'page-tags': tags } },
    out: { path: slug + '.html' },
    pub: { url: '/toolboxes/' + version + '/electric/' + slug + '.html' },
    src: { component: 'toolboxes', version, module: 'electric' }
  }
}

function build (pages) {
  const versions = [{ version: 'latest' }, { version: '0.109' }]
  const menus = {}
  for (const { version } of versions) {
    menus[version] = [{ items: [{
      url: '/toolboxes/' + version + '/electric/index.html',
      items: [{ content: 'Overview' }, { content: 'Configuration' }]
    }] }]
  }
  const context = new EventEmitter()
  context.getLogger = () => ({ debug () {}, info () {} })
  register.call(context)
  context.emit('navigationBuilt', {
    contentCatalog: {
      getComponent: () => ({ versions }),
      getPages: filter => pages.filter(filter)
    },
    navigationCatalog: { getNavigation: (name, version) => menus[version] }
  })
  return menus
}

describe('Toolbox navigation', () => {
  it('orders generated links independently of catalog order and preserves authored entries', () => {
    const pages = [
      page('Cell 10', 'ten'), page('cell 2', 'b'), page('Cell 2', 'a'),
      page('Probe', 'probe', 'manual, benchmark'), page('Hidden', 'hidden', 'other'),
      page('Archived cell', 'old', 'case', '0.109')
    ]
    const menus = build(pages)
    assert.deepEqual(build(pages.slice().reverse()), menus)
    const groups = menus.latest[0].items[0].items
    assert.deepEqual(groups.map(group => group.content),
      ['Overview', 'Configuration', 'Manuals', 'Benchmarks', 'Cases'])
    assert.deepEqual(groups[4].items.map(item => item.url),
      ['a', 'b', 'ten'].map(id => '/toolboxes/latest/electric/' + id + '.html'))
    const archive = menus['0.109'][0].items[0].items
    assert.deepEqual(archive[2].items, [
      { content: 'Archived cell', url: '/toolboxes/0.109/electric/old.html', urlType: 'internal' }
    ])
  })
})
