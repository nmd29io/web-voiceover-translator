# Build and release

CI builds the preview, checks syntax/metadata and reproducibility, runs the core/transport regression suite, then exercises the built bundle in Chromium. Browser API responses are mocked and do not use real service keys. Screenshots and the browser report are uploaded as a separate artifact.

The publish workflow runs after successful main-branch push builds or manual dispatch on main. It rebuilds and checks the exact source revision, requires a strictly newer numeric version, and writes only the public userscript via the GitHub contents API. Configure a fine-grained PAT restricted to nmd29io/web-voiceover-translator-release with Contents read/write as the private repo Actions secret RELEASE_TOKEN. Without the secret publication is skipped. Never paste a token into source or chat.

Live website and account checks remain separate from deterministic fixtures. Test changes on a review branch before promoting the tested commit to main.
