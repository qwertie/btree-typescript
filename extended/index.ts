import BTree, { defaultComparator } from '../b+tree';
import type { BTreeWithInternals } from './shared';
import diffAgainst from './diffAgainst';
import forEachKeyInBoth from './forEachKeyInBoth';
import forEachKeyNotIn from './forEachKeyNotIn';
import intersect from './intersect';
import withoutRange from './withoutRange';
import type { KeyRange } from './withoutRange';
import subtract from './subtract';
import union from './union';
import { bulkLoadRoot } from './bulkLoad';

/**
 * An extended version of the `BTree` class that includes additional functionality
 * such as bulk loading, set operations, and diffing.
 * It is separated to keep the core BTree class small from a bundle size perspective.
 * Note: each additional functionality piece is available as a standalone function from the extended folder.
 * @extends BTree
 */
export class BTreeEx<K = any, V = any> extends BTree<K, V> {
  /**
   * Bulk loads a new `BTreeEx` from parallel arrays of sorted entries.
   * This reuses the same algorithm as `extended/bulkLoad`, but produces a `BTreeEx`.
   * Time and space complexity are O(n).
   * @param keys Keys to load, sorted by key in strictly ascending order.
   * @param values Values aligned with the supplied keys.
   * @param maxNodeSize The branching factor (maximum number of children per node).
   * @param compare Comparator to use. Defaults to the standard comparator if omitted.
   * @returns A fully built tree containing the supplied entries.
   * @throws Error if the entries are not strictly sorted or contain duplicate keys.
   */
  static bulkLoad<K, V>(
    keys: K[],
    values: V[],
    maxNodeSize: number,
    compare?: (a: K, b: K) => number
  ): BTreeEx<K, V> {
    const cmp = compare ?? (defaultComparator as unknown as (a: K, b: K) => number);
    const root = bulkLoadRoot<K, V>(keys, values, maxNodeSize, cmp);
    const tree = new BTreeEx<K, V>(undefined, cmp, maxNodeSize);
    const target = tree as unknown as BTreeWithInternals<K, V>;
    target._root = root;
    return tree;
  }

  /** See {@link BTree.clone}. */
  clone(): this {
    const source = this as unknown as BTreeWithInternals<K, V>;
    source._root.isShared = true;
    const result = new BTreeEx<K, V>(undefined, this._compare, this._maxNodeSize);
    const target = result as unknown as BTreeWithInternals<K, V>;
    target._root = source._root;
    return result as this;
  }

  /** See {@link BTree.greedyClone}. */
  greedyClone(force?: boolean): this {
    const source = this as unknown as BTreeWithInternals<K, V>;
    const result = new BTreeEx<K, V>(undefined, this._compare, this._maxNodeSize);
    const target = result as unknown as BTreeWithInternals<K, V>;
    target._root = source._root.greedyClone(force);
    return result as this;
  }

  /**
   * Computes the differences between `this` and `other`.
   * For efficiency, the diff is returned via invocations of supplied handlers.
   * The computation is optimized for the case in which the two trees have large amounts of shared data
   * (obtained by calling the `clone` or `with` APIs) and will avoid any iteration of shared state.
   * The handlers can cause computation to early exit by returning `{ break: R }`.
   * Neither collection should be mutated during the comparison (inside your callbacks), as this method assumes they remain stable.
   * Time complexity is O(N + M) in the worst case, but is linear in the number of nodes and entries visited after
   * shared subtrees have been skipped.
   * @param other The tree to compute a diff against.
   * @param onlyThis Callback invoked for all keys only present in `this`.
   * @param onlyOther Callback invoked for all keys only present in `other`.
   * @param different Callback invoked for all keys with differing values.
   * @returns The first `break` payload returned by a handler, or `undefined` if no handler breaks.
   * @throws Error if the supplied trees were created with different comparators.
   */
  diffAgainst<R>(
    other: BTree<K, V>,
    onlyThis?: (k: K, v: V) => { break?: R } | void,
    onlyOther?: (k: K, v: V) => { break?: R } | void,
    different?: (k: K, vThis: V, vOther: V) => { break?: R } | void
  ): R | undefined {
    return diffAgainst(this, other, onlyThis, onlyOther, different);
  }

