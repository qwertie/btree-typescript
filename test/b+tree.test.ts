import BTree, { IMap, defaultComparator, simpleComparator, areOverlapping } from '../b+tree';
import BTreeEx from '../extended';
import SortedArray from '../sorted-array';
import { addToBoth, expectTreeEqualTo, randInt } from './shared';

var test: (name:string,f:()=>void)=>void = it;

describe('defaultComparator', () =>
{
  const dateA = new Date(Date.UTC(96, 1, 2, 3, 4, 5));
  const dateA2 = new Date(Date.UTC(96, 1, 2, 3, 4, 5));
  const dateB = new Date(Date.UTC(96, 1, 2, 3, 4, 6));
  const values = [
    dateA,
    dateA2,
    dateB,
    dateA.valueOf(),
    '24x',
    '0',
    '1',
    '3',
    'String',
    '10',
    0,
    "NaN",
    NaN,
    Infinity,
    -0,
    -Infinity,
    1,
    10,
    2,
    [],
    '[]',
    [1],
    ['1']
  ];
  const sorted = [-Infinity, -10, -1, -0, 0, 1, 2, 10, Infinity];
  testComparison(defaultComparator, sorted, values, [[dateA, dateA2], [0, -0], [[1], ['1']]]);
});

describe('simpleComparator with non-NaN numbers and null', () =>
{
  const sorted = [-Infinity, -10, -1, -0, 0, null, 1, 2, 10, Infinity];
  testComparison<number | null>(simpleComparator, sorted, sorted, [[-0, 0], [-0, null], [0, null]]);
});

describe('simpleComparator with strings', () =>
{
  const values = [
    '24x',
    '+0',
    '0.0',
    '0',
    '-0',
    '1',
    '3',
    'String',
    '10',
    "NaN",
  ];;
  testComparison<string>(simpleComparator, [], values, []);
});

describe('simpleComparator with Date', () =>
{
  const dateA = new Date(Date.UTC(96, 1, 2, 3, 4, 5));
  const dateA2 = new Date(Date.UTC(96, 1, 2, 3, 4, 5));
  const dateB = new Date(Date.UTC(96, 1, 2, 3, 4, 6));
  const values = [
    dateA,
    dateA2,
    dateB,
    null,
  ];
  testComparison<Date|null>(simpleComparator, [], values, [[dateA, dateA2]]);
});

describe('simpleComparator arrays', () =>
{
  const values = [
    [],
    [1],
    ['1'],
    [2],
  ];
  testComparison<(number|string)[] >(simpleComparator, [], values, [[[1], ['1']]]);
});

/**
 * Tests a comparison function, ensuring it produces a strict partial order over the provided values.
 * Additionally confirms that the comparison function has the correct definition of equality via expectedDuplicates.
 */
function testComparison<T>(comparison: (a: T, b: T) => number, inOrder: T[], values: T[], expectedDuplicates: [T, T][] = []) {
  function compare(a: T, b: T): number {
    const v = comparison(a, b);
    expect(typeof v).toEqual('number');
    if (v !== v)
      console.log('!!!', a, b);
    expect(v === v).toEqual(true); // Not NaN
    return Math.sign(v);
  }

  test('comparison has correct order', () => {
    expect([...inOrder].sort(comparison)).toMatchObject(inOrder);
  });

  test('comparison deffierantes values', () => {
    let duplicates = [];
    for (let i = 0; i < values.length; i++) {
      for (let j = i + 1; j < values.length; j++) {
        if (compare(values[i], values[j]) === 0) {
          duplicates.push([values[i], values[j]]);
        }
      }
    }
    expect(duplicates).toMatchObject(expectedDuplicates);
  });

  test('comparison forms a strict partial ordering', () => {
    // To be a strict partial order, the function must be:
    // irreflexive: not a < a
    // transitive: if a < b and b < c then a < c
    // asymmetric: if a < b then not b < a

    // Since our comparison has three outputs, we adjust that to, we need to tighten the rules that involve 'not a < b' (where we have two possible outputs) as follows:
    // irreflexive: compare(a, a) === 0
    // transitive: if compare(a, b) < 0 and compare(b, c) < 0 then compare(a, c) < 0
    // asymmetric: sign(compare(a, b)) === -sign(compare(b, a))

    // This can is brute forced in O(n^3) time below:
    // Violations
    const irreflexive = []
    const transitive = []
    const asymmetric = []
    for (const a of values) {
      // irreflexive: compare(a, a) === 0
      if(compare(a, a) !== 0) irreflexive.push(a);
      for (const b of values) {
        for (const c of values) {
          // transitive: if compare(a, b) < 0 and compare(b, c) < 0 then compare(a, c) < 0
          if (compare(a, b) < 0 && compare(b, c) < 0) {
            if(compare(a, c) !== -1) transitive.push([a, b, c]);
          }
        }
        // sign(compare(a, b)) === -sign(compare(b, a))
        if(compare(a, b) !== -compare(b, a)) asymmetric.push([a, b]);
      }
    }
    expect(irreflexive).toEqual([]);
    expect(transitive).toEqual([]);
    expect(asymmetric).toEqual([]);
  });
}

