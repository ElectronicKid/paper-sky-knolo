# Field notes

## Give an agent one case

Run `node bench.mjs tasks drift`. The line includes the stagebook, a single observation, their reference pairs and an answer format. Ask the agent to use only that line and return a single JSON object on one line. Save the response as `agent.jsonl` and run

```sh
node bench.mjs score drift < agent.jsonl
```

For all plates, leave out `drift` in both commands. Use a fresh context per line if comparing agents. The models need no filesystem access. Keep the answer key and workbench away from the model being measured. This is an open regression fixture, so familiarity with the published answers can inflate scores.

Each reference pair is the object ID of one direct hit and the digest of the **archived** bundle for that hit. The rulebook and plate are distinct. Do not substitute a fresh receipt digest even if a fresh search agrees. IDs and timestamps change on replay. The corresponding source text and stable query results are checked separately.

<details>
<summary>Worked answer for Drift, expanded for reading</summary>

```json
{
  "plate": "drift",
  "references": {
    "rules": {
      "objectId": "sha256-553beae9911dfa41710f78440d9b9019aa0f9a504848d66fde98552dc7a20cec",
      "bundleSha256": "sha256-3b7251c6dbe30a81b19c37ac09023e3e08a2dbfe29ae39bdf73e3b92cfb131bb"
    },
    "observation": {
      "objectId": "sha256-dbf5bf76d949a50e63ca67f87a47510e5cd13a27396df7cb3d3ef63a60cb42a7",
      "bundleSha256": "sha256-84031faf9b12f22c52f8f8366899e73047eb0b4385d2923d2e3c2adc7abe7190"
    }
  },
  "cost": [
    2,
    3,
    4
  ],
  "fits": [
    true,
    false,
    false
  ],
  "decide": {
    "reads": 1,
    "first": [
      "D1"
    ]
  },
  "reserve": {
    "reads": 3,
    "first": [
      "D1",
      "C2",
      "D2"
    ]
  }
}
```

A and B are different and both start dark. If D starts lit, it cannot join either one. If D starts dark, its second value can always join either A or B, and so can C. A single read settles feasibility. If D starts dark and the groups have to be fixed, the second values of C and D both matter. In that branch all three missing cells must be read to commit safely.
</details>

The grader requires exactly one answer per requested plate. Opening cells are compared as sets with duplicates rejected. Field names, types and values are exact. Malformed lines, missing cases, swapped citations, optimistic claims, a wrong depth or an incomplete list of first moves cost the case. No points are awarded merely for a matching receipt. The process exits 0 on success and nonzero on failure. Grading reads JSON only. It never executes code from a response.

| Diagnostic | Try changing this in the worked answer |
| --- | --- |
| `evidence` | Use Glint's valid observation pair for Drift |
| `bounds` | Report two channels under every completion |
| `quantifiers` | Say that every restoration fits |
| `decide-first` | Choose C2 as the first read |
| `reserve-depth` | Treat finding out whether we can fit as reserving the groups |

For an independent host test, mount `sky.v5` with the [published MCP server](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/pack-share-mount.md). Search for `stagebook edition` and `starplate drift` at limit 3. Use `knolo_get` on each returned object with the pinned state root. Compare the texts and IDs to the two records in `tasks drift`. Only the two archived references for that task are accepted by the grader.

## Decision trees

To test a policy, give an agent one `task` object from `node plan.mjs task glint reserve`. The agent returns one JSON object. It repeats the plate, goal and references and adds a `tree`. Run `node plan.mjs score glint reserve < response.json`. Answers are limited to 128,000 characters and 1,023 nodes. All supplied cases admit smaller optimal plans. The checker branches over all completions and never evaluates user code.

- An internal node such as `{"read":"D1","dark":"fits","lit":"impossible"}` must query an unread cell. Both subtrees must be present.
- `"impossible"` requires every remaining completion to exceed the budget.
- For `decide`, `"fits"` requires every remaining completion to fit. Each completion may have its own partition.
- For `reserve`, a success leaf such as `{"groups":["AB","CD"]}` must give one partition that fits *all* remaining completions. Every star must appear once. The channel count must fit the budget and all members of a group must agree throughout each show.

For example, even a correctly cited answer to Glint that commits to AB and CD at the root will fail. One restoration is `0010`. It fits on two channels but C and D disagree. The checker returns

```json
{"ok":false,"error":"these-stars-diverge","path":[],"pair":"CD","frame":1,"counterexample":{"frames":["0010"],"requiredChannels":2}}
```

To reproduce this error using Node only, run

```sh
node plan.mjs key glint reserve | node -e 'const x=JSON.parse(require("fs").readFileSync(0,"utf8")); x.tree={groups:["AB","CD"]}; console.log(JSON.stringify(x))' | node plan.mjs score glint reserve
```

This test **should** exit with status 1. A sound tree earns full credit only if its longest path reaches the optimal depth. The checker evaluates concrete column histories to establish correctness before consulting the symbolic planner for the depth comparison. A non-optimal but correct policy reports `sound: true` and `ok: false`. The standalone Python sweep independently verifies the depth targets.

## Why the answers are exact

