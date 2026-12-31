# @commitlint/read

Read commit messages from a specified range or disk

## Install

```sh
npm install --save @commitlint/read
```

## Signature

```ts
type Range = {
  /* Lower end of the commit range to read */
  from: string;
  /* Upper end of the commit range to read */
  to: string;
  /* Whether (boolean) to read from ./.git/COMMIT_EDITMSG or where to read from (string) */
  edit?: boolean | string;
  /* Limit commits to those affecting the specified path(s) */
  path?: string | string[];
};

read(range: Range) => Promise<string[]>

type Commit = {
  /* The commit message */
  message: string;
  /*
   * The commit author as `Name <email>`, or an empty string when the
   * author is not known, for example for an edit file
   */
  user: string;
};

readCommits(range: Range) => Promise<Commit[]>
```

## Import

```js
import read from "@commitlint/read";
```

## Examples

Consider to have a repository with two commits:

1. Initial commit
2. I did something

### Using `edit: true`

```js
const result = await read({ edit: true });
console.info(result);
// => ['I did something\n\n']
```

### Read last two commits

```js
const result = await read({ from: "HEAD~2" });
console.info(result);
// => ['I did something\n\n', 'Initial commit\n\n']
```

### Read commits within a range

```js
const result = await read({ from: "HEAD~2", to: "HEAD~1" });
console.info(result);
// => ['Initial commit\n\n']
```

### Read commit message from git gui file

```js
const result = await read({ edit: "./git/GITGUI_EDITMESSAGE" });
console.info(result);
// => ['I did something via git gui\n\n']
```

### Read commits affecting specific paths

```js
const result = await read({ from: "HEAD~2", path: "packages/a" });
console.info(result);
// => ['I did something\n\n']

const multi = await read({ from: "HEAD~2", path: ["packages/a", "packages/b"] });
```

### Read commits with their authors

`readCommits` returns the same messages as `read`, each with the author of
the commit. Pass `user` on to `lint` so ignore matchers can skip commits
from certain users.

```js
import { readCommits } from "@commitlint/read";
import lint from "@commitlint/lint";

const commits = await readCommits({ from: "HEAD~2" });
console.info(commits);
// => [
//   { message: 'I did something\n\n', user: 'ava <test@example.com>' },
//   { message: 'Initial commit\n\n', user: 'ava <test@example.com>' }
// ]

const reports = await Promise.all(
  commits.map((commit) =>
    lint(
      commit.message,
      {},
      {
        user: commit.user,
        ignores: [
          (message, user) => user.includes("49699333+dependabot[bot]@users.noreply.github.com"),
        ],
      },
    ),
  ),
);
```
