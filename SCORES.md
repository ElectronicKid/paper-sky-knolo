# Paper Sky / Source notebook

The ten sections below are the only inputs to the Knowledge Image. The markup preceding each section names its source file.

<!-- scores/stagebook.md -->
# Paper Sky / Stagebook / Edition one

These miniature sky displays exist only on paper. The JSON on each starplate is the entire observation. Rows are successive frames. Stars A, B, C and so on run from left to right. A 1 is lit, a 0 is dark, and each ? can independently be either. No preference or probability is given.

A panel partitions stars into nonempty groups. Every star belongs to one group for the whole show. Each group receives one independent on or off choice per frame. Groups can happen to make identical choices. Singletons and entirely dark groups cost one channel each. The budget is the greatest number of groups allowed.

Report the smallest channel cost among completions (best), the largest minimum cost after seeing a completion (adapt), and the cost of choosing one partition before seeing any unknown cells (lock). Under lock, the on or off choices can still follow the completed frames.

For each plate report three flags: some completion fits, every completion fits, one partition fits all. A spot read reveals one ? exactly. Give the fewest adaptive reads in the worst case and all optimal first cells for each of two tasks. Decide stops when either every remaining completion fits or none fits. Reserve stops when either one partition covers all remaining completions or none of the completions fits. If settled, report zero and an empty list.

<!-- scores/drift.md -->
# Paper Sky / Plate 01 / DRIFT

Archive drift starplate. Use the separate stagebook specification.

The first pair already differ. Which square should a restorer read first to decide whether the display can be replayed?

```json
{"plate":"drift","budget":2,"frames":["000?","01??"]}
```

<!-- scores/glint.md -->
# Paper Sky / Plate 02 / GLINT

Archive glint starplate. Use the separate stagebook specification.

One photograph of four stars survives. The curator wants to sign off on the budget before committing to a control panel.

```json
{"plate":"glint","budget":2,"frames":["0?1?"]}
```

<!-- scores/orbit.md -->
# Paper Sky / Plate 03 / ORBIT

Archive orbit starplate. Use the separate stagebook specification.

Five fragments each show only a pair. Can the five glimpses be explained by the same two groups?

```json
{"plate":"orbit","budget":2,"frames":["01???","?01??","??01?","???01","1???0"]}
```

<!-- scores/prism.md -->
# Paper Sky / Plate 04 / PRISM

Archive prism starplate. Use the separate stagebook specification.

Both ends of the strip were exposed, but the second frame has faded away. Does fitting every restoration permit a permanent layout?

```json
{"plate":"prism","budget":4,"frames":["000111","??????"]}
```

<!-- scores/flare.md -->
# Paper Sky / Plate 05 / FLARE

Archive flare starplate. Use the separate stagebook specification.

One point is obscured in the middle frame. Check whether the missing observation actually matters to the wiring.

```json
{"plate":"flare","budget":3,"frames":["00101","1101?","11010"]}
```

<!-- scores/crane.md -->
# Paper Sky / Plate 06 / CRANE

Archive crane starplate. Use the separate stagebook specification.

The figure changes shape at each beat. Report the possible range before committing to a replay.

```json
{"plate":"crane","budget":3,"frames":["10?0?","011?0","1?1?0"]}
```

<!-- scores/ripple.md -->
# Paper Sky / Plate 07 / RIPPLE

Archive ripple starplate. Use the separate stagebook specification.

Two tracks are visible throughout. The second and fourth tracks can change independently wherever a square is missing.

```json
{"plate":"ripple","budget":3,"frames":["0?1?","0?1?","0?1?"]}
```

<!-- scores/dawn.md -->
# Paper Sky / Plate 08 / DAWN

Archive dawn starplate. Use the separate stagebook specification.

The archive recovered every cell. Try the same assessment on a complete strip.

```json
{"plate":"dawn","budget":3,"frames":["100101","010010","001000","110111"]}
```

<!-- scores/tide.md -->
# Paper Sky / Plate 09 / TIDE

Archive tide starplate. Use the separate stagebook specification.

There are six missing cells. Try reading one at a time, choosing each new location after seeing the last value.

```json
{"plate":"tide","budget":3,"frames":["1??00","010?1","?1001","?10?1"]}
```
