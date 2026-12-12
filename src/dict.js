import { base } from '$app/paths';
import { cellFillLen as chunkLen } from "./constants";
import { chunked, filterMap, keyToCmp, normalizedRegion } from "./util";
import { Heap } from 'heap-js';

export default async () => {
  const file = await fetch(`${base}/dict/words.txt`);
  const text = await file.text();
  const entries = filterMap(text.split('\n'), toEntry);

  const chunkIndex = new Map;
  for (const entry of entries) {
    const chunks = new Set(entry.chunks);
    for (const chunk of chunks) {
      const indexEntry = chunkIndex.get(chunk) || [];
      indexEntry.push(entry);
      chunkIndex.set(chunk, indexEntry);
    }
  }

  const exactChunkIndex = new Map;
  for (const entry of entries) {
    const len = entry.chunks.length;
    for (const [idx, chunk] of entry.chunks.entries()) {
      const key = exactChunkIndexKey(idx, chunk, len);
      const indexEntry = exactChunkIndex.get(key) || [];
      indexEntry.push(entry);
      exactChunkIndex.set(key, indexEntry);
    }
  }

  return { entries, chunkIndex, exactChunkIndex, filterFit, findFills };
}

// I hate javascript I hate javascript I hate javascript I hate javascript
const exactChunkIndexKey = (idx, chunk, length) => `${idx}${chunk}${length}`;

function wordFitsGrid(wordChunks, gridChunks, gridStart) {
  return wordChunks.every((chunk, idx) => {
    const cell = gridChunks[gridStart + idx];
    return chunk.includes(cell);
  });
}

function filterFit(gridChunks, pivotIndex, exact) {
  const fn = exact ? filterFitExact : filterFitInexact;
  let gridFills = fn.call(this, gridChunks, pivotIndex);

  gridFills.sort(keyToCmp(elem => [-elem.entry.score, elem.entry.word, elem.pivotIdx]));
  // this is `dedupe`, but we avoid writing a util function for it
  // because somehow JS has gotten away with being the only modern
  // language to not provide _equality_ out of the box.
  let prev = null;
  gridFills = gridFills.reduce((acc, elem) => {
    // XXX: this equality check is brittle and sucks.
    // in particular `entry` is doing an identity check.
    if (!(prev && elem.pivotIdx == prev.pivotIdx && elem.entry == prev.entry)) {
      acc.push(elem);
      prev = elem;
    }
    return acc;
  }, []);

  return gridFills;
}

function filterFitExact(gridChunks, pivotIdx) {
  let gridFills = [];

  // Pick a set of potential fills from our index
  let potentials = null;
  for (const [idx, chunk] of gridChunks.entries()) {
    if (chunk.length !== chunkLen) continue;
    const key = exactChunkIndexKey(idx, chunk, gridChunks.length);
    const pot = this.exactChunkIndex.get(key) || [];
    if (potentials == null || potentials.length > pot.length) potentials = pot;
  }

  if (potentials == null) {
    // When we've got no anchor points on an exact fill, we simply
    // find all words of the proper length.
    potentials = this.entries.filter(entry => entry.chunks.length === gridChunks.length);
  }

  // Filter the indexed potentials down to words that actually fit
  potentials = potentials.filter(entry => wordFitsGrid(entry.chunks, gridChunks, 0));
  return potentials.map(entry => ({ entry, pivotIdx }));
}