describe('areOverlapping', () =>
{
  const cmp: (a: number, b: number) => number = simpleComparator;

  const overlappingCases: { name: string, a: [number, number], b: [number, number] }[] = [
    { name: 'aMax inside B (A starts before B)', a: [0, 5], b: [3, 8] },
    { name: 'aMin inside B (A ends after B)', a: [4, 12], b: [1, 7] },
    { name: 'A encloses B', a: [0, 10], b: [3, 7] },
    { name: 'B encloses A', a: [4, 6], b: [1, 10] },
    { name: 'shared boundary counts as overlap', a: [2, 6], b: [6, 9] },
    { name: 'identical ranges overlap', a: [5, 5], b: [5, 5] },
  ];

  overlappingCases.forEach(({ name, a, b }) => {
    test(name, () => {
      expect(areOverlapping(a[0], a[1], b[0], b[1], cmp)).toBe(true);
      expect(areOverlapping(b[0], b[1], a[0], a[1], cmp)).toBe(true);
    });
  });

  const disjointCases: { name: string, a: [number, number], b: [number, number] }[] = [
    { name: 'A entirely before B', a: [0, 2], b: [3, 5] },
    { name: 'A entirely after B', a: [8, 9], b: [3, 5] },
  ];

  disjointCases.forEach(({ name, a, b }) => {
    test(name, () => {
      expect(areOverlapping(a[0], a[1], b[0], b[1], cmp)).toBe(false);
      expect(areOverlapping(b[0], b[1], a[0], a[1], cmp)).toBe(false);
    });
  });
});

describe('height calculation', () =>
{
  test('Empty tree', () => {
    const tree = new BTree<number>();
    expect(tree.height).toEqual(0);
  });
  test('Single node', () => {
    const tree = new BTree<number>([[0, 0]]);
    expect(tree.height).toEqual(0);
  });
  test('Multiple node, no internal nodes', () => {
    const tree = new BTree<number>([[0, 0], [1, 1]], undefined, 32);
    expect(tree.height).toEqual(0);
  });
  test('Multiple internal nodes', () => {
    for (let expectedHeight = 1; expectedHeight < 5; expectedHeight++) {
      for (let nodeSize = 4; nodeSize < 10; nodeSize++) {
        const numEntries = nodeSize ** expectedHeight;
        const entries: [number, number][] = [];
        for (let i = 0; i < numEntries; i++) {
          entries.push([i, i]);
        }
        const tree = new BTree<number>(entries, undefined, nodeSize);
        expect(tree.height).toEqual(expectedHeight - 1);
      }
    }
  });
});

describe('cached sizes', () =>
{
  function buildTestTree(entryCount: number, maxNodeSize: number) {
    const tree = new BTree<number, number>(undefined, undefined, maxNodeSize);
    for (let i = 0; i < entryCount; i++) {
      tree.set(i, i);
    }
    return tree;
  }

  function expectSize(tree: BTree<number, number>, size: number) {
    expect(tree.size).toBe(size);
    tree.checkValid();
  }

  [4, 6, 8, 16].forEach(nodeSize => {
    describe(`fanout ${nodeSize}`, () => {
      test('checkValid detects root size mismatch', () => {
        const tree = buildTestTree(nodeSize * 8, nodeSize);
        const root = (tree as any)._root;
        expect(root.isLeaf).toBe(false);
        (root as any).size = 0;
        expect(() => tree.checkValid()).toThrow();
      });

      test('checkValid detects mismatched child sizes', () => {
        const tree = buildTestTree(nodeSize * nodeSize * 4, nodeSize);
        const root = (tree as any)._root;
        expect(root.isLeaf).toBe(false);
        const internalChild = (root as any).children.find((child: any) => !child.isLeaf);
        expect(internalChild).toBeDefined();
        (internalChild as any).size = 0;
        expect(() => tree.checkValid()).toThrow();
      });

      test('mutations preserve cached sizes', () => {
        const tree = buildTestTree(nodeSize * 4, nodeSize);
        const initialSize = tree.size;
        const expectedKeys = new Set<number>();
        for (let i = 0; i < initialSize; i++)
          expectedKeys.add(i);
        expectSize(tree, expectedKeys.size);

        // Insert sequential items
        const itemsToAdd = nodeSize * 2;
        for (let i = 0; i < itemsToAdd; i++) {
          const key = initialSize + i;
          tree.set(key, key);
          expectedKeys.add(key);
        }
        expectSize(tree, expectedKeys.size);

        // Delete every third new item
        let deleted = 0;
        for (let i = 0; i < itemsToAdd; i += 3) {
          const key = initialSize + i;
          if (tree.delete(key)) {
            deleted++;
            expectedKeys.delete(key);
          }
        }
        expectSize(tree, expectedKeys.size);

        // Bulk delete a middle range
        const low = Math.floor(initialSize / 2);
        const high = low + nodeSize;
        const rangeDeleted = tree.deleteRange(low, high, true);
        const toRemove = Array.from(expectedKeys).filter(k => k >= low && k <= high);
        expect(rangeDeleted).toBe(toRemove.length);
        toRemove.forEach(k => expectedKeys.delete(k));
        expectSize(tree, expectedKeys.size);

        // Mix insertions and overwrites
        const extra = nodeSize * 5;
        for (let i = 0; i < extra; i++) {
          const insertKey = -i - 1;
          tree.set(insertKey, insertKey);
          expectedKeys.add(insertKey);
          const overwriteKey = i % (initialSize + 1);
          tree.set(overwriteKey, 42); // overwrite existing keys
          expectedKeys.add(overwriteKey);
        }
        expectSize(tree, expectedKeys.size);

        // Clone should preserve size and cached metadata
        const toClone = tree.clone();
        expectSize(toClone, expectedKeys.size);

        // Edit range deletes some entries, patches others
        tree.editRange(-extra, extra, false, (k, v, counter) => {
          if (counter % 11 === 0) {
            expectedKeys.delete(k);
            return { delete: true };
          }
          if (k % 5 === 0)
            return { value: v + 1 };
        });
        expectSize(tree, expectedKeys.size);
      });
    });
  });
});

