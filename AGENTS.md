# sorted-btree

This repo is the npm package `sorted-btree`: a B+ tree (`BTree` in `b+tree.ts`) that is largely compatible with the
standard `Map`. `extended/` holds optional extra operations, `sorted-array.ts` a simple sorted array used in
benchmarks, and `test/` the Jest tests. See readme.md for the API.

- `npm test` compiles with `tsc` and runs the tests.
- `npm run build` compiles and writes `b+tree.min.js`; `npm run sizes` reports the minified sizes.
- `npm run benchmark` runs the benchmarks.

## Prime directives

- Goals: succinct, elegant code that stays small when compiled or minified, uses system resources efficiently at run
  time, communicates intent clearly, is flexible and extensible, and above all is convenient for developers to use.
  When you see a more well-rounded solution, suggest it.
- This package has users: keep the public API backward-compatible unless the user approves a breaking change.
- To give reviewers a simpler diff, avoid unnecessary changes during tasks.
