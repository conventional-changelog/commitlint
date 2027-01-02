> Lint commit messages

# commitlint

Yeay! You want to contribute to commitlint. That's amazing!
To smoothen everyone's experience involved with the project please take note of the following guidelines and rules.

## Found an Issue?

Thank you for reporting any issues you find. We do our best to test and make commitlint as solid as possible, but any reported issue is a real help.

> commitlint issues

Please follow these guidelines when reporting issues:

- Provide a title in the format of `<Error> when <Task>`
- Tag your issue with the tag `bug`
- Provide a short summary of what you are trying to do
- Provide the log of the encountered error if applicable
- Provide the exact version of commitlint. Check `npm ls @commitlint/cli` when in doubt
- Be awesome and consider contributing a [pull request](#want-to-contribute)

## Want to contribute?

You consider contributing changes to commitlint – we dig that!
Please consider these guidelines when filing a pull request:

> commitlint pull requests

- Follow the [Coding Rules](#coding-rules)
- Follow the [Commit Rules](#commit-rules)
- Make sure you rebased the current master branch when filing the pull request
- Keep a clear commit history: squash incidental/WIP commits, but for features and bug fixes follow [Test-driven development](#test-driven-development) — a failing-test commit, then the implementation
- Provide a short title with a maximum of 100 characters
- Provide a more detailed description containing
  _ What you want to achieve
  _ What you changed
  _ What you added
  _ What you removed

### Working with maintainers

A pull request is driven by its author. When you receive review feedback — whether from a maintainer or an automated reviewer — please either address it or reply explaining why you'd skip it, so the PR can keep moving. If anything is unclear, just ask; we're happy to help.

### AI-assisted contributions

AI tools are welcome, and this repo has an [AGENTS.md](../AGENTS.md) for them. A person is still responsible for every pull request:

- Open it yourself, and read and run the change before you do.
- Make sure the description is true: any output you show comes from a real run.
- Answer review questions yourself.

We close pull requests that look like they come from an unattended agent, or from an account that opens pull requests across many projects at once, without reviewing them.

### Coding Rules

To keep the code base of commitlint neat and tidy the following rules apply to every change

> Coding standards

- `oxfmt` is king
- Favor micro library over swiss army knives (rimraf, ncp vs. fs-extra)
- Be awesome

### Commit Rules

To help everyone with understanding the commit history of commitlint the following commit rules are enforced.
To make your life easier commitlint is commitizen-friendly and provides the npm run-script `commit`.

> Commit standards

- [conventional-changelog](https://github.com/conventional-changelog/commitlint/tree/master/%40commitlint/prompt)
- husky commit message hook available
- present tense
- maximum of 100 characters
- message format of `$type($scope): $message`

### Environment setup

> [!IMPORTANT]
> **Upgrading from a pre-pnpm clone?**
> This repo switched from yarn to pnpm. If your local checkout predates that,
> run a one-time cleanup before `pnpm install`:
>
> ```sh
> rm -rf node_modules @commitlint/*/node_modules @packages/*/node_modules @alias/*/node_modules
> # If you have an open PR with yarn.lock changes, rebase onto master
> # and regenerate pnpm-lock.yaml with `pnpm install`.
> ```

This project uses `pnpm`, so be sure that it is available in your shell environment.
The required version is pinned in `package.json` (`packageManager` field); the
easiest ways to install it are:

- [mise](https://mise.jdx.dev/): `mise install` (uses `.mise.toml`)
- [direct install](https://pnpm.io/installation)

After cloning the repo run

```sh
pnpm install
```

### Testing

From the project root directory, use the following commands to run the test suite

```sh
pnpm build
pnpm test
```

### Test-driven development

For features and bug fixes we follow [test-driven development](https://martinfowler.com/bliki/TestDrivenDevelopment.html) ("red, green, refactor"): write a test that fails because the behavior doesn't exist yet, then write the code that makes it pass.

Please mirror this in your pull request with two commits:

1. **Tests first** — add tests for the new behavior. On their own they must fail (CI red), which proves they actually exercise the change.
2. **Implementation** — add the code that makes them pass (CI green).

Make sure the test commit fails for the _right reason_ — a failing assertion, not a build error — and that each test would pass only _with_ your change. A test that passes without the implementation isn't testing it.

```sh
# commit 1 — failing tests (CI red)
git commit -m "test: cover <behavior>"

# commit 2 — implementation (CI green)
git commit -m "feat(<scope>): <behavior>"
```

### Documentation updates

Documentation uses `vitepress`.
To run and edit the documentation locally run:

```sh
pnpm docs-dev
```

To have a preview of the deployed doc run:

```sh
pnpm docs-build
pnpm docs-preview
```

For more information refer to [vitepress documentation](https://vitepress.dev).

## Package dependency overview

![commitlint-dependencies](https://user-images.githubusercontent.com/4248851/58385093-34b79780-7feb-11e9-8f27-bffc4aca3eba.png)

(Partly outdated)

## Publishing a release

Releases are published from GitHub Actions with [npm trusted publishing](https://docs.npmjs.com/trusted-publishers), so no npm token or one-time password is needed.

1. Run the [Release PR workflow](https://github.com/conventional-changelog/commitlint/actions/workflows/release-pr.yml) on `master`. Leave `bump` on `conventional` to pick the version from the commits since the last tag, or choose `patch`, `minor` or `major`. `prerelease` makes a `-next.N` version on the `next` dist-tag, and `graduate` turns a prerelease into the stable version.
1. It opens a `chore(release): vX.Y.Z` pull request with the version bumps and changelogs. While it is open, every push to `master` regenerates it, so it always contains everything that was merged. It keeps the bump it was opened with: opened with `patch`, it stays a patch release after a `feat` is merged. To change the bump, run the workflow again with another `bump`. Review it.
1. Merge it with "Merge when ready" while no other pull request is in the merge queue. The queue merges several pull requests at once, and one merged together with the release PR can end up in the release without a changelog entry or a version bump. This starts the [Release workflow](https://github.com/conventional-changelog/commitlint/actions/workflows/release.yml).
1. Approve its deployment to the `release` environment: open the run and click "Review deployments". The workflow then publishes every package version that is not on npm yet, tags the commit, creates the GitHub release and, for stable versions, starts the container build.
1. Check the GitHub release notes. They are GitHub's generated notes sorted by commit type, without the chores by bots (`scripts/release-notes.js`). Edit the release if something needs a manual touch, such as a heads-up for a major version.
1. Post in the [commitlint Slack-channel][12]

If publishing fails part way, fix the cause and run the Release workflow again from the Actions tab. It releases the commit that last changed `lerna.json`, only publishes what is still missing, and stops once the GitHub release exists. If only the container build failed, run the container build workflow on the release tag.

If npm refuses the trusted publishing token (`404 … package not found` in the publish log), run the Release workflow with `check-oidc` ticked. It publishes nothing: it prints what the GitHub token tells npm and tries the token exchange for three packages.

### Publishing by hand

Only needed if the workflows can't be used. `pnpm run publish` versions, tags and pushes on its own, without a release PR. For a package that is not on npm yet, see [Publishing (new) packages for the first time](#publishing-new-packages-for-the-first-time) instead.

```sh
npm login
mise install
```

- [mise](https://mise.jdx.dev/)

```sh
pnpm clean
pnpm install
pnpm build
pnpm test
pnpm run publish --otp <one-time password>
```

If something in between fails you can use `lerna publish from-package` to publish anything that has not been published yet, or publish single packages:

```sh
npm publish <package-name> --tag [`latest` | `next` | `[release-vXX(BRANCH)]`] --otp <one-time password>
```

Depending on the state of the packages you might need to run `npm pack` in each failed package and then publish it.

#### Publishing (new) packages for the first time

```sh
npm publish [PACKAGE_NAME] --access public
```

From within the folder first i.e. `cd @commitlint/new-packages`.

Trusted publishing can only be set up for a package that already exists on npm. Then let the Release workflow publish its next versions (npm 11.15 or newer). npm expires an entry that has no successful publish within 48 hours: it still shows in `npm trust list`, but publishing fails with `404 … package not found`. So create it right before the release that publishes a new version of the package:

```sh
npm trust github [PACKAGE_NAME] --file release.yml --repo conventional-changelog/commitlint --env release --allow-publish
```

#### Move `next` to `latest`

```sh
npm login
```

```sh
npx lerna exec --no-bail --no-private --no-sort --stream -- '[ -n "$(npm v . dist-tags.next)" ] && npm dist-tag add ${LERNA_PACKAGE_NAME}@$(npm v . dist-tags.next) latest --otp <one-time password>'
```

Remove next:

```sh
npx lerna exec --no-bail --no-private --no-sort --stream -- '[ -n "$(npm v . dist-tags.next)" ] && npm dist-tag rm ${LERNA_PACKAGE_NAME} next --otp <one-time password>'
```
