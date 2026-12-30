# SPDX-License-Identifier: Apache-2.0
"""Independent finite check. Python 3.9+, standard library, Node on PATH."""
import argparse
import itertools
import json
import re
import subprocess
from functools import lru_cache
from pathlib import Path

ROOT = Path(__file__).resolve().parent
LETTERS = "ABCDEFG"


def worlds(rows):
    """Expand observations, charging one channel per distinct completed column."""
    w = rows[0]
    count = "".join(rows).count("?")
    for bits in itertools.product("01", repeat=count):
        free = iter(bits)
        data = ["".join(next(free) if v == "?" else v for v in row) for row in rows]
        yield tuple("".join(row[c] for row in data) for c in range(len(w)))


def facts(rows, budget):
    cells = [LETTERS[c] + str(r + 1) for r, line in enumerate(rows)
             for c, v in enumerate(line) if v == "?"]
    states = list(worlds(rows))
    costs = [len(set(s)) for s in states]
    count = len(states)
    masks = [count >> (i + 1) for i in range(len(cells))]
    possible = [cost <= budget for cost in costs]
    essential = [cell for cell, b in zip(cells, masks)
                 if any(possible[t] != possible[t ^ b] for t in range(count))]

    def static(group):
        # A fixed partition can pool exactly those columns equal in every surviving row of
        # the truth table. This uses no graph coloring or symbolic unknown-handling rules.
        return len(set(zip(*(states[i] for i in group))))

    @lru_cache(maxsize=None)
    def plan(group, reserve):
        if not any(possible[t] for t in group):
            return 0, ()
        if all(possible[t] for t in group) and (not reserve or static(group) <= budget):
            return 0, ()
        depths = {}
        for label, bit in zip(cells, masks):
            dark = tuple(x for x in group if not (x & bit))
            lit = tuple(x for x in group if x & bit)
            if dark and lit:
                depths[label] = 1 + max(plan(dark, reserve)[0], plan(lit, reserve)[0])
        depth = min(depths.values())
        return depth, tuple(k for k, v in depths.items() if v == depth)

    total = tuple(range(count))
    truth = dict(best=min(costs), adapt=max(costs), lock=static(total),
                 some=any(possible), every=all(possible), fixed=static(total) <= budget)
    for goal in ("decide", "reserve"):
        depth, first = plan(total, goal == "reserve")
        truth[goal] = dict(reads=depth, first=list(first))
    plan.cache_clear()
    return states, truth, essential


def verify(rows, budget, answer):
    states, truth, essential = facts(rows, budget)
    for field, ref in truth.items():
        assert type(answer[field]) is type(ref) and answer[field] == ref, (field, ref, answer[field])
    names = LETTERS[:len(rows[0])]
    for goal in ("best", "adapt", "lock"):
        groups = answer["examples"][goal]
        assert len(groups) == truth[goal]
        assert all(group["stars"] for group in groups)
        assert sorted("".join(g["stars"] for g in groups)) == list(names)
        cols = {c: group["history"] for group in groups for c in group["stars"]}
        if goal == "lock":
            for group in groups:
                ids = [names.index(c) for c in group["stars"]]
                assert all(len({s[i] for i in ids}) == 1 for s in states)
                assert all(group["history"] == "".join(row[i] for row in rows) for i in ids)
        else:
            assert tuple(cols[c] for c in names) in states
            assert len(set(cols.values())) == truth[goal]
    # Every possible star-history edge must be covered at the reported cost.
    cover = answer["cover"]
    left, right = set(cover["stars"]), set(cover["histories"])
    assert len(left) + len(right) == truth["adapt"]
    assert len(left) == len(cover["stars"]) and len(right) == len(cover["histories"])
    assert left <= set(names) and right <= {v for s in states for v in s}
    assert all(names[c] in left or v in right for s in states for c, v in enumerate(s))
    forced = {names[i] + names[j] for i, j in itertools.combinations(range(len(names)), 2)
              if all(s[i] != s[j] for s in states)}
    assert sorted(answer["conflicts"]) == sorted(forced)
    return len(states), len(essential)


def bulk_cases(wide):
    shapes = [(1, 1), (1, 4), (4, 1), (2, 2), (3, 2), (2, 3)]
    if wide:
        shapes += [(4, 2), (2, 4), (3, 3)]
    for height, width in shapes:
        for stream in itertools.product("01?", repeat=height * width):
            rows = ["".join(stream[j:j + width]) for j in range(0, len(stream), width)]
            for k in range(1, width + 1):
                yield rows, k


def ask(cases):
    program = """
      const {assess}=require('./engine.js');
      const cases=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
      console.log(JSON.stringify(cases.map(([board,k])=>assess(board,k))));
    """
    proc = subprocess.run(["node", "-e", program], input=json.dumps(cases), stdout=subprocess.PIPE,
                          text=True, check=True, cwd=ROOT)
    out = json.loads(proc.stdout)
    assert len(out) == len(cases)
    return out


def main():
    if not __debug__:
        raise SystemExit("Tests need Python assertions. Drop -O.")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--wide", action="store_true", help="also exhaust 4x2, 2x4 and 3x3")
    args = parser.parse_args()
    plates = []
    book = (ROOT / "SCORES.md").read_text(encoding="utf-8")
    for block in re.findall(r"```json\n([^\n]+)\n```", book):
        plates.append(json.loads(block))
    assert len(plates) == 9
    cases = [(p["frames"], p["budget"]) for p in plates]
    total = 0
    print("plate   worlds  essential  B/A/L  decide  reserve")
    for (rows, k), p, answer in zip(cases, plates, ask(cases)):
        n, ess = verify(rows, k, answer)
        total += n
        print(f"{p['plate']:7} {n:6}  {ess:9}  {answer['best']}/{answer['adapt']}/{answer['lock']}"
              f"  {answer['decide']['reads']:6}  {answer['reserve']['reads']:7}")
        if p["plate"] == "tide":
            assert ess == 6 and answer["decide"]["reads"] == 4
    print(f"PASS | {len(plates)} plates, {total:,} completions", flush=True)
    stream = bulk_cases(args.wide)
    checked = inst = 0
    while True:
        chunk = list(itertools.islice(stream, 2048))
        if not chunk:
            break
        for (rows, k), answer in zip(chunk, ask(chunk)):
            try:
                n, _ = verify(rows, k, answer)
            except AssertionError as e:
                raise AssertionError((rows, k, str(e))) from e
            checked += 1
            inst += n
        if args.wide and checked % 16384 == 0:
            print(f"Checked {checked:,}", flush=True)
    print(f"PASS | {checked:,} exhaustive board/budget cases, {inst:,} completions")


if __name__ == "__main__":
    main()