describe('Simple tests on leaf nodes', () =>
{
  test('A few insertions (fanout 8)', insert8.bind(null, 8));
  test('A few insertions (fanout 4)', insert8.bind(null, 4));
  function insert8(maxNodeSize: number) {
    var items: [number,any][] = [[6,"six"],[7,7],[5,5],[2,"two"],[4,4],[1,"one"],[3,3],[8,8]];
    var tree = new BTree<number>(items, undefined, maxNodeSize);
    var list = new SortedArray(items, undefined);
    tree.checkValid();
    expect(tree.keysArray()).toEqual([1,2,3,4,5,6,7,8]);
    expectTreeEqualTo(tree, list);
  }

  function forExpector(k:number, v:string, counter:number, i:number, first: number = 0) {
    expect(k).toEqual(v.length);
    expect(k - first).toEqual(counter);
    expect(k - first).toEqual(i);
  }
  {
    let tree = new BTree<number,string>([[0,""],[1,"1"],[2,"to"],[3,"tri"],[4,"four"],[5,"five!"]]);
    test('forEach', () => {
      let i = 0;
      expect(tree.forEach(function(this:any, v, k, tree_) {
        expect(tree_).toBe(tree);
        expect((this as any).self).toBe("me");
        forExpector(k, v, i, i++);
      }, {self:"me"})).toBe(6);
    });
    test('forEachPair', () => {
      let i = 0;
      expect(tree.forEachPair(function(k,v,counter) {
        forExpector(k, v, counter - 10, i++);
      }, 10)).toBe(16);
    });
    test('forRange', () => {
      let i = 0;
      expect(tree.forRange(2, 4, false, function(k,v,counter) {
        forExpector(k, v, counter - 10, i++, 2);
      }, 10)).toBe(12);
      i = 0;
      expect(tree.forRange(2, 4, true, function(k,v,counter) {
        forExpector(k, v, counter - 10, i++, 2);
      }, 10)).toBe(13);
      i = 0;
      expect(tree.forRange(0, 4.5, true, function(k,v,counter) {
        forExpector(k, v, counter - 10, i++);
      }, 10)).toBe(15);
    });
    test('editRange', () => {
      let i = 0;
      expect(tree.editRange(1, 4, true, function(k,v,counter) {
        forExpector(k, v, counter - 10, i++, 1);
      }, 10)).toBe(14);
      i = 0;
      expect(tree.editRange(1, 9, true, function(k,v,counter) {
        forExpector(k, v, counter - 10, i++, 1);
        if (k & 1)  return {delete:true};
        if (k == 2) return {value:"TWO!"};
        if (k >= 4) return {break:"STOP"};
      }, 10)).toBe("STOP");
      expect(tree.toArray()).toEqual([[0,""],[2,"TWO!"],[4,"four"],[5,"five!"]])
    });
  }
  {
    let items: [string,any][] = [["A",1],["B",2],["C",3],["D",4],["E",5],["F",6],["G",7],["H",8]];
    let tree = new BTree<string>(items);
    tree.checkValid();

    test('has() in a leaf node of strings', () => {
      expect(tree.has("!")).toBe(false);
      expect(tree.has("A")).toBe(true);
      expect(tree.has("H")).toBe(true);
      expect(tree.has("Z")).toBe(false);
    });
    test('get() in a leaf node of strings', () => {
      expect(tree.get("!", 7)).toBe(7);
      expect(tree.get("A", 7)).toBe(1);
      expect(tree.get("H", 7)).toBe(8);
      expect(tree.get("Z", 7)).toBe(7);
    });
    test('getRange() in a leaf node', () => {
      expect(tree.getRange("#", "B", false)).toEqual([["A",1]]);
      expect(tree.getRange("#", "B", true)).toEqual([["A",1],["B",2]]);
      expect(tree.getRange("G", "S", true)).toEqual([["G",7],["H",8]]);
    });
    test('getRange() and toArray() respect maxLength', () => {
      expect(tree.getRange("A", "H", true, 2)).toEqual([["A",1],["B",2]]);
      expect(tree.getRange("A", "H", true, 1)).toEqual([["A",1]]);
      expect(tree.getRange("A", "H", true, 0)).toEqual([]);
      expect(tree.getRange("A", "H", true, -1)).toEqual([]);
      expect(tree.toArray(3)).toEqual([["A",1],["B",2],["C",3]]);
      expect(tree.toArray(0)).toEqual([]);
      expect(tree.toArray(100)).toEqual(items);
    });
    test('iterators work on leaf nodes', () => {
      expect(Array.from(tree.entries())).toEqual(items);
      expect(Array.from(tree.keys())).toEqual(items.map(p => p[0]));
      expect(Array.from(tree.values())).toEqual(items.map(p => p[1]));
    });
    test('try out the reverse iterator', () => {
      expect(Array.from(tree.entriesReversed())).toEqual(items.slice(0).reverse());
    });
    test('minKey() and maxKey()', () => {
      expect(tree.minKey()).toEqual("A");
      expect(tree.maxKey()).toEqual("H");
    });
    test('delete() in a leaf node', () => {
      expect(tree.delete("C")).toBe(true);
      expect(tree.delete("C")).toBe(false);
      expect(tree.delete("H")).toBe(true);
      expect(tree.delete("H")).toBe(false);
      expect(tree.deleteRange(" ","A",false)).toBe(0);
      expect(tree.deleteRange(" ","A",true)).toBe(1);
      expectTreeEqualTo(tree, new SortedArray([["B",2],["D",4],["E",5],["F",6],["G",7]]));
    });
    test('editRange() - again', () => {
      expect(tree.editRange(tree.minKey()!, "F", true, (k,v,counter) => {
        if (k == "D")
          return {value: 44};
        if (k == "E" || k == "G")
          return {delete: true};
        if (k >= "F")
          return {stop: counter+1};
      })).toBe(4);
      expectTreeEqualTo(tree, new SortedArray([["B",2],["D",44],["F",6],["G",7]]));
    });
    test("A clone is independent", () => {
      var tree2 = tree.clone();
      expect(tree.delete("G")).toBe(true);
      expect(tree2.deleteRange("A", "F", false)).toBe(2);
      expect(tree2.deleteRange("A", "F", true)).toBe(1);
      expectTreeEqualTo(tree, new SortedArray([["B",2],["D",44],["F",6]]));
      expectTreeEqualTo(tree2, new SortedArray([["G",7]]));
    });
  }

  test('Can be frozen and unfrozen', () => {
    var tree = new BTree([[1,"one"]]);
    expect(tree.isFrozen).toBe(false);
    tree.freeze();
    expect(tree.isFrozen).toBe(true);
    expect(() => tree.set(2, "two")).toThrow(/frozen/);
    expect(() => tree.setPairs([[2, "two"]])).toThrow(/frozen/);
    expect(() => tree.clear()).toThrow(/frozen/);
    expect(() => tree.delete(1)).toThrow(/frozen/);
    expect(() => tree.editRange(0,10,true, ()=>{return {delete:true};})).toThrow(/frozen/);
    expect(tree.toArray()).toEqual([[1, "one"]]);

    tree.unfreeze();
    tree.set(2, "two");
    tree.delete(1);
    expect(tree.toArray()).toEqual([[2, "two"]]);
    tree.clear();
    expect(tree.keysArray()).toEqual([]);
  });

  test('Custom comparator', () => {
    var tree = new BTree(undefined, (a, b) => {
      if (a.name > b.name)
        return 1; // Return a number >0 when a > b
      else if (a.name < b.name)
        return -1; // Return a number <0 when a < b
      else // names are equal (or incomparable)
        return a.age - b.age; // Return >0 when a.age > b.age
    });
    tree.set({name:"Bill", age:17}, "happy");
    tree.set({name:"Rose", age:40}, "busy & stressed");
    tree.set({name:"Bill", age:55}, "recently laid off");
    tree.set({name:"Rose", age:10}, "rambunctious");
    tree.set({name:"Chad", age:18}, "smooth");
    
    // Try editing a key
    tree.set({name: "Bill", age: 17, planet: "Earth"}, "happy");
    
    var list: any[] = [];
    expect(tree.forEachPair((k, v) => {
      list.push(Object.assign({value: v}, k));
    }, 10)).toBe(15);

    expect(list).toEqual([
      { name: "Bill", age: 17, planet: "Earth", value: "happy" },
      { name: "Bill", age: 55, value: "recently laid off" },
      { name: "Chad", age: 18, value: "smooth" },
      { name: "Rose", age: 10, value: "rambunctious" },
      { name: "Rose", age: 40, value: "busy & stressed" },
    ]);
  });
});

