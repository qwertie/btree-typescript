import BTree, { BNode, BNodeInternal } from '../b+tree';
import BTreeEx from '../extended';
import withoutRange, { invalidKeyRangeErrorMsg } from '../extended/withoutRange';
import type { KeyRange } from '../extended/withoutRange';
import type { BTreeWithInternals } from '../extended/shared';
import MersenneTwister from 'mersenne-twister';
import {
  compareNumbers,
  forEachFuzzCase,
  populateFuzzTrees,
  randomInt,
  SetOperationFuzzSettings,
  TreeEntries
} from './shared';

type Range = KeyRange<number>;
type LowerKind = '>' | '>=' | undefined;
type UpperKind = '<' | '<=' | undefined;
const LOWER_KINDS: LowerKind[] = ['>=', '>', undefined];
const UPPER_KINDS: UpperKind[] = ['<', '<=', undefined];

const seq = (from: number, toExclusive: number, step = 1) => {
  const out: number[] = [];
  for (let k = from; k < toExclusive; k += step)
    out.push(k);
  return out;
};
const entriesOf = (keys: number[]): TreeEntries => keys.map((k) => [k, k * 10]);
const buildTree = (entries: TreeEntries, maxNodeSize: number) =>
  new BTreeEx<number, number>(entries, compareNumbers, maxNodeSize);

/** Builds a range from bound kinds; at least one kind must be defined. */
const makeRange = (lowerKind: LowerKind, lower: number, upperKind: UpperKind, upper: number): Range => {
  const r: { [bound: string]: number } = {};
  if (lowerKind !== undefined)
    r[lowerKind] = lower;
  if (upperKind !== undefined)
    r[upperKind] = upper;
  return r as unknown as Range;
};

const isRemoved = (key: number, range: Range) => {
  const r = range as { '>'?: number, '>='?: number, '<'?: number, '<='?: number };
  const gt = r['>'], gte = r['>='], lt = r['<'], lte = r['<='];
  return (gt === undefined || key > gt) && (gte === undefined || key >= gte) &&
    (lt === undefined || key < lt) && (lte === undefined || key <= lte);
};

const expectedWithout = (entries: TreeEntries, range: Range) =>
  entries.filter(([key]) => !isRemoved(key, range));

/**
 * Runs withoutRange and validates the result against a filtered copy of the input's entries.
 * Callers are responsible for checking that the input is unchanged (see `expectUnchanged`).
 */
const expectWithout = (tree: BTreeEx<number, number>, range: Range, entries: TreeEntries = tree.toArray()) => {
  const result = tree.withoutRange(range);
  result.checkValid(true);
  expect(result.toArray()).toEqual(expectedWithout(entries, range));
  expect(result).not.toBe(tree);
  expect(result.maxNodeSize).toBe(tree.maxNodeSize);
  expect(result._compare).toBe(tree._compare);
  return result;
};

const expectUnchanged = (tree: BTreeEx<number, number>, entries: TreeEntries) => {
  tree.checkValid(true);
  expect(tree.toArray()).toEqual(entries);
};

const collectNodes = <K, V>(tree: BTree<K, V>) => {
  const nodes = new Set<BNode<K, V>>();
  const visit = (node: BNode<K, V>) => {
    nodes.add(node);
    if (!node.isLeaf)
      (node as BNodeInternal<K, V>).children.forEach(visit);
  };
  visit((tree as unknown as BTreeWithInternals<K, V>)._root);
  return nodes;
};

const treeHeight = <K, V>(tree: BTree<K, V>) => {
  let node = (tree as unknown as BTreeWithInternals<K, V>)._root;
  let height = 1;
  while (!node.isLeaf) {
    node = (node as BNodeInternal<K, V>).children[0];
    height++;
  }
  return height;
};