  /**
   * Calls the supplied `callback` for each key/value pair shared by this tree and `other`, in sorted key order.
   * Neither tree is modified.
   *
   * Let `A` and `B` be the input sizes, `H` the larger tree height (counting a leaf as height 1),
   * and `S` the number of maximal contiguous runs of keys from one tree in the totally ordered
   * list of keys from both trees, in which a key present in both trees is listed once per tree
   * (so every shared key starts a new run, and `S` is at least the number of shared keys).
   * The runtime of this method is `O(min(A + B, S * H))`.
   * @param other The other tree to compare with this one.
   * @param callback Called for keys that appear in both trees. It can cause iteration to early exit by returning `{ break: R }`.
   * @returns The first `break` payload returned by the callback, or `undefined` if the walk finishes.
   * @throws Error if the two trees were created with different comparators.
   */
  forEachKeyInBoth<R = void>(
    other: BTree<K, V>,
    callback: (key: K, leftValue: V, rightValue: V) => { break?: R } | void
  ): R | undefined {
    return forEachKeyInBoth(this, other, callback);
  }

  /**
   * Calls the supplied `callback` for each key/value pair that exists in this tree but not in `other`
   * (set subtraction). The callback runs in sorted key order and neither tree is modified.
   *
   * Let `A` and `B` be the sizes of this tree and `other`, respectively,
   * `H` the larger tree height (counting a leaf as height 1), and `S` the number of maximal
   * contiguous runs of keys from one tree in the totally ordered list of keys from both trees,
   * in which a key present in both trees is listed once per tree (so every shared key starts
   * a new run, and `S` is at least the number of shared keys).
   * The runtime of this method is `O(min(A + B, A + S * H))`.
   * @param other Keys present in this tree will be omitted from the callback.
   * @param callback Invoked for keys unique to `this`. It can cause iteration to early exit by returning `{ break: R }`.
   * @returns The first `break` payload returned by the callback, or `undefined` if all qualifying keys are visited.
   * @throws Error if the trees were created with different comparators.
   */
  forEachKeyNotIn<R = void>(
    other: BTree<K, V>,
    callback: (key: K, value: V) => { break?: R } | void
  ): R | undefined {
    return forEachKeyNotIn(this, other, callback);
  }

  /**
   * Returns a new tree containing only keys present in both trees.
   * Neither tree is modified.
   *
   * Let `A` and `B` be the input sizes, `H` the larger tree height (counting a leaf as height 1),
   * and `S` the number of maximal contiguous runs of keys from one tree in the totally ordered
   * list of keys from both trees, in which a key present in both trees is listed once per tree
   * (so every shared key starts a new run, and `S` is at least the number of shared keys).
   * The runtime of this method is `O(min(A + B, S * H))`.
   * @param other The other tree to intersect with this one.
   * @param combineFn Called for keys that appear in both trees. Return the desired value.
   * @returns A new `BTreeEx` populated with the intersection.
   * @throws Error if the trees were created with different comparators.
   */
  intersect(other: BTreeEx<K, V>, combineFn: (key: K, leftValue: V, rightValue: V) => V): BTreeEx<K, V> {
    return intersect<BTreeEx<K, V>, K, V>(this, other, combineFn);
  }

  /**
   * Efficiently unions this tree with `other`, reusing subtrees wherever possible without modifying either input.
   *
   * Let `A` and `B` be the input sizes, `H` the larger tree height (counting a leaf as height 1),
   * and `S` the number of maximal contiguous runs of keys from one tree in the totally ordered
   * list of keys from both trees, in which a key present in both trees is listed once per tree
   * (so every shared key starts a new run, and `S` is at least the number of shared keys).
   * The runtime of this method is `O(min(A + B, S * H))`.
   * @param other The other tree to union with this one.
   * @param combineFn Called for keys that appear in both trees. Return the desired value, or `undefined` to omit the key.
   * @returns A new `BTreeEx` that contains the unioned key/value pairs.
   * @throws Error if the trees were created with different comparators or max node sizes.
   */
  union(other: BTreeEx<K, V>, combineFn: (key: K, leftValue: V, rightValue: V) => V | undefined): BTreeEx<K, V> {
    return union<BTreeEx<K, V>, K, V>(this, other, combineFn);
  }

