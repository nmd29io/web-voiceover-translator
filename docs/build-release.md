# Build and release

Run `node scripts/build.mjs` and `node scripts/check.mjs` before committing. GitHub Actions builds and syntax-checks the preview, verifies the committed dist matches source, and uploads a build artifact. The workflow has read-only permissions. Publishing to the public repository remains a separate explicit step; no cross-repository token is embedded or configured. Browser and Android tests remain manual.
