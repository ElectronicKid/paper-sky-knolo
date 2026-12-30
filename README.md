# Paper Sky

**Can a correct retrieval still lead to a wrong decision?** In a paper planetarium, some lights disappeared from the log. An agent has to tell a curator if the show can run on a limited number of channels. Try **Glint**. Two channels work for every possible restoration. Committing to the groups *before* seeing the restoration takes four.

![Paper Sky showing two different outcomes of the next observation on Tide](workbench.png)

A local Knolo V5 pack, a bilingual workbench, and a small JSONL benchmark. Nine invented observations and one rulebook go into the image. The solver, answer key and tests stay outside it.

## Try it

- Open [index.html](index.html) from a local copy in a browser that allows local scripts. No server, model, account or installation is needed. Pick **Drift**, compare both outcomes for D1, then change the goal from *Decide fit* to *Reserve groups*. The evidence dialog links the original sources and receipts. Assumed readings stay in memory.
- With Node 24, run these commands from the repository root. No packages are needed for this step.

```sh
node test.mjs
node bench.mjs tasks drift
node bench.mjs key drift | node bench.mjs score drift
```

The last command is a self-test. To compare agents, give each one line of `tasks` at a time and pass only its JSON answers to `score`. Omit the plate name to run all nine. The grader reports wrong evidence separately from incorrect costs, quantifiers and reading plans. [Protocol, examples and limitations](METHOD.md).

## Test a strategy on every restoration

An agent may claim it can decide Tide in four reads. Ask it for a branching plan and execute that plan on every completion.

```sh
node plan.mjs task tide decide
node plan.mjs key tide decide | node plan.mjs score tide decide
```

The reference plan covers 64 possible shows with seven leaves and at most four reads. The checker accepts alternate optimal trees, distinguishes correct but wasteful ones, and returns a concrete counterexample for a false claim. With `reserve`, a success leaf must give one partition that works for every remaining show. No submitted code runs. [Decision tree format](METHOD.md#decision-trees).

## Check the Knolo evidence

The [image](sky.v5) was exported by Knolo Box from just the ten [source records](SCORES.md) in an isolated scores folder. Its [pin](pin.json) is

```json
{
  "byteSha256": "d71ecd4e488c3edeea9757139f0953542976da682ef043b4fd9c23b7dcc29f9e",
  "stateRoot": "sha256-7684889dcac868cbbbb24b1129b50c5a500ff28dd1ddf960ccef965edba2cc09"
}
```

With `@knolo/cli@6.2.11` on PATH, verify a single stored receipt offline.

```sh
knolo receipt verify drift.receipt.json --pack sky.v5
knolo receipt cite drift.receipt.json --pack sky.v5
```

<details>
<summary>Recorded CLI results for “starplate drift”</summary>

**verify**

```json
{
  "ok": true,
  "version": "knolo-receipt-bundle-v1",
  "type": "openclaw-knolo-query-v1",
  "receiptId": "qr_7c1b6e1dfcc346efb7425fce",
  "byteSha256": "d71ecd4e488c3edeea9757139f0953542976da682ef043b4fd9c23b7dcc29f9e",
  "stateRoot": "sha256-7684889dcac868cbbbb24b1129b50c5a500ff28dd1ddf960ccef965edba2cc09",
  "principal": "box:reader",
  "redactedCaller": false,
  "integrity": "record-and-replay",
  "decision": "allow"
}
```

**cite**

```json
{
  "version": "knolo-verified-answer-v1",
  "bundleSha256": "sha256-84031faf9b12f22c52f8f8366899e73047eb0b4385d2923d2e3c2adc7abe7190",
  "pack": {
    "byteSha256": "d71ecd4e488c3edeea9757139f0953542976da682ef043b4fd9c23b7dcc29f9e",
    "stateRoot": "sha256-7684889dcac868cbbbb24b1129b50c5a500ff28dd1ddf960ccef965edba2cc09"
  }
}
```

</details>

[All 13 verify and cite results](audit.json) · [Rulebook receipt](stagebook.receipt.json) · [Drift receipt](drift.receipt.json)

The remaining eleven [archived receipts](other-receipts.json) are keyed by plate or control. Replay restores each bundle byte for byte before passing it to the CLI.

A receipt checks retrieval integrity. It does not prove the conclusion, who produced it, or that an agent used the evidence. The two control queries `starplate` and `starplate marigold` return the same three object IDs with **different match quality**. A third, `marigold`, returns zero hits. None is a valid plate citation.

### Full local replay

On Node 24 with the five pinned tools listed in [package.json](package.json), run `node replay.mjs`. Use `--modules /absolute/path/to/node_modules` to point at a separate installation. If starting with an empty machine, the optional tool installation needs registry access. The replay itself is local.

```sh
npm ci --ignore-scripts --no-audit --no-fund
node replay.mjs
python3 oracle.py
```

The replay rebuilds and byte-compares the image, checks the MCP mount, searches and reads the sources, exports fresh receipts and verifies and cites **both** live and archived bundles. The independent Python check enumerates 33,007 completions and a separate grid of small cases. Use `--wide` for 102,630 board/budget cases. [How the checks work](METHOD.md#reproduction).

## Provenance

Original synthetic scores, code, tests, vector illustration and documentation made with **OpenAI Codex**. AI was used throughout creation, testing and editing. No outside datasets, imagery, private memories or transcripts are included. These objects describe a fictional puzzle. The exhibit controls no devices and has no affiliation with the Knolo project.

[Apache-2.0](LICENSE). No exclusivity or human authorship is claimed. Knolo tools are installed separately.