describe.each([32, 10, 5, 4])('BTreeEx withoutRange tests with fanout %i', (maxNodeSize) => {
  const buildTreeForFanout = (entries: TreeEntries) => buildTree(entries, maxNodeSize);

  // [name, keys, range, expected keys]
  const BASIC_CASES: Array<[string, number[], Range, number[]]> = [
    ['empty tree', [], { '>=': 1, '<': 5 }, []],
    ["'>=' and '<'", [1, 2, 3, 4, 5], { '>=': 2, '<': 4 }, [1, 4, 5]],
    ["'>=' and '<='", [1, 2, 3, 4, 5], { '>=': 2, '<=': 4 }, [1, 5]],
    ["'>' and '<'", [1, 2, 3, 4, 5], { '>': 2, '<': 4 }, [1, 2, 4, 5]],
    ["'>' and '<='", [1, 2, 3, 4, 5], { '>': 2, '<=': 4 }, [1, 2, 5]],
    ['bounds between keys', [10, 20, 30, 40], { '>': 15, '<=': 35 }, [10, 40]],
    ["only '<'", [1, 2, 3, 4], { '<': 3 }, [3, 4]],
    ["only '<='", [1, 2, 3, 4], { '<=': 3 }, [4]],
    ["only '>='", [1, 2, 3, 4], { '>=': 3 }, [1, 2]],
    ["only '>'", [1, 2, 3, 4], { '>': 3 }, [1, 2, 3]],
    ['an explicitly undefined bound is open', [1, 2, 3, 4], { '>=': undefined, '<': 3 }, [3, 4]],
    ["'>' the max key", [1, 2, 3], { '>': 3 }, [1, 2, 3]],
    ['range covering all keys', [1, 2, 3], { '>=': 1, '<=': 3 }, []],
    ['range before all keys', [5, 6], { '>=': 1, '<': 5 }, [5, 6]],
    ['range after all keys', [5, 6], { '>': 6, '<=': 9 }, [5, 6]],
    ['range in a gap between keys', [5, 10], { '>': 5, '<': 10 }, [5, 10]],
    ["'>=' equal to '<='", [1, 2, 3], { '>=': 2, '<=': 2 }, [1, 3]],
    ['equal bounds with one exclusive', [1, 2, 3], { '>=': 2, '<': 2 }, [1, 2, 3]],
    ['lower bound above upper bound', [1, 2, 3], { '>=': 3, '<=': 1 }, [1, 2, 3]],
  ];

  BASIC_CASES.forEach(([name, keys, range, expected]) => {
    it(`withoutRange: ${name}`, () => {
      const entries = entriesOf(keys);
      const tree = buildTreeForFanout(entries);
      expect(expectWithout(tree, range).keysArray()).toEqual(expected);
      expectUnchanged(tree, entries);
    });
  });

  const SIZES = [1, 2, maxNodeSize - 1, maxNodeSize, maxNodeSize + 1, 3 * maxNodeSize, 1000];
  SIZES.forEach((size) => {
    it(`withoutRange handles every kind of bound over a tree of size ${size}`, () => {
      // Even keys, so odd bounds fall between keys
      const entries = entriesOf(seq(0, size * 2, 2));
      const tree = buildTreeForFanout(entries);
      const bounds = size <= 40
        ? seq(-2, size * 2 + 2, size <= 20 ? 1 : 3)
        : [-1, 0, 1, 7, size - 1, size, size + 1, size * 2 - 2, size * 2 + 1];
      for (const lowerKind of LOWER_KINDS) {
        for (const upperKind of UPPER_KINDS) {
          if (lowerKind === undefined && upperKind === undefined)
            continue;
          for (const lower of lowerKind === undefined ? [0] : bounds) {
            for (const upper of upperKind === undefined ? [0] : bounds)
              expectWithout(tree, makeRange(lowerKind, lower, upperKind, upper), entries);
          }
        }
      }
      expectUnchanged(tree, entries);
    });
  });

  it('withoutRange result and input can be mutated independently', () => {
    const entries = entriesOf(seq(0, 1000));
    const tree = buildTreeForFanout(entries);
    const result = tree.withoutRange({ '>=': 200, '<': 700 });
    const resultEntries = result.toArray();
    for (let k = 0; k < 1000; k += 3) {
      result.set(k, -k);
      result.delete(k + 1);
    }
    expectUnchanged(tree, entries);

    const result2 = tree.withoutRange({ '>=': 200, '<': 700 });
    for (let k = 0; k < 1000; k += 7)
      tree.set(k, -1);
    expectUnchanged(result2, resultEntries);
  });

  it('withoutRange reuses subtrees outside the range and only creates nodes along the range boundaries', () => {
    const tree = buildTreeForFanout(entriesOf(seq(0, 20000)));
    const entries = tree.toArray();
    const height = treeHeight(tree);
    const sourceNodes = collectNodes(tree);
    const cases: Range[] = [{ '>=': 5000, '<': 15000 }, { '>': 7, '<=': 19990 }, { '<': 12345 }, { '>': 9876 }, { '>=': 10000, '<=': 10001 }];
    for (const range of cases) {
      const result = expectWithout(tree, range, entries);
      const resultNodes = collectNodes(result);
      let created = 0;
      resultNodes.forEach((node) => { if (!sourceNodes.has(node)) created++; });
      // Only nodes along the two boundary paths (plus any splits during reconstruction) are new.
      expect(created).toBeLessThanOrEqual(6 * (height + 1));
      if (result.size >= 4 * maxNodeSize)
        expect(resultNodes.size - created).toBeGreaterThan(0);
    }
    expectUnchanged(tree, entries);
  });
});

