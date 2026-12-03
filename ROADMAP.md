# Interpreter + "Explain my code" roadmap

Each version is built **just before** the first class that needs it, together with that class's lesson
kit. Every version ships with: interpreter tests, new pictures for Explain my code, new cost-model
entries for the complexity analyzer, and a golden answer key of realistic programs **measured with
g++** (like tests/complexity-golden-v2.json). Release rule: 0 wrong.

| Version | Adds to the language | New pictures (Explain my code) | Build before |
|---|---|---|---|
| v1 (done) | scalars, loops, functions, simple recursion | value track, value bar, iteration table, call stack | — |
| v2 (done) | arrays, 2D arrays | array cells, range (binary search) | — |
| v3 | `char`, `string` | character cells, pointers on strings | Class 22 Strings |
| v3.5 | `& \| ^ ~ << >>` | bits of a number | Class 31 Bit Manipulations 1 |
| v4 | `vector`, `pair`, `sort`, `unordered_map/set`, `map/set` | hash table buckets, sorted set | Class 41 Hashing 1 (vector/sort earlier if a class uses them) |
| v4.5 | full recursion tools | recursion tree + call stack | Class 45 Recursion 1 |
| v5 | `struct`, pointers, `new` / `delete` | linked list | first Linked List class |
| v6 | `stack`, `queue`, `deque`, `priority_queue` | stack, queue, heap (tree + array) | DSA 2: Stack / Queue / Heaps |
| v7 | trees of `Node*` (left/right) | binary tree / BST, traversal order | Trees |
| v8 | adjacency lists | graph (like Class 2's petrol-bunk map), BFS/DFS | Graphs |
| v9 | DP tables | DP table filling cell by cell | Dynamic Programming |

Explain my code chooses the picture from the code: `Node* next` → linked list, `Node* left/right` →
tree, `stack<…>` → stack, `vector<vector<int>> adj` → graph, recursion → recursion tree.

Outside the supported subset: code map + complexity where possible, and a clear "can't animate this
yet" message. Never a fake animation, never a confident wrong complexity.

## Languages (docs/LANGUAGES.md)

All languages share one IR, interpreter, analyzer, Explain my code and Practice judge; each adds a
front end with its exact rules and its own measured answer key (golden programs translated and run
with the real compiler/interpreter here: gcc, python3, javac).

| Step | Language | How | When |
|---|---|---|---|
| Part 16 | shared IR + **C** | own parser; printf/scanf like gcc; Input box | right after Part 15 (Class 6.5 is in C) |
| next | **Python** | real Python in the browser (Pyodide, loaded only when chosen) traced line by line; ints never overflow, `//` floors | after C |
| then | **Java** | own parser (static methods, arrays, ArrayList, HashMap, Scanner) | after Python |

Each later interpreter version (strings, bits, STL, recursion tree, pointers, stacks, trees, graphs,
DP) is added for every available language at the same time.
