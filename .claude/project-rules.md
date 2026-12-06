# Project Rules for xmas-leds

## ⚠️ CRITICAL RULES - NEVER BREAK THESE

### 1. NOTHING IS "DONE" WITHOUT USER TESTING
This is a hardware project (LED control, camera, etc.) that MUST be tested on the actual hardware before it is considered done.

The user tests locally by checking out the PR branch, so a **draft PR** is the way to hand over work.

✅ **ALLOWED without asking** (once build/lint/test pass):
- Commit on the working branch (never on `main`)
- Push that branch and open a **draft** PR (or push more commits to an existing draft PR)

❌ **FORBIDDEN without explicit user approval after hardware testing:**
- Marking a PR "ready for review"
- Merging a PR, pushing to `main`
- Assuming code works because it compiles

✅ **REQUIRED:**
- Implement the feature/fix, check build/lint/test
- Push to a draft PR and tell the user what to test
- Wait for user to test on hardware
- Only mark the PR ready when the user confirms it works

### 2. User Has Already Reminded Me 5+ Times
If I commit without testing again, the user will lose trust in my ability to follow instructions.

## Commit messages: Conventional Commits

release-please reads the commit messages on `main` to compute the next version and the CHANGELOG
(see README, "Livraison"). Every commit (and every PR title) must use a Conventional Commits prefix:
`feat: …` (new feature, minor bump), `fix: …` (bug fix, patch bump), `feat!: …` (breaking, major),
`chore:`, `docs:`, `ci:`, `refactor:`, `test:` (no release). The description can stay in French.

Never merge the Release PR opened by release-please without the user's explicit approval:
merging it publishes the Docker image and deploys it.

## Workflow for Changes

1. **Implement** the requested changes (build/lint/test OK)
2. **Commit and push to a draft PR** (no need to ask)
3. **Inform** the user what to test
4. **WAIT** for user to test on their hardware
5. **ONLY THEN** mark the PR ready, if the user approves

## Example of Correct Interaction

```
Claude: "J'ai implémenté la fonctionnalité X (build/lint/test OK).
C'est poussé dans la PR brouillon #N. À tester sur l'arbre : ..."

User: *tests on hardware*

User: "Ça marche bien, passe la PR en ready"

Claude: *marks the PR ready for review*
```

## Why This Matters

This is a **physical LED Christmas tree project** with:
- Hardware dependencies (LEDs, camera)
- Real-time control requirements
- Docker deployment to specific hardware
- Cannot be fully tested in CI/CD

**Breaking hardware is expensive and time-consuming to debug.**

## Reminder to Future Claude

READ THIS FILE EVERY TIME before changing the state of a PR in this project.
Draft PR: fine without asking. Ready for review / merge / main:
ask yourself "Has the user tested this on their hardware and said OK?"
If the answer is no, DO NOT DO IT.