describe('BTreeEx withoutRange input/output validation', () => {
  const tree = buildTree(entriesOf(seq(0, 10)), 4);

  const INVALID_RANGES: Array<[string, object]> = [
    ['no bounds', {}],
    ['only undefined bounds', { '>=': undefined, '<': undefined }],
    ["both '>' and '>='", { '>': 1, '>=': 1 }],
    ["both '<' and '<='", { '<': 5, '<=': 5 }],
  ];
  INVALID_RANGES.forEach(([name, invalid]) => {
    it(`withoutRange throws for a range with ${name}`, () => {
      expect(() => tree.withoutRange(invalid as Range)).toThrow(invalidKeyRangeErrorMsg);
    });
  });

  it('withoutRange preserves the input tree type', () => {
    expect(tree.withoutRange({ '>=': 1 })).toBeInstanceOf(BTreeEx);
    const plain = new BTree<number, number>(tree.toArray(), compareNumbers, 4);
    const result = withoutRange(plain, { '>=': 1 });
    expect(result).toBeInstanceOf(BTree);
    expect(result).not.toBeInstanceOf(BTreeEx);
  });

  it('withoutRange(low, high, includeHigh) matches the core BTree.withoutRange', () => {
    const plain = new BTree<number, number>(tree.toArray(), compareNumbers, 4);
    for (const includeHigh of [false, true]) {
      for (const [low, high] of [[2, 7], [3, 3], [-5, 4], [6, 50], [7, 2], [2.5, 2.7]]) {
        const expected = plain.withoutRange(low, high, includeHigh).toArray();
        const result = tree.withoutRange(low, high, includeHigh);
        result.checkValid(true);
        expect(result).toBeInstanceOf(BTreeEx);
        expect(result.toArray()).toEqual(expected);
        expect(withoutRange(plain, low, high, includeHigh).toArray()).toEqual(expected);
      }
    }
  });

  it('withoutRange returns the input only if returnThisIfUnchanged and nothing is removed', () => {
    expect(tree.withoutRange({ '>': 2.5, '<': 2.7 }, true)).toBe(tree);
    expect(tree.withoutRange(2.5, 2.7, false, true)).toBe(tree);
    expect(tree.withoutRange({ '>': 9 }, true)).toBe(tree);
    expect(tree.withoutRange({ '>': 2.5, '<': 2.7 })).not.toBe(tree);
    expect(tree.withoutRange(2.5, 2.7, false)).not.toBe(tree);
    expect(tree.withoutRange({ '>=': 2, '<': 3 }, true).keysArray()).toEqual([0, 1, 3, 4, 5, 6, 7, 8, 9]);
    expect(tree.withoutRange(2, 3, true, true).keysArray()).toEqual([0, 1, 4, 5, 6, 7, 8, 9]);
  });

  it('without(key) still works on BTreeEx', () => {
    const result = tree.without(3);
    expect(result).toBeInstanceOf(BTreeEx);
    expect(result.keysArray()).toEqual([0, 1, 2, 4, 5, 6, 7, 8, 9]);
    expect(tree.without(3.5, true)).toBe(tree);
  });
});

describe('BTreeEx withoutRange fuzz tests', () => {
  const FUZZ_SETTINGS: SetOperationFuzzSettings = {
    branchingFactors: [4, 5, 32],
    ooms: [2, 3],
    fractionsPerOOM: [0.1, 0.5, 1],
    removalChances: [0, 0.01, 0.1]
  };
  const RANGES_PER_CASE = 40;

  const FUZZ_TIMEOUT_MS = 30_000;
  jest.setTimeout(FUZZ_TIMEOUT_MS);

  const rng = new MersenneTwister(0x0317);

  // Bounds span slightly beyond the key space and land on keys or between them.
  const randomBound = (size: number) => randomInt(rng, size + 4) - 2 + (rng.random() < 0.5 ? 0 : 0.5);
  const randomRange = (size: number): Range => {
    const lowerKind = rng.random() < 0.5 ? '>=' : '>';
    const upperKind = rng.random() < 0.5 ? '<' : '<=';
    const roll = rng.random();
    if (roll < 0.1)
      return makeRange(undefined, 0, upperKind, randomBound(size));
    if (roll < 0.2)
      return makeRange(lowerKind, randomBound(size), undefined, 0);
    const a = randomBound(size), b = randomBound(size);
    // Mostly well-ordered ranges, with some reversed (empty) ones
    const [lower, upper] = roll < 0.9 ? [Math.min(a, b), Math.max(a, b)] : [Math.max(a, b), Math.min(a, b)];
    return makeRange(lowerKind, lower, upperKind, upper);
  };

  forEachFuzzCase(FUZZ_SETTINGS, ({ maxNodeSize, size, fractionA, removalChance, removalLabel }) => {
    it(`branch ${maxNodeSize}, size ${size}, fraction ${fractionA.toFixed(2)}, removal ${removalLabel}`, () => {
      const tree = new BTreeEx<number, number>([], compareNumbers, maxNodeSize);
      const [entries] = populateFuzzTrees(
        [{ tree, fraction: fractionA, removalChance }],
        { rng, size, compare: compareNumbers, maxNodeSize }
      );

      for (let i = 0; i < RANGES_PER_CASE; i++)
        expectWithout(tree, randomRange(size), entries);

      // Chain withoutRange calls on results (which share nodes with their inputs), interleaved with mutations.
      let current = tree;
      for (let i = 0; i < RANGES_PER_CASE && current.size > 0; i++) {
        current = expectWithout(current, randomRange(size));
        const key = randomInt(rng, size);
        current.set(key, -key);
      }

      expectUnchanged(tree, entries);
    });
  });
});
