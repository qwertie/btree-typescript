import BTreeEx from '../extended';
import { BNode } from '../b+tree';
import MersenneTwister from 'mersenne-twister';
import {
  expectTreeMatchesEntries,
  forEachFuzzCase,
  populateFuzzTrees,
  SetOperationFuzzSettings
} from './shared';

const compare = (a: number, b: number) => a - b;

describe('Set operation fuzz tests', () => {
  const FUZZ_SETTINGS: SetOperationFuzzSettings = {
    branchingFactors: [4, 5, 32],
    ooms: [2, 3],
    fractionsPerOOM: [0.1, 0.25, 0.5],
    removalChances: [0.01, 0.1]
  };

  const FUZZ_TIMEOUT_MS = 30_000;
  jest.setTimeout(FUZZ_TIMEOUT_MS);

  const rng = new MersenneTwister(0xC0FFEE);

  forEachFuzzCase(FUZZ_SETTINGS, ({ maxNodeSize, size, fractionA, fractionB, removalChance, removalLabel }) => {
    it(`branch ${maxNodeSize}, size ${size}, fractionA ${fractionA.toFixed(2)}, fractionB ${fractionB.toFixed(2)}, removal ${removalLabel}`, () => {
      const treeA = new BTreeEx<number, number>([], compare, maxNodeSize);
      const treeB = new BTreeEx<number, number>([], compare, maxNodeSize);
      const treeC = new BTreeEx<number, number>([], compare, maxNodeSize);
      const [treeAEntries, treeBEntries, treeCEntries] = populateFuzzTrees(
        [
          { tree: treeA, fraction: fractionA, removalChance },
          { tree: treeB, fraction: fractionB, removalChance },
          { tree: treeC, fraction: 0.5 }
        ],
        { rng, size, compare, maxNodeSize }
      );

      const keepEither = (_k: number, left: number, _right: number) => left;
      const dropValue = () => undefined;
      const combineSum = (_k: number, left: number, right: number) => left + right;

      const unionDrop = treeA.union(treeB, dropValue);
      const unionKeep = treeA.union(treeB, keepEither);
      const intersection = treeA.intersect(treeB, keepEither);
      const diffAB = treeA.subtract(treeB);
      const diffBA = treeB.subtract(treeA);

      // 1. Partition of A: A = (A\B) ∪ (A∩B) and parts are disjoint.
      const partition = diffAB.union(intersection, keepEither);
      expect(partition.toArray()).toEqual(treeAEntries);
      expect(diffAB.intersect(intersection, keepEither).size).toBe(0);

      // 2. Recover B from union and A\B: (A∪B)\(A\B) = B.
      expect(unionKeep.subtract(diffAB).toArray()).toEqual(treeBEntries);

      // 3. Symmetric difference two ways.
      const symFromDiffs = diffAB.union(diffBA, keepEither);
      const symFromUnion = unionKeep.subtract(intersection);
      expect(symFromDiffs.toArray()).toEqual(symFromUnion.toArray());

      // 4. Intersection via difference: A∩B = A \ (A\B).
      expect(intersection.toArray()).toEqual(treeA.subtract(diffAB).toArray());

      // 5. Difference via intersection: A\B = A \ (A∩B).
      expect(diffAB.toArray()).toEqual(treeA.subtract(intersection).toArray());

      // 6. Idempotence.
      expect(treeA.union(treeA, keepEither).toArray()).toEqual(treeAEntries);
      expect(treeA.intersect(treeA, keepEither).toArray()).toEqual(treeAEntries);
      expect(diffAB.subtract(treeB).toArray()).toEqual(diffAB.toArray());

      // 7. Commutativity.
      expect(intersection.toArray()).toEqual(treeB.intersect(treeA, keepEither).toArray());
      const commUT = treeA.union(treeB, combineSum);
      const commTU = treeB.union(treeA, combineSum);
      expect(commUT.toArray()).toEqual(commTU.toArray());

      // 8. Associativity.
      const assocLeft = treeA.intersect(treeB, keepEither).intersect(treeC, keepEither);
      const assocRight = treeA.intersect(treeB.intersect(treeC, keepEither), keepEither);
      expect(assocLeft.toArray()).toEqual(assocRight.toArray());
      const assocSumLeft = treeA.union(treeB, combineSum).union(treeC, combineSum);
      const assocSumRight = treeA.union(treeB.union(treeC, combineSum), combineSum);
      expect(assocSumLeft.toArray()).toEqual(assocSumRight.toArray());

      // 9. Absorption.
      expect(treeA.intersect(treeA.union(treeB, keepEither), keepEither).toArray()).toEqual(treeAEntries);
      expect(treeA.union(treeA.intersect(treeB, keepEither), keepEither).toArray()).toEqual(treeAEntries);

      // 10. Distributivity.
      const distIntersect = treeA.intersect(treeB.union(treeC, keepEither), keepEither);
      const distRight = treeA.intersect(treeB, keepEither).union(treeA.intersect(treeC, keepEither), keepEither);
      expect(distIntersect.toArray()).toEqual(distRight.toArray());
      const distSubtract = treeA.subtract(treeB.union(treeC, keepEither));
      const distSubtractRight = treeA.subtract(treeB).subtract(treeC);
      expect(distSubtract.toArray()).toEqual(distSubtractRight.toArray());
      const distIntersectDiff = treeA.intersect(treeB, keepEither).subtract(treeC);
      const distDiffIntersect = treeA.subtract(treeC).intersect(treeB, keepEither);
      expect(distIntersectDiff.toArray()).toEqual(distDiffIntersect.toArray());

      // 11. Superset sanity.
      expect(treeA.subtract(treeA.union(treeB, keepEither)).size).toBe(0);
      expect(diffAB.intersect(treeB, keepEither).size).toBe(0);

      // 12. Cardinality relations.
      expect(unionKeep.size).toBe(treeA.size + treeB.size - intersection.size);
      expect(diffAB.size).toBe(treeA.size - intersection.size);
      expect(treeA.size).toBe(diffAB.size + intersection.size);

      // 13. Removing a key range. Bounds are integers, so they may land on keys.
      const [lo, mid, hi] = [rng.random(), rng.random(), rng.random()]
        .map((r) => Math.floor(r * (size + 2)))
        .sort(compare);
      const range = { '>': lo, '<=': hi };
      const withoutA = treeA.withoutRange(range);
      const withoutB = treeB.withoutRange(range);
      // Splitting the range, at either side of the split point.
      expect(treeA.withoutRange({ '>': lo, '<=': mid }).withoutRange({ '>': mid, '<=': hi }).toArray()).toEqual(withoutA.toArray());
      expect(treeA.withoutRange({ '>': lo, '<': mid }).withoutRange({ '>=': mid, '<=': hi }).toArray()).toEqual(withoutA.toArray());
      // Open-ended removals partition the tree.
      const withoutBelow = treeA.withoutRange({ '<': mid });
      const withoutAbove = treeA.withoutRange({ '>=': mid });
      expect(withoutBelow.intersect(withoutAbove, keepEither).size).toBe(0);
      expect(withoutAbove.union(withoutBelow, keepEither).toArray()).toEqual(treeAEntries);
      // withoutRange distributes over union, intersection and subtraction.
      expect(unionKeep.withoutRange(range).toArray()).toEqual(withoutA.union(withoutB, keepEither).toArray());
      expect(intersection.withoutRange(range).toArray()).toEqual(withoutA.intersect(treeB, keepEither).toArray());
      expect(diffAB.withoutRange(range).toArray()).toEqual(withoutA.subtract(treeB).toArray());

      partition.checkValid(true);
      unionDrop.checkValid(true);
      unionKeep.checkValid(true);
      intersection.checkValid(true);
      diffAB.checkValid(true);
      diffBA.checkValid(true);
      withoutA.checkValid(true);
      withoutBelow.checkValid(true);
      withoutAbove.checkValid(true);
      treeA.checkValid(true);
      treeB.checkValid(true);
      treeC.checkValid(true);

      expectTreeMatchesEntries(treeA, treeAEntries);
      expectTreeMatchesEntries(treeB, treeBEntries);
      expectTreeMatchesEntries(treeC, treeCEntries);
    });
  });
});

