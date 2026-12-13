# Antora Extensions by Feel++

![NPM Version](https://img.shields.io/npm/v/%40feelpp%2Fantora-extensions)

A set of Antora extensions.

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

Releases are published from GitHub Actions using npm trusted publishing (OIDC); no npm access token is stored in the repository.

Before the first release, configure a trusted publisher for `@feelpp/antora-extensions` on npm with:

- Organization or user: `feelpp`
- Repository: `feelpp-antora-extensions`
- Workflow filename: `release.yml`
- Environment name: `npm`
- Allowed action: `npm publish`

The GitHub Actions workflow requires the `npm` environment and installs npm 11.5.1 because it supports OIDC trusted publishing. It publishes prereleases under the npm `next` dist-tag and stable versions under `latest`; it creates a matching GitHub prerelease when the version is a prerelease.

To publish a prerelease:

```bash
npm version prerelease --preid=rc
git push origin main --follow-tags
```

To publish a stable release, set the final version, create a `v<version>` tag, and push it.

```bash
npm version 1.0.0
git push origin main --follow-tags
```

Confirm the publication with:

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
