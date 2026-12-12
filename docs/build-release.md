# Build and release

CI builds the preview, checks syntax/metadata and reproducibility, runs the core/transport regression suite, and uploads the preview userscript. Playwright and browser tests are not part of the default CI or release workflow. Existing browser fixtures remain available for manual use.

The publish workflow runs after successful main-branch push builds or manual dispatch on main. It rebuilds and checks the exact source revision, requires a strictly newer numeric version, and writes only the public userscript via the GitHub contents API. Configure a fine-grained PAT restricted to nmd29io/web-voiceover-translator-release with Contents read/write as the private repo Actions secret RELEASE_TOKEN. Without the secret publication is skipped. Never paste a token into source or chat.

Live website and account checks remain separate from deterministic fixtures. Prefer direct main commits when appropriate, with the existing CI checks and automatic publication.