// Tests relating to `isShared` and cloning.
// Tests on this subject that do not care about the specific interior structure of the tree
// (and are thus maxNodeSize agnostic) can be added to testBTree to be testing on different branching factors instead.
describe("cloning and sharing tests", () => {
  test("Regression test for failing to propagate shared when removing top two layers", () => {
    // This tests make a full 3 layer tree (height = 2), so use a small branching factor.
    const maxNodeSize = 4;
    const tree = new BTree<number, number>(
      undefined,
      simpleComparator,
      maxNodeSize
    );
    // Build a 3 layer complete tree, all values 0.
    for (
      let index = 0;
      index < maxNodeSize * maxNodeSize * maxNodeSize;
      index++
    ) {
      tree.set(index, 0);
    }
    // Leaf nodes don't count, so this is depth 2
    expect(tree.height).toBe(2);

    // Edit the tree so it has a node in the second layer with exactly one child (key 0).
    tree.deleteRange(1, maxNodeSize * maxNodeSize, false);
    expect(tree.height).toBe(2);

    // Make a clone that should never be mutated.
    const clone = tree.clone();

    // Mutate the original tree in such a way that clone gets mutated due to incorrect is shared tracking.
    // Delete everything outside of the internal node with only one child, so its child becomes the new root.
    tree.deleteRange(maxNodeSize, Number.POSITIVE_INFINITY, false);
    expect(tree.height).toBe(0);

    // Modify original
    tree.set(0, 1);

    // Check that clone is not modified as well:
    expect(clone.get(0)).toBe(0);
  });

  test("Regression test for greedyClone(true) not copying all nodes", () => {
    const maxNodeSize = 4;
    const tree = new BTree<number, number>(
      undefined,
      simpleComparator,
      maxNodeSize
    );
    // Build a 3 layer tree.
    for (
      let index = 0;
      index < maxNodeSize * maxNodeSize + 1;
      index++
    ) {
      tree.set(index, 0);
    }
    // Leaf nodes don't count, so this is depth 2
    expect(tree.height).toBe(2);

    // To trigger the bug, mark children of the root node as shared (not just the root)
    tree.clone().set(1, 1);
    
    const clone = tree.greedyClone(true);

    // The bug was that `force` was not passed down. This meant that non-shared nodes below the second layer would not be cloned.
    // Thus we check that the third layer of this tree did get cloned.
    // Since this depends on private APIs and types,
    // and this package currently has no way to expose them to tests without exporting them from the package,
    // do some private field access and any casts to make it work.
    expect((clone['_root'] as any).children[0].children[0]).not.toBe((tree['_root'] as any).children[0].children[0]);
  });

  test("Regression test for mergeSibling setting isShared", () => {
    // This tests make a 3 layer tree (height = 2), so use a small branching factor.
    const maxNodeSize = 4;
    const tree = new BTreeEx<number, number>(
      undefined,
      simpleComparator,
      maxNodeSize
    );
    // Build a 3 layer tree
    const count = maxNodeSize * maxNodeSize * maxNodeSize;
    for (
      let index = 0;
      index < count;
      index++
    ) {
      tree.set(index, 0);
    }
    // Leaf nodes don't count, so this is depth 2
    expect(tree.height).toBe(2);

    // Delete most of the keys so merging interior nodes is possible, marking all nodes as shared.
    for (
      let index = 0;
      index < count;
      index++
    ) {
      if (index % 4 !== 0) {
        tree.delete(index);
      }
    }

    const deepClone = tree.greedyClone(true);
    const cheapClone = tree.clone();

    // These two clones should remain unchanged forever.
    // The bug this is testing for resulted in the cheap clone getting modified:
    // we will compare it against the deep clone to confirm it does not.

    // Delete a bunch more nodes, causing merging.
    for (
      let index = 0;
      index < count;
      index++
    ) {
      if (index % 16 !== 0) {
        tree.delete(index);
      }
    }

    const different: number[] = [];
    const onDiff = (k: number) => { different.push(k); }
    deepClone.diffAgainst(cheapClone, onDiff, onDiff, onDiff);
    expect(different).toEqual([]);
  });
});

