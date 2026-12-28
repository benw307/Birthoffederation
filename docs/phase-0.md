# Phase 0: reuse trial

Status: **done, waiting for the owner's decision.** The libGDX port was unavailable, so BotF2 was tried instead at the owner's request. Not all conditions passed. See `phase-0-report.md`.

Question: can the libGDX port supply the rules engine in a browser?

1. Get the source into `/vendor-trial/`, ignored by git. If Bitbucket is blocked, ask the owner to download it.
2. Confirm code, art and sound licenses. Stop if the code license is missing or different.
3. Build the unmodified desktop version.
4. Survey size, how far rules depend on screens, save format, and use of reflection, threads and files.
5. Try a gdx-teavm build. Fix small blockers and estimate large ones.
6. Time AI-only games on the largest map to turn 300 with 3 seeds. Profile the slowest turns.
7. Recommend reuse or the TypeScript build.

## Pass check

Reuse only if all four pass:

For BotF2:

- [x] The license allows it (code only; bundled libraries not checked).
- [ ] 50 turns complete in iPhone Safari (not tested).
- [x] The rules run without the old screens.
- [ ] Any slowdown has a fixable cause (not shown).

Whichever engine wins, the game design, look, speed targets and closing act in the spec apply, as amended by `spec-changes.md`.

## Checked before starting (2026-12-28)

- **Port source: not available from here.** Git access to `bitbucket.org/sarkanyi/bote-libgdx` is refused, and its pages return "410 Gone" or a CAPTCHA. Another public Bitbucket repo works, so Bitbucket itself is not blocked. The repo may have been deleted or made private; this is not confirmed. No mirror found. The owner could not open the link either.
- **Port license: not confirmed.** A search result says its itch.io page lists MPL 2.0. The license file has not been read.
- **gdx-teavm: available.** 1.7.1 is on Maven Central. Its README lists libGDX 1.14.2 and TeaVM 0.17.1.
- **Tools here:** Java 21, Gradle 8.14.9, Node 22, a virtual display, 4 cores, 15 GB memory. An older project may need an older Java or Gradle.
