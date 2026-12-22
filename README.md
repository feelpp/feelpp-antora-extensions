# Antora Extensions by Feel++

[![npm version](https://img.shields.io/npm/v/@feelpp/antora-extensions/latest?label=npm)](https://www.npmjs.com/package/@feelpp/antora-extensions)

Feel++ extensions for Antora provide a cited works index, Pagefind and Lunr search, toolbox navigation, listings and Jupyter notebook export.

## Installation

Install the [latest stable release on npm](https://www.npmjs.com/package/@feelpp/antora-extensions) in the directory containing your Antora playbook.

```bash
npm install @feelpp/antora-extensions@latest
```

For a reproducible build, pin [version 1.3.0](https://www.npmjs.com/package/@feelpp/antora-extensions/v/1.3.0) and commit the lockfile.

```bash
npm install --save-exact @feelpp/antora-extensions@1.3.0
```

## Extensions

### Cited works across the site

The optional cited-by index answers two questions for each work. Which pages cite it, and where does each citation occur?
It runs after AsciiDoc conversion and before Antora applies the UI.
The page title links to the bibliography entry. Each occurrence links to the corresponding passage.

Add the standalone extension alongside the site's existing Antora extensions.
Register the citation macros separately under `asciidoc.extensions` using
[`@feelpp/asciidoctor-extensions`](https://www.npmjs.com/package/@feelpp/asciidoctor-extensions/v/1.2.0) 1.2.0 or later.
These macros require Node.js 22.12 or later and the component's reviewed CSL JSON partial.

```bash
npm install --save-exact @feelpp/asciidoctor-extensions@1.2.0
```

```yaml
antora:
  extensions:
    - '@feelpp/antora-extensions/src/cited-by'
asciidoc:
  extensions:
    - '@feelpp/asciidoctor-extensions/src/citations'
```

Create a published page, for example `modules/ROOT/pages/cited-by.adoc`.
A single index summarizes citations across the site. When several versions
provide an index, each index summarizes the pages in its own version,
including pages from other components of that version.
Only one index page may exist for each version.
Add `* xref:cited-by.adoc[Cited works]` to its module's navigation.

```asciidoc
= Cited works
:page-cited-by:

Select a page to see its reference or an occurrence to read the passage.
```

Antora appends the index to that page and keeps its introduction and normal layout.
The standalone extension registers before Pagefind captures the converted articles.
It reads only rendered citation links paired with return links in the page bibliography.
It skips unpublished pages, error pages, pages marked `:page-noindex:` or `:page-robots: noindex`, and literal examples.
No browser script, network request, or additional copy of the bibliography is required.

Matching DOI links identify the same work across components and versions included in an index, even with different editorial keys.
For other works the index uses the published HTTPS source URL when available.
Otherwise the key is local to the component and version.
If notices differ for a shared identifier, the first page in published URL order supplies the displayed notice.
Repeated calls count as one citing page with a link for every occurrence.
Without the standalone extension, page-level citations and return links continue to work independently.

### Toolbox navigation

The extension appends tag lists to each matching Toolbox module. Within
Manuals, Benchmarks and Cases, titles follow English alphabetical order
with numbers in sequence (Case 2 before Case 10). The published URL breaks
ties, so the order of the content sources cannot change pagination.
Each edition has its own lists. Entries written in the navigation file
keep their positions.

### Pagefind full-text search

With [Feel++ Antora UI](https://github.com/feelpp/antora-ui) 0.57.0 or later, set
`pagefind: true` to select Pagefind in place of the default Lunr generator.
Pagefind indexes converted articles during the build and publishes the search files
under `pagefind/`. The browser requests the fragments it needs for a query.
Publish the entire output directory, including the worker and WebAssembly files.

```yaml
antora:
  extensions:
    - require: '@feelpp/antora-extensions'
      pagefind: true
```

For an aggregated site, the following optional settings keep retired manuals searchable
and put current editions first. Antora identifies the latest stable version of each
component. Use `archive_components` when a retired manual still has its own `latest`.
Leave out `force_language` for separate language indexes. Set it to one language
when a single search must include articles in several languages.

```yaml
antora:
  extensions:
    - require: '@feelpp/antora-extensions'
      pagefind:
        archive_components: [toolboxes-old, cases-old]
        force_language: en
      jupyter: false
```

Use `jupyter: false` only if another collector already produces the notebooks or the
site does not need course notebook generation. The default keeps it enabled.
A site that only needs search can register `@feelpp/antora-extensions/src/pagefind`
on its own. Register one search provider per build.

Pagefind uses the published Antora URLs. Results carry component, version and release
filters, with links to other editions of the same module and page. The generator skips
redirects, error pages, unpublished pages and pages marked `:page-noindex:` or
`<meta name="robots" content="noindex">`. Keep npm's optional platform packages
installed on the build host so that Pagefind can run its native indexer.

### Lunr Search Index

The extension writes `search-index.json` in the Antora output directory after publication.
The browser uses these documents to build a Lunr index on the first search.

#### Usage

The full `@feelpp/antora-extensions` package already registers Lunr. Configure it once in `site.yml`.
To generate only the search index, use `@feelpp/antora-extensions/src/lunr` as the module name instead.

```yaml
antora:
  extensions:
    - require: '@feelpp/antora-extensions'
      lunr:
        indexFile: search-index.json
        maxContentLength: 1000
        minContentLength: 50
        debug: false
```

These are the defaults. The generator parses each page once, removes navigation and toolbars,
and skips `404.html`, refresh redirects and pages marked `noindex`.
Result URLs preserve the pathname in `site.url`. For example, a site at
`https://example.org/project/` receives results under `/project/`.

#### Large manuals

Set `maxContentLength` to include words that occur deep in a page. For example, `50000`
keeps up to 50,000 characters per document. Set `minContentLength` to `1` to include
short pages. Check the compressed JSON size and first search time on a representative
device when increasing these limits.

## Releases

The [release workflow](.github/workflows/release.yml) runs when a `v<version>` tag is pushed.
It tests the package, publishes to npm with provenance and creates a matching GitHub release.
Stable versions use the npm `latest` tag. Prereleases use `next` and appear as prereleases on GitHub.

GitHub Actions uses npm 11.5.1 and trusted publishing (OIDC) without a stored npm token.
The trusted publisher for `@feelpp/antora-extensions` uses these settings.

- Organization or user: `feelpp`
- Repository: `feelpp-antora-extensions`
- Workflow filename: `release.yml`
- Environment name: `npm`
- Allowed action: `npm publish`

To prepare a patch release, run `npm version patch --no-git-tag-version`.
For a release candidate, use `npm version prerelease --preid=rc --no-git-tag-version`.
Review the changes to `package.json` and `package-lock.json` together. Once the changes
are merged and CI passes, tag the tested commit on `main` with `v` followed by the exact
version from `package.json`. After the workflow finishes, check the published versions.

```bash
npm view @feelpp/antora-extensions dist-tags
```

## Listing

### UI assumptions

This extension relies on a contract with the UI in order to minimize the configuration the user must perform to get the extension working.

#### Environment variable

When this extension is enabled, it sets the `SITE_LISTING_EXTENSION_ENABLED` environment variable to the value `true`.
This variable is available to the UI templates as `env.SITE_LISTING_EXTENSION_ENABLED`.
The existence of this variable informs the UI template that the listing extension is enabled.
When this variable is set, the UI is expected to add certain elements to support the extension.

#### Listing styles

This package provides additional CSS to style the listing results (`data/css/listing.css`).
The creator of the UI can either bundle those styles or reference them (for instance in `head-styles.hbs`):

```hbs
{{#if env.SITE_LISTING_EXTENSION_ENABLED}}
    <link rel="stylesheet" href="{{{uiRootPath}}}/css/listing.css">
{{/if}}
```