// Find words that fit the given `gridChunks`, such that they include the
// cell at `pivotIndex`.
// The exact length and position of matching words is otherwise unconstrained.
//
// ["", "AB", "", "CD"] <- gridChunks
//             ^ pivotIndex
function filterFitInexact(gridChunks, pivotIndex) {
  // pivotIndex is relative to gridChunks
  // anchorIdx is relative to gridChunks
  // wordIdx is relative to wordChunks

  // TODO: `gridFills` is sucks.
  // we want a Set<(String, usize)>,
  // but js makes this hell.
  // (usize => idx into `grid`)
  let gridFills = [];

  // This fn was written assuming a single (full) cell is enough to prune
  // a LOT of the full dictionary. This is true for a peapod; this is
  // NOT true for a crossword.
  //
  // Would be nice to run this fn nonblocking, or to have an alternate
  // strategy for crosswords. But I don't want to do any of that right now.
  if (chunkLen === 1) return gridFills;

  // `anchor` is the real-ass text closest to our pivot point.
  //   we use this to lookup potential words.
  // `pivot` is our focal cell. It's probably empty, but it _must_
  //   be included within the suggested word.
  const findLineFill = anchorIdx => {
    let anchor = gridChunks[anchorIdx];
    let words = this.chunkIndex.get(anchor) || [];
    for (const entry of words) {
      const wordChunks = entry.chunks;
      for (const [wordIdx, chunk] of wordChunks.entries()) {
        if (chunk === anchor) {  // try anchoring here
          // word       ["AB", "CD", "EF", "GH"]
          // grid [ "" ,  "" , "CD",  "" ,  "" ]
          //             anchor ^      ^ pivot
          // anchorIdx = 2
          //   wordIdx = 1

          // these are the indexes in `gridChunks` that delimit
          // where `word` would be placed.
          const gridStart = anchorIdx - wordIdx;
          const gridEnd = gridStart + wordChunks.length;

          const wordPivotIdx = pivotIndex - gridStart;
          // we wanna include the pivot pt in the words we're lookin for.
          // that's... the whole point.
          if (wordPivotIdx < 0 || wordPivotIdx >= wordChunks.length) continue;
          const pivot = wordChunks[wordPivotIdx];

          if (gridStart < 0) continue; // `word` starts too early
          // bad boundary: can't place the bookending wall
          if (gridStart > 0 && gridChunks[gridStart - 1]) continue;

          if (gridEnd > gridChunks.length) continue; // `word` ends too late
          // bad boundary: can't place the bookending wall
          if (gridEnd < gridChunks.length && gridChunks[gridEnd]) continue;

          // all characters fit
          const fits = wordFitsGrid(wordChunks, gridChunks, gridStart);
          if (!fits) continue;

          // we good!
          gridFills.push({ entry, pivotIdx: wordPivotIdx});
        }
      }
    }
  };

  if (gridChunks[pivotIndex].length === chunkLen) {
    findLineFill(pivotIndex);
  } else {
    // find words that fit:
    // - previous filled cell from pivot (& include pivot)
    for (let idx = pivotIndex; idx >= 0; idx--) {
      if (gridChunks[idx].length === chunkLen) {
        findLineFill(idx);
        break
      }
    }

    // find words that fit:
    // - next filled cell from pivot (& include pivot)
    for (let idx = pivotIndex; idx < gridChunks.length; idx++) {
      if (gridChunks[idx].length === chunkLen) {
        findLineFill(idx);
        break
      }
    }
  }

  return gridFills;
}

const toEntry = line => {
  let [word, score] = line.split(';');
  if (!word.match(`^([A-Z]{${chunkLen}})+$`)) return null;

  score = +score;
  const chunks = chunked(word);
  return { word, score, chunks }
}

// Find valid fills for an entire `sub`grid.
//
// Yields results from an async iterator `searcher`. Each result is
// of the form `{ sub, words }`.
// - `sub` is a copy of the subgrid, populated with the found fill
// - `words` is an array of the (new) words in the fill. Each element is
//   of the form `{ entry, id }`.
//   - `entry` is our standard `toEntry`
//   - `id` is a crossword clue id, eg `5A` or `12D`, relative to the subgrid.
//
// This function also exposes a rough progression tracking metric `searchProgress`.
// It is of the form `{ value, max }`, representing a fraction of
// progress through the search (value/max).
// This object updates automatically as the iterator progresses.
//
// The `heartbeat` argument is optional. If an async function is passed
// it will be called regularly as a check-in, to give callers an opportunity
// to temporarily take control from the searcher. For example, without a
// `heartbeat` the search function will prevent UI updates until it finds
// the next result, which may take an unacceptably long time.
//
// If the `heartbeat` async function returns a truthy value the search
// will be halted.
function findFills(sub, heartbeat) {
  const order = pickSuggestionOrder(sub);
  const searchProgress = { value: 0, max: 0 };
  const searcher = findFillsAiter.call(this, searchProgress, sub, order, heartbeat);
  return { searcher, searchProgress };
}