for (const Tree of [BTree, BTreeEx]) {
  describe(`${Tree.name}.with`, () => {
    test('overwrites existing keys by default', () => {
      const tree = new Tree<number, string>([[1, 'old']]);
      for (const updated of [tree.with(1, 'new'), tree.with(1, 'new', true)]) {
        expect(updated.toArray()).toEqual([[1, 'new']]);
        expect(updated).not.toBe(tree);
        expect(updated).toBeInstanceOf(Tree);
      }
      expect(tree.toArray()).toEqual([[1, 'old']]);
    });

    test('only skips existing keys when overwrite is false', () => {
      const tree = new Tree<number, string>([[1, 'old']]);
      expect(tree.with(1, 'new', false)).toBe(tree);
      for (const overwrite of [undefined, true, false]) {
        const added = tree.with(2, 'new', overwrite);
        expect(added.toArray()).toEqual([[1, 'old'], [2, 'new']]);
        expect(added).not.toBe(tree);
        expect(added).toBeInstanceOf(Tree);
      }
      expect(tree.toArray()).toEqual([[1, 'old']]);
    });

    test('can replace existing values with undefined', () => {
      const tree = new Tree<number, string>([[1, 'old']]);
      for (const updated of [tree.with(1), tree.with(1, undefined)]) {
        expect(updated.toArray()).toEqual([[1, undefined]]);
        expect(updated).not.toBe(tree);
      }
      expect(tree.toArray()).toEqual([[1, 'old']]);
    });
  });
}

describe('B+ tree with fanout 32', testBTree.bind(null, 32));
describe('B+ tree with fanout 10', testBTree.bind(null, 10));
describe('B+ tree with fanout 4',  testBTree.bind(null, 4));

