# Preview v0.1.28

`npm run build` generates `dist/web-voiceover-translator-preview.user.js` and validates its syntax. This is the current bundle; `dist/web-voiceover-translator.user.js` remains the historical baseline.

`npm test` runs isolated core, registry, translation, transport, adaptive sync, ducking and background lifecycle regressions. Fake-clock checks cover cooldown/probe timing and a simulated three-hour background run; they are not a three-hour physical-device test. After installing Playwright Chromium, `npm run test:browser` serves the review fixture and exercises the complete bundle with mocked API responses and real HTML media elements. It writes screenshots and a report to `test-results/`. CI uploads these as `review-browser-checks`.

For a manual userscript-manager check, serve the repository locally and open `tests/fixture.html`; install the preview and enable localhost access. That original fixture uses a public media URL. The automated review fixture loads its own userscript/GM mocks and must not also have a second copy injected by a userscript manager.

Website-specific behavior, userscript sandbox differences, account credentials, quotas and external API availability still require verification in the user's actual browser. Hidden/freeze lifecycle states in the browser fixture are simulated; actual Android screen locking and browser process suspension require a device check.
