# Build and release

CI builds and validates the preview. The publish workflow runs after successful main-branch push builds or manual dispatch on main. It rebuilds and checks the exact source revision, requires a strictly newer numeric version, and writes only the public userscript via the GitHub contents API. Configure a fine-grained PAT restricted to nmd29io/web-voiceover-translator-release with Contents read/write as the private repo Actions secret RELEASE_TOKEN. Without the secret publication is skipped. Never paste a token into source or chat. Browser tests remain manual.