function testBTree(maxNodeSize: number)
{
  for (let size of [8, 64, 512]) {
    let tree = new BTree<number,number>(undefined, undefined, maxNodeSize);
    let list = new SortedArray<number,number>();
    test(`Insert randomly & toArray [size ${size}]`, () => {
      while (tree.size < size) {
        var key = randInt(size * 2);
        addToBoth(tree, list, key, key);
        expect(tree.size).toEqual(list.size);
      }
      expectTreeEqualTo(tree, list);
    });

    test(`Iteration [size ${size}]`, () => {
      expect(tree.size).toBe(size);
      var it = tree.entries();
      var array = list.getArray(), i = 0;
      for (let next = it.next(); !next.done; next = it.next(), i++) {
        expect(next.value).toEqual(array[i]);
      }
      expect(i).toBe(array.length);
    });

    test(`Reverse iteration [size ${size}]`, () => {
      expect(tree.size).toBe(size);
      var it = tree.entriesReversed();
      var array = list.getArray(), i = array.length-1;
      for (let next = it.next(); !next.done; next = it.next(), i--) {
        expect(next.value).toEqual(array[i]);
      }
      expect(i).toBe(-1);
    });

    test(`getPairAt [size ${size}]`, () => {
      const array = list.getArray(), reused = [] as unknown as [number,number];
      for (let i = 0; i < array.length; i++) {
        expect(tree.getPairAt(i)).toEqual(array[i]);
        expect(tree.getPairAt(i, reused)).toBe(reused);
        expect(reused).toEqual(array[i]);
      }
      expect(tree.getPairAt(-1)).toBeUndefined();
      expect(tree.getPairAt(array.length)).toBeUndefined();
      expect(tree.getPairAt(0.5)).toBeUndefined();
      expect(tree.getPairAt(NaN)).toBeUndefined();
    });

    test(`Insert with few values [size ${size}]`, () => {
      let list = new SortedArray<number,string|undefined>();
      for (var i = 0; i < size; i++) {
        var key = randInt(size * 2);
        // Use a value only occasionally to stress out the no-values optimization
        list.set(key, key % 10 == 0 ? key.toString() : undefined);
      }
      let tree = new BTree<number,string|undefined>(list.getArray(), undefined, maxNodeSize);
      expectTreeEqualTo(tree, list);
      const array = list.getArray();
      for (let i = 0; i < array.length; i++)
        expect(tree.getPairAt(i)).toEqual(array[i]);
    });
  }

  test(`getPairAt on empty tree, after deletions, and on clones`, () => {
    const tree = new BTree<number,number>(undefined, undefined, maxNodeSize);
    expect(tree.getPairAt(0)).toBeUndefined();
    for (let i = 0; i < 1000; i++)
      tree.set(i, i * 10);
    tree.deleteRange(100, 200, false);
    for (let i = 0; i < 1000; i += 3)
      tree.delete(i);
    const clone = tree.clone();
    clone.set(-1, -10);
    clone.deleteRange(500, 600, false);
    for (const t of [tree, clone]) {
      const array = t.toArray();
      expect(t.size).toBe(array.length);
      for (let i = 0; i < array.length; i++)
        expect(t.getPairAt(i)).toEqual(array[i]);
      expect(t.getPairAt(array.length)).toBeUndefined();
    }
    tree.clear();
    expect(tree.getPairAt(0)).toBeUndefined();
  });

  test(`getRange and toArray stop at maxLength across nodes`, () => {
    const tree = new BTree<number,number>(undefined, undefined, maxNodeSize);
    for (let i = 0; i < 100; i++)
      tree.set(i, i * 10);
    for (const n of [0, 1, maxNodeSize - 1, maxNodeSize, maxNodeSize + 1, 99, 100]) {
      const expected = [] as [number,number][];
      for (let i = 0; i < n; i++)
        expected.push([i, i * 10]);
      expect(tree.toArray(n)).toEqual(expected);
      expect(tree.getRange(0, 99, true, n)).toEqual(expected);
    }
    expect(tree.toArray(1000).length).toBe(100);
    expect(tree.getRange(10, 50, false, 5)).toEqual([[10,100],[11,110],[12,120],[13,130],[14,140]]);
  });

  test(`get returns defaultValue for any missing key`, () => {
    const tree = new BTree<number,number|undefined>(undefined, undefined, maxNodeSize);
    expect(tree.get(0, -1)).toBe(-1);
    for (let i = 0; i < 100; i++) {
      tree.set(i, i * 10);
      for (const missing of [-1, i / 2 + 0.25, i + 1])
        expect(tree.get(missing, -1)).toBe(-1);
      expect(tree.get(i, -1)).toBe(i * 10);
    }
    expect(tree.get(100)).toBeUndefined();
    tree.set(100, undefined);
    expect(tree.get(100, -1)).toBeUndefined();
  });

  test(`Merging a leaf without values with one that has values keeps the values`, () => {
    const tree = new BTree<number,string|undefined>(undefined, undefined, maxNodeSize);
    for (let i = 0; i < maxNodeSize; i++)
      tree.set(i, undefined);
    tree.set(maxNodeSize, "last");
    tree.delete(0);
    tree.checkValid(true);
    expect(tree.get(maxNodeSize)).toBe("last");
    expect(tree.get(maxNodeSize - 1)).toBeUndefined();
  });

  test(`Editing values in a tree without values does not affect other trees`, () => {
    const makeSet = () => new BTree<number,any>([[1, undefined], [2, undefined], [3, undefined]], undefined, maxNodeSize);
    const tree = makeSet(), other = makeSet(), expected = other.toArray();
    expect(tree.changeIfPresent(2, "two")).toBe(true);
    expect(tree.toArray()).toEqual([[1, undefined], [2, "two"], [3, undefined]]);
    expect(other.mapValues((_, k) => k * 10).toArray()).toEqual([[1, 10], [2, 20], [3, 30]]);
    tree.checkValid(true);
    expect(other.toArray()).toEqual(expected);
    expect(makeSet().toArray()).toEqual(expected);
  });

  describe(`Next higher/lower methods`, () => {
    test(`nextLower/nextHigher methods return undefined in an empty tree`, () => {
      const tree = new BTree<number,number>(undefined, undefined, maxNodeSize);
      expect(tree.nextLowerPair(undefined)).toEqual(undefined);
      expect(tree.nextHigherPair(undefined)).toEqual(undefined);
      expect(tree.getPairOrNextLower(1)).toEqual(undefined);
      expect(tree.getPairOrNextHigher(2)).toEqual(undefined);
      
      // This shouldn't make a difference
      tree.set(5, 55);
      tree.delete(5);
      
      expect(tree.nextLowerPair(undefined)).toEqual(undefined);
      expect(tree.nextHigherPair(undefined)).toEqual(undefined);
      expect(tree.nextLowerPair(3)).toEqual(undefined);
      expect(tree.nextHigherPair(4)).toEqual(undefined);
      expect(tree.getPairOrNextLower(5)).toEqual(undefined);
      expect(tree.getPairOrNextHigher(6)).toEqual(undefined);
    });

    for (let size of [5, 10, 300]) {
      // Build a tree and list with pairs whose keys are even numbers: 0, 2, 4, 6, 8, 10...
      const tree = new BTree<number,number>(undefined, undefined, maxNodeSize);
      const pairs: [number,number][] = [];
      for (let i = 0; i < size; i++) {
        const value = i;
        tree.set(i * 2, value);
        pairs.push([i * 2, value]);
      }

      test(`nextLowerPair/nextHigherPair for tree of size ${size}`, () => {
        expect(tree.nextHigherPair(undefined)).toEqual([tree.minKey()!, tree.get(tree.minKey()!)]);
        expect(tree.nextHigherPair(tree.maxKey())).toEqual(undefined);
        for (let i = 0; i < size * 2; i++) {
          if (i > 0) {
            expect(tree.nextLowerPair(i)).toEqual(pairs[((i + 1) >> 1) - 1]);
          }
          if (i < size - 1) {
            expect(tree.nextHigherPair(i)).toEqual(pairs[(i >> 1) + 1]);
          }
        }
        expect(tree.nextLowerPair(undefined)).toEqual([tree.maxKey()!, tree.get(tree.maxKey()!)]);
        expect(tree.nextLowerPair(tree.minKey())).toEqual(undefined);
      })

      test(`getPairOrNextLower/getPairOrNextHigher for tree of size ${size}`, () => {
        for (let i = 0; i < size * 2; i++) {
          if (i > 0) {
            expect(tree.getPairOrNextLower(i)).toEqual(pairs[i >> 1]);
          }
          if (i < size - 1) {
            expect(tree.getPairOrNextHigher(i)).toEqual(pairs[(i + 1) >> 1]);
          }
        }
      })
    }
  });

  for (let size of [6, 36, 216]) {
    test(`setPairs & deleteRange [size ${size}]`, () => {
      // Store numbers in descending order
      var reverseComparator = (a:number, b:number) => b - a;

      // Prepare reference list
      var list = new SortedArray<number,string>([], reverseComparator);
      for (var i = size-1; i >= 0; i--)
        list.set(i, i.toString());
  
      // Add all to tree in the "wrong" order (ascending)
      var tree = new BTree<number,string>(undefined, reverseComparator, maxNodeSize);
      tree.setPairs(list.getArray().slice(0).reverse());
      expectTreeEqualTo(tree, list);

      // Remove most of the items
      expect(tree.deleteRange(size-2, 5, true)).toEqual(size-6);
      expectTreeEqualTo(tree, new SortedArray<number,string>([
        [size-1, (size-1).toString()], [4,"4"], [3,"3"], [2,"2"], [1,"1"], [0,"0"]
      ], reverseComparator));
      expect(tree.deleteRange(size, 0, true)).toEqual(6);
      expect(tree.toArray()).toEqual([]);
    });
  }

  for (let size of [5, 25, 125]) {
    // Ensure standard operations work for various list sizes
    test(`Various operations [starting size ${size}]`, () => {
      var tree = new BTree<number,number|undefined>(undefined, undefined, maxNodeSize);
      var list = new SortedArray<number,number|undefined>();
    
      var i = 0, key;
      for (var i = 0; tree.size < size; i++) {
        addToBoth(tree, list, i, undefined);
        expect(list.size).toEqual(tree.size);
      }
      expectTreeEqualTo(tree, list);
      
      // Add some in the middle and try get()
      for (var i = size; i <= size + size/8; i += 0.5) {
        expect(tree.get(i)).toEqual(list.get(i));
        addToBoth(tree, list, i, i);
      }
      expectTreeEqualTo(tree, list);
      expect(tree.get(-15, 12345)).toBe(12345);
      expect(tree.get(0.5, 12345)).toBe(12345);

      // Try all the iterators...
      expect(Array.from(tree.entries())).toEqual(list.getArray());
      expect(Array.from(tree.keys())).toEqual(list.getArray().map(p => p[0]));
      expect(Array.from(tree.values())).toEqual(list.getArray().map(p => p[1]));
      
      // Try iterating from past the end...
      expect(Array.from(tree.entries(tree.maxKey()!+1))).toEqual([]);
      expect(Array.from(tree.keys(tree.maxKey()!+1))).toEqual([]);
      expect(Array.from(tree.values(tree.maxKey()!+1))).toEqual([]);
      expect(Array.from(tree.entriesReversed(tree.minKey()!-1))).toEqual([]);
      
      // Try some changes that should have no effect
      for (var i = size; i < size + size/8; i += 0.5) {
        expect(tree.setIfNotPresent(i, -i)).toBe(false);
        expect(tree.changeIfPresent(-i, -i)).toBe(false);
      }
      expectTreeEqualTo(tree, list);
      
      // Remove a few items and check against has()
      for (var i = 0; i < 10; i++) {
        key = randInt(size * 2) / 2;
        var has = tree.has(key);
        expect(has).toEqual(list.has(key));
        expect(has).toEqual(tree.delete(key));
        expect(has).toEqual(list.delete(key));
        expectTreeEqualTo(tree, list);
      }

      expectTreeEqualTo(tree, list);
    });
  }

  test('persistent and functional operations', () => {
    var tree = new BTree<number,number|undefined>(undefined, undefined, maxNodeSize);
    var list = new SortedArray<number,number|undefined>();
    
    // Add keys 10 to 5000, step 10
    for (var i = 1; i <= 500; i++)
      addToBoth(tree, list, i*10, i);
    
    // Test reduce()
    expect(tree.reduce((sum, pair) => sum + pair[1]!, 0)).toBe(501*250);
    
    // Test mapValues()
    tree.mapValues(v => v!*10).forEachPair((k, v) => { expect(v).toBe(k) });

    // Perform various kinds of no-ops
    var t1 = tree;
    expect(t1.withKeys([10,20,30], true)           ).toBe(tree);
    expect(t1.withKeys([10,20,30], false)          ).not.toBe(tree);
    expect(t1.withoutKeys([5,105,205], true)       ).toBe(tree);
    expect(t1.without(666, true)                   ).toBe(tree);
    expect(t1.withoutRange(1001, 1010, false, true)).toBe(tree);
    expect(t1.filter(() => true, true)             ).toBe(tree);

    // Make a series of modifications in persistent mode
    var t2 = t1.with(5,5).with(999,999);
    var t3 = t2.without(777).without(7);
    var t4 = t3.withPairs([[60,66],[6,6.6]], false);
    var t5 = t4.withKeys([199,299,399], true);
    var t6 = t4.without(200).without(300).without(400);
    var t7 = t6.withoutKeys([10,20,30], true);
    var t8 = t7.withoutRange(100, 200, false, true);

    // Check that it all worked as expected
    expectTreeEqualTo(t1, list);
    list.set(5, 5);
    list.set(999, 999);
    expectTreeEqualTo(t2, list);
    list.delete(777);
    list.delete(7);
    expectTreeEqualTo(t3, list);
    list.set(6, 6.6);
    expectTreeEqualTo(t4, list);
    list.set(199, undefined);
    list.set(299, undefined);
    list.set(399, undefined);
    expectTreeEqualTo(t5, list);
    for(var k of [199, 299, 399, 200, 300, 400])
      list.delete(k);
    expectTreeEqualTo(t6, list);
    for(var k of [10, 20, 30])
      list.delete(k);
    expectTreeEqualTo(t7, list);
    for(var i = 100; i < 200; i++)
      list.delete(i);
    expectTreeEqualTo(t8, list);

    // Filter out all hundreds
    var t9 = t8.filter(k => k % 100 !== 0, true);
    for (let k = 0; k <= tree.maxKey()!; k += 100)
      list.delete(k);
    expectTreeEqualTo(t9, list);
  });

  test("Issue #2 reproduction", () => {
    const tree = new BTree<number>([], (a, b) => a - b, maxNodeSize);
    for (let i = 0; i <= 1999; i++) {
      tree.set(i, i);
      if (tree.size > 100 && i % 2 == 0) {
        const key = i / 2;
        tree.delete(key);
        tree.checkValid();
        expect(tree.size).toBe(i / 2 + 50);
      }
    }
  });

  test("entriesReversed when highest key does not exist", () => {
    const entries: [{ key: number}, number][] = [[{ key: 10 }, 0], [{ key: 20 }, 0], [{ key: 30 }, 0]];
    const tree = new BTree<{ key: number }, number>(entries, (a, b) => a.key - b.key);
    expect(Array.from(tree.entriesReversed({ key: 40 }))).toEqual(entries.reverse());
  });

  test("nextLowerPair/nextHigherPair and issue #9: nextLowerPair returns highest pair if key is 0", () => {
    const tree = new BTree<number,number>(undefined, undefined, maxNodeSize);
    tree.set(-2, 123);
    tree.set(0, 1234);
    tree.set(2, 12345);
    
    expect(tree.nextLowerPair(-2)).toEqual(undefined);
    expect(tree.nextLowerPair(-1)).toEqual([-2, 123]);
    expect(tree.nextLowerPair(0)).toEqual([-2, 123]);
    expect(tree.nextLowerKey(0)).toBe(-2);
    expect(tree.nextHigherPair(-1)).toEqual([0, 1234]);
    expect(tree.nextHigherPair(0)).toEqual([2, 12345]);
    expect(tree.nextHigherKey(0)).toBe(2);
    expect(tree.nextHigherPair(1)).toEqual([2, 12345]);
    expect(tree.nextHigherPair(2)).toEqual(undefined);
    expect(tree.nextLowerPair(undefined)).toEqual([2, 12345]);
    expect(tree.nextHigherPair(undefined)).toEqual([-2, 123]);

    for (let i = -10; i <= 300; i++) // embiggen the tree
      tree.set(i, i*2);
    expect(tree.nextLowerPair(-1)).toEqual([-2, -4]);
    expect(tree.nextLowerPair(0)).toEqual([-1, -2]);
    expect(tree.nextHigherPair(-1)).toEqual([0, 0]);
    expect(tree.nextHigherPair(0)).toEqual([1, 2]);
    
    expect(tree.nextLowerPair(undefined)).toEqual([300, 600]);
    expect(tree.nextHigherPair(undefined)).toEqual([-10, -20]);
  });

  test('Regression test for invalid default comparator causing malformed trees', () => {
    const key = '24e26f0b-3c1a-47f8-a7a1-e8461ddb69ce6';
    const tree = new BTree<string,{}>(undefined, undefined, maxNodeSize);
    // The defaultComparator was not transitive for these inputs due to comparing numeric strings to each other numerically,
    // but lexically when compared to non-numeric strings. This resulted in keys not being orderable, and the tree behaving incorrectly.
    const inputs: [string,{}][] = [
      [key, {}],
      ['0', {}],
      ['1', {}],
      ['2', {}],
      ['3', {}],
      ['4', {}],
      ['Cheese', {}],
      ['10', {}],
      ['11', {}],
      ['12', {}],
      ['13', {}],
      ['15', {}],
      ['16', {}],
    ];

    for (const [id, node] of inputs) {
      expect( tree.set(id, node)).toBeTruthy();
      tree.checkValid();
      expect(tree.get(key)).not.toBeUndefined();
    }
    expect(tree.get(key)).not.toBeUndefined();
  });
}
