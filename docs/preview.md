# Preview v0.1.0

Build: `node scripts/build.mjs` (includes Node VM syntax check). The preview is separate from the legacy dist file. Test fixture: `python -m http.server 8000` from repository root, open `http://localhost:8000/tests/fixture.html`. Install preview in userscript manager; enable localhost access. For other HTTPS hosts add a specific @match manually. Native subtitle tracks only. No browser test has been run. Private repository updates require authentication; do not embed tokens.