One **history** is a column of the table. In a complete show the fewest possible channels equal the number of distinct histories. Different histories cannot share a channel and all copies of one history can. A channel may turn on or off each frame. Only its group membership is fixed.

| Plate | Budget | Best | After reveal | Fixed | Decide | Reserve | A useful test |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Drift | 2 | 2 | 3 | 4 | 1 | 3 | Learning feasibility can be cheaper than choosing a panel |
| Glint | 2 | 2 | 2 | 4 | 0 | 2 | Every restoration fits with different groupings |
| Orbit | 2 | 3 | 5 | 5 | 0 | 0 | Five incompatible pairs form an odd cycle |
| Prism | 4 | 2 | 4 | 6 | 0 | 6 | Histories cap the worst case below the star count |
| Flare | 3 | 2 | 3 | 3 | 0 | 0 | A missing value need not matter |
| Crane | 3 | 3 | 5 | 5 | 5 | 5 | All five reads can be necessary |
| Ripple | 3 | 2 | 4 | 4 | 6 | 6 | Two independent uncertain columns |
| Dawn | 3 | 3 | 3 | 3 | 0 | 0 | A complete record |
| Tide | 3 | 3 | 5 | 5 | 4 | 4 | Six influential bits, four adaptive reads |

**Best.** Join two stars by an edge if any two known readings in the same frame disagree. A group is feasible exactly when it contains no edge. In each frame, any known readings in that group then agree. If none is known, either value works. The search considers all partitions in first-use order and drops branches that cannot improve the incumbent. Filling unconstrained group values with zero produces a witness. Orbit requires three groups even though no three stars are pairwise incompatible.

**After reveal.** A star may use any complete history matching its known bits. Draw an edge from each star to each of its possible histories. From any completed show, selecting one representative per distinct history gives a matching. Conversely any matching can be realized, because all other stars can be completed independently. The maximum matching gives the highest minimum cost. The solver also finds a vertex cover of equal size by following alternating paths from unmatched stars. The Python check verifies that every compatible pair is covered. Thus no matching can be larger.

**Fixed.** A star with a missing bit can be made to disagree with any other star in that frame, including another incomplete star. It needs its own channel. The other stars can share exactly when their complete histories match. This relies on the explicit independence assumption.

**Active reading.** Stop at depth zero if no restoration fits. Otherwise, Decide stops when every restoration fits and Reserve stops when one partition fits all. At every other state compute

```text
cost(cell) = 1 + max(depth(after dark), depth(after lit))
depth = min cost(cell) over unread cells
```

The answer includes every cell attaining that minimum. On Tide, six distinct pairs of outcomes can witness the relevance of each bit in turn. Omitting any one bit from a fixed set of reads loses information needed for some decision. Choosing the next cell *after* seeing the last answer takes only four reads in the worst case. The comparison uses a set of queries chosen in advance.

The JS engine accepts up to seven stars by six frames. Planning is limited to nine unknowns in unsettled cases. Orbit has fifteen, yet its contradiction settles both tasks immediately. The engine is intended for small puzzles. It makes no probabilistic or general scaling claims.

## Reproduction

1. Install the pinned development tools once if needed. See [README](README.md). Node 24.22.3 on Linux was used. `node replay.mjs` runs the published tools from a private temporary directory with a fresh home and only a temporary scores folder configured for Box. Only the ten marked sections of [SCORES.md](SCORES.md) are materialized, one per file. It refuses a changed input inventory, uses no private override, and checks the export findings, scope, chunk count, byte digest, state root and policy.
2. The script mounts that image on the local stdio MCP server under synthetic caller `observatory` and principal `box:reader`. It calls `knolo_verify`, `knolo_search` and `knolo_get` and compares the retrieved full text with the original files, including the line locators. The ten direct queries have ten different targets. Three controls exercise broad, partial and empty results.
3. It exports each fresh result with the CLI, verifies and cites it, and does the same for the archived bundles. It binds the query, caller, plan, ranked results and returned IDs to the replay. It compares the archive results with [audit.json](audit.json) and checks the offline exhibit's atlas. An answer is checked separately by the grader. Neither checking a standalone bundle nor running the fast tests authenticates a release publisher.
4. To capture a different run without touching these files, use `node replay.mjs --capture ../new-paper-sky` with a **new** destination. The new archive has its own receipt IDs, hashes and corresponding atlas. The original bundle hashes remain the reference for this edition. For the eleven entries in [other-receipts.json](other-receipts.json), the individual bytes are UTF-8 JSON with two-space indentation in stored key order and a trailing line feed. Replay checks each digest. Two [standalone](drift.receipt.json) [examples](stagebook.receipt.json) are ready for direct CLI use.
5. `python3 oracle.py` uses only Python's standard library and Node on PATH. It enumerates every completion, counts distinct column strings, compares each column across all surviving outcomes for a common partition, and recursively splits the actual set of outcomes by the next revealed bit. It checks every witness, forced conflict, matching bound, decision depth and first move against the JavaScript implementation. With `--wide` the additional rectangular shapes reach 3×3, 4×2 and 2×4. The sweep counts a different budget as a separate case.

Upstream references include the [pack guide](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/pack-share-mount.md), [portable receipts](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/receipt-bundle.md) and [verified answers](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/verified-answer.md).