// Return all the unfilled lines in a `sub`grid, in an order deemed
// favorable for the `findFills` process.
//
// The fill order picking algorithm is roughly:
// - enumerate all the lines we need (filtering out fully-filled lines),
//   and max-heap em by:
//   - `max(# chars already filled), min(# chars missing)`
//   - this prefers words with more anchors, which should let us prune faster.
// - as you pick each one, insert each (new) cross fill back into the heap,
//   with the weight updated
// - keep pluckin from the heap, discarding lines we've already plucked
//
// After we've got the fill order, we can run a suspendable DFS
// following that order without having to think too hard about it.
// See `findFillsAiter`.
const pickSuggestionOrder = sub => {
  // Collect all the lines
  const priorityComparator = (a, b) => b.filled - a.filled || a.missing - b.missing;
  const frontier = new Heap(priorityComparator);
  const current = new Map;
  const fromPattern = args => {
    const pattern = args.pattern;
    const len = pattern.length;
    const missing = pattern.reduce((agg, fill) => agg + (fill.length !== chunkLen), 0);
    if (!missing) return null;
    const filled = len - missing;
    const end = args.start + args.step * pattern.length;
    return { missing, filled, end, ...args };
  }
  for (let idx = 0; idx < sub.grid.length; idx++) {
    const x = idx % sub.width;
    const y = Math.floor(idx / sub.width);
    const cell = sub.grid[idx];
    if (cell.acrossClue != null) {
      const across = sub.acrossPattern({x, y});
      const elem = fromPattern({
        pattern: across.pattern,
        start: idx,
        step: 1,
        dir: "across",
        id: `${cell.number}A`,
      });
      if (elem) {
        frontier.push({...elem});
        current.set(elem.id, elem);
      }
    }
    if (cell.downClue != null) {
      const down = sub.downPattern({x, y});
      const elem = fromPattern({
        pattern: down.pattern,
        start: idx,
        step: sub.width,
        dir: "down",
        id: `${cell.number}D`,
      });
      if (elem) {
        frontier.push({...elem});
        current.set(elem.id, elem);
      }
    }
  }

  // Determine an order
  const order = [];
  const seenLines = new Set;
  const seenCells = new Set; // XXX: could be a `bool[]` instead.
  const pick = ({start, step, end, id}) => ({start, step, end, id});
  let elem;
  while (elem = frontier.pop()) {
    if (seenLines.has(elem.id)) continue;
    seenLines.add(elem.id);

    // Track which `cells` we're actually updating with this line.
    // ie: which cells aren't being updated by another line
    const cells = [];
    for (let idx = elem.start; idx < elem.end; idx += elem.step) {
      const fill = sub.grid[idx].fill;
      const isFilled = fill.length === chunkLen;
      if (isFilled || seenCells.has(idx)) continue;
      seenCells.add(idx);
      cells.push([idx, fill]);

      // update `missing` and `filled` on the cross line
      const x = idx % sub.width;
      const y = Math.floor(idx / sub.width);
      // note these conditions are intentionally swapped: we're seeking the cross line.
      const crossCell = elem.dir === "across" ? sub.downClueCell({x, y}) : sub.acrossClueCell({x, y});
      const crossNum = crossCell?.cell?.number;
      if (crossNum == null) continue; // no cross line
      const crossId = elem.dir === "across" ? `${crossNum}D` : `${crossNum}A`;
      const cross = current.get(crossId);
      if (!cross) continue; // no cross line
      cross.missing -= 1;
      cross.filled += 1;
      frontier.push({...cross});
    }
    order.push({...pick(elem), cells});
  }
  // order: {cells: [idx, fill], start, step, end }}
  return order;
}

async function* findFillsAiter(progress, sub, order, heartbeat) {
  if (!order.length) return;
  // Don't suggest fill with duplicate words in it.
  // Like, cmon man.
  const seenWords = new Set;

  // Each element of the stack contains the following properties:
  // - `fills`: a list of words (`string[]`) which could fit this line
  // - `seek`: the index in `fills` of the next word we're going to try
  // - `cur`: the index in `fills` of the word currently slotted into the grid.
  // - `stack[i]`'s `start`, `step`, and `id` are copied from `order[i]`, for convenience.
  //   These define how to walk the line.
  const stack = [];
  // &mut stack, &sub, &order, &this
  const addFrame = () => {
    const { start, step, end, id } = order[stack.length];
    const gridChunks = [];
    for (let idx = start; idx < end; idx += step) {
      gridChunks.push(sub.grid[idx].fill);
    }
    const gridFills = this.filterFit(gridChunks, 0, true);
    const fills = gridFills.map(({entry}) => entry);
    stack.push({ fills, seek: 0, cur: null, start, step, id });
  }
  addFrame();
  progress.max = stack[0].fills.length;

  while (true) {
    if (heartbeat && await heartbeat()) return;
    progress.value = stack[0].cur || 0;
    // # Succ
    // Pop frames with no more potential words
    let top;
    while ((top = stack[stack.length - 1]) && top.seek >= top.fills.length) {
      if (top.cur != null) seenWords.delete(top.fills[top.cur].word);
      stack.pop();
      // reset the cells set by this slot
      for (let [idx, fill] of order[stack.length].cells) {
        sub.grid[idx].fill = fill;
      }
    }
    // no more possible fills
    if (!top) return;

    // apply the next word
    const entry = top.fills[top.seek];
    const word = entry.word;
    if (seenWords.has(word)) {
      top.seek++;
      continue;
    }
    seenWords.add(word);
    if (top.cur != null) seenWords.delete(top.fills[top.cur].word);
    top.cur = top.seek;
    let idx = top.start;
    for (const fill of entry.chunks) {
      sub.grid[idx].fill = fill;
      idx += top.step;
    }
    top.seek++;

    // if we've filled our slots, yield this as a possible fill
    if (stack.length === order.length) {
      const words = stack.map(({cur, fills, id}) => ({entry: fills[cur], id}));
      yield { sub: sub.clone(), words };
      continue;
    }
    // otherwise, add a frame
    addFrame();
  }
}