describe.each([4, 5, 10])('Set operations on trees without values, fanout %i', (maxNodeSize) => {
  type Entries = Array<[number, string|undefined]>;
  const buildTree = (from: number, toExclusive: number) => {
    const tree = new BTreeEx<number, string|undefined>([], compare, maxNodeSize);
    for (let key = from; key < toExclusive; key++)
      tree.set(key, undefined);
    return tree;
  };
  const expectEntries = (tree: BTreeEx<number, string|undefined>, entries: Entries) => {
    tree.checkValid(true);
    expect(tree.toArray()).toEqual(entries);
  };
  const SIZE = maxNodeSize * 4;

  test('set-only leaf merges and balancing keep shared values', () => {
    const end = SIZE + maxNodeSize * maxNodeSize;
    for (const removeEdges of [false, true]) {
      const lower = buildTree(0, 1), middle = buildTree(SIZE, end), higher = buildTree(end + 1, end + 2);
      if (removeEdges) {
        middle.delete(SIZE);
        middle.delete(end - 1);
      }
      const lowerEntries = lower.toArray(), middleEntries = middle.toArray(), higherEntries = higher.toArray();
      const reify = jest.spyOn(BNode.prototype, 'reifyValues');
      try {
        expectEntries(lower.union(middle, () => undefined), [...lowerEntries, ...middleEntries]);
        expectEntries(middle.union(higher, () => undefined), [...middleEntries, ...higherEntries]);
        expectEntries(lower, lowerEntries);
        expectEntries(middle, middleEntries);
        expectEntries(higher, higherEntries);
        expect(reify).not.toHaveBeenCalled();
      } finally {
        reify.mockRestore();
      }
    }
  });

  test('union and withoutRange of trees with deleted keys and few values', () => {
    const rng = new MersenneTwister(0xC0FFEE);
    const makeRandomTree = (from: number, size: number, valueChance: number) => {
      const tree = buildTree(from, from + size);
      for (let i = 0; i < size; i++) {
        const key = from + Math.floor(rng.random() * size);
        if (rng.random() < valueChance)
          tree.set(key, 'v' + key);
        else
          tree.delete(key);
      }
      return tree;
    };
    for (let i = 0; i < 300; i++) {
      const lower = makeRandomTree(0, 1 + i % SIZE, 0.1), lowerEntries = lower.toArray();
      const higher = makeRandomTree(SIZE, 1 + (i * 7) % SIZE, 0.1), higherEntries = higher.toArray();
      const both = lower.union(higher, () => 'both'), bothEntries = [...lowerEntries, ...higherEntries];
      expectEntries(both, bothEntries);
      const low = Math.floor(rng.random() * SIZE), high = low + Math.floor(rng.random() * SIZE);
      expectEntries(both.withoutRange(low, high, true), bothEntries.filter(([key]) => key < low || key > high));
      expectEntries(both, bothEntries);
      expectEntries(lower, lowerEntries);
      expectEntries(higher, higherEntries);
    }
  });

  test('withoutRange of a full tree', () => {
    const tree = buildTree(0, SIZE), entries = tree.toArray();
    for (let low = 0; low < SIZE; low++) {
      for (let high = low; high < SIZE; high++) {
        expectEntries(tree.withoutRange(low, high, true), entries.filter(([key]) => key < low || key > high));
        expectEntries(tree, entries);
      }
    }
  });
});
