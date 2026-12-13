# Antora Extensions by Feel++

[![npm version](https://img.shields.io/npm/v/@feelpp/antora-extensions/latest?label=npm)](https://www.npmjs.com/package/@feelpp/antora-extensions)

Feel++ extensions for Antora provide Lunr search, toolbox navigation, listings and Jupyter notebook export.

## Installation

Install the [latest stable release on npm](https://www.npmjs.com/package/@feelpp/antora-extensions) in the directory containing your Antora playbook.

```bash
npm install @feelpp/antora-extensions@latest
```

For a reproducible build, pin [`@feelpp/antora-extensions@1.0.1`](https://www.npmjs.com/package/@feelpp/antora-extensions/v/1.0.1) and commit the lockfile.

```bash
npm install --save-exact @feelpp/antora-extensions@1.0.1
```

## Extensions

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