  /**
   * Returns a new tree containing only the keys that are present in this tree but not `other` (set subtraction).
   * Neither input tree is modified.
   *
   * Let `A` and `B` be the input sizes, `H` the larger tree height (counting a leaf as height 1),
   * and `S` the number of maximal contiguous runs of keys from one tree in the totally ordered
   * list of keys from both trees, in which a key present in both trees is listed once per tree
   * (so every shared key starts a new run, and `S` is at least the number of shared keys).
   * The runtime of this method is `O(min(A + B, S * H))`.
   * Allocations are O(A) in the worst case, but disjoint subtrees from this tree are reused.
   * @param other The tree whose keys will be removed from the result.
   * @returns A new `BTreeEx` representing `this \ other`.
   * @throws Error if the trees were created with different comparators or max node sizes.
   */
  subtract(other: BTreeEx<K, V>): BTreeEx<K, V> {
    return subtract<BTreeEx<K, V>, K, V>(this, other);
  }

  /**
   * Returns a copy of this tree without the keys in the given range. This tree is not modified.
   *
   * Unlike `BTree.withoutRange`, which visits every removed key, this runs in `O(log(n))` time regardless of
   * how many keys are removed. Subtrees that lie entirely outside the range are shared with this tree rather
   * than copied.
   *
   * The range is either `low, high, includeHigh`, as in `BTree.withoutRange` (`low` is inclusive, and `high`
   * is inclusive only if `includeHigh`), or a {@link KeyRange} with a lower bound (`'>'` or `'>='`), an upper
   * bound (`'<'` or `'<='`), or both. A missing bound leaves that end of the range open:
   * `withoutRange({ '<': k })` removes every key before `k`, and `withoutRange({ '>': k })` removes every key
   * after `k`.
   * @param returnThisIfUnchanged If true, this tree itself is returned when the range contains no keys.
   * @returns A new `BTreeEx` without the keys in the range.
   * @throws Error if a {@link KeyRange} has no bounds, or has both `'>'` and `'>='` or both `'<'` and `'<='`.
   */
  withoutRange(low: K, high: K, includeHigh: boolean, returnThisIfUnchanged?: boolean): this;
  withoutRange(range: KeyRange<K>, returnThisIfUnchanged?: boolean): this;
  withoutRange(lowOrRange: any, highOrReturnThis?: any, includeHigh?: boolean, returnThisIfUnchanged?: boolean): this {
    if (arguments.length >= 3)
      return withoutRange(this, lowOrRange, highOrReturnThis, !!includeHigh, returnThisIfUnchanged);
    return withoutRange(this, lowOrRange, highOrReturnThis);
  }

  /** See {@link BTree.without}. Removing one key uses the core algorithm, which is faster for tiny ranges. */
  without(key: K, returnThisIfUnchanged?: boolean): this {
    return super.withoutRange(key, key, true, returnThisIfUnchanged);
  }
}

export interface BTreeEx<K = any, V = any> {
  /** See {@link BTree.with}. */
  with(key: K): BTreeEx<K, V | undefined>;
  with<V2>(key: K, value: V2, overwrite?: boolean): BTreeEx<K, V | V2>;
  with<V2>(key: K, value?: V2, overwrite?: boolean): BTreeEx<K, V | V2 | undefined>;
  /** See {@link BTree.withPairs}. */
  withPairs<V2>(pairs: [K, V | V2][], overwrite: boolean): BTreeEx<K, V | V2>;
  /** See {@link BTree.withKeys}. */
  withKeys(keys: K[], returnThisIfUnchanged?: boolean): BTreeEx<K, V | undefined>;
  /** See {@link BTree.mapValues}. */
  mapValues<R>(callback: (v: V, k: K, counter: number) => R): BTreeEx<K, R>;
}

export type { KeyRange } from './withoutRange';

export default BTreeEx;
