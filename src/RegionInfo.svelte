<script>
  import { Heap } from 'heap-js';
  import { cellFillLen } from './constants';
  import { normalizedRegion } from './util';
  import SuggestionsBox from './SuggestionsBox.svelte';

  export let dict;
  const maxResults = 100;

  export let gridCallbacks;
  export let selectedRegion;
  const {
    getSelectedRegion,
    setFillFromSubgrid,
    setPreviewFromSubgrid,
    clearPreview,
  } = gridCallbacks;

  let acrossSuggs = null;
  let downSuggs = null;

  // {slot: {word}}
  let suggestionsByWord = new Map;
  let suggestions = [];
  let searchedRegion = null;
  let searchedSubgrid = null;
  let status = "start";
  // We don't know ahead of time how many possibilities we're going to be checking overall,
  // but we know how many possibilities our first line has. `progress` is the
  // `{value, max}` progress of the first line in the stack in the region search.
  let progress = null;
  $: searchedOffset = searchedRegion && {offX: searchedRegion.minX, offY: searchedRegion.minY};
  $: ready = status !== "searching";

  const populateSuggestions = (selectedRegion) => {
    if (selectedRegion == null || searchedRegion == null || searchedSubgrid == null) return;
    acrossSuggs = null;
    downSuggs = null;
    const {minX, minY, maxX, maxY} = searchedRegion;
    let {x, y} = selectedRegion;

    // outta bounds
    if (x < minX || x > maxX || y < minY || y > maxY) return;
    x -= minX;
    y -= minY;
    const across = searchedSubgrid.acrossClueCell({x, y});
    const down = searchedSubgrid.downClueCell({x, y});

    if (across.cell.number != null) {
      const fill = suggestionsByWord.get(`${across.cell.number}A`);
      const pivotIdx = across.pivotIdx;
      acrossSuggs = fill && [...fill.values().map(entry => ({entry, pivotIdx}))];
    }
    if (down.cell.number != null) {
      const fill = suggestionsByWord.get(`${down.cell.number}D`);
      const pivotIdx = down.pivotIdx;
      downSuggs = fill && [...fill.values().map(entry => ({entry, pivotIdx}))];
    }
  }

  $: populateSuggestions(selectedRegion);

  const suggestRegion = async () => {
    // The way our current suggestion code works, we REALLY REALLY want to have an anchor.
    // This isn't strictly required, but it simplifies the mental model a bit, I think.
    //
    // so, okay, how about this:
    // start by picking the fill order:
    // - enumerate all the lines we need (filtering out fully-filled lines),
    //   and max-heap em by how many characters are already filled
    //   - or perhaps `max(filled), min(missing)`
    //   - this ensures we always have an anchor
    // - as you pick each one, insert each (new) cross fill back into the heap,
    //   with the weight updated
    // - keep pluckin from the heap, discarding lines we've already plucked
    //
    // After we've got the fill order, we can DFS following that order without
    // having to think too hard about it. But with a modified DFS that can
    // be suspended (ie no recursion).
    //
    // Christ, I wish we were doin this in Rust

    suggestions = [];
    suggestionsByWord.clear();
    suggestionsByWord = suggestionsByWord;
    const selectedRegion = getSelectedRegion();
    if (!selectedRegion) return;
    status = "searching";
    const { region, grid } = selectedRegion;
    searchedRegion = region;
    searchedSubgrid = grid.clone();

    const generator = findFills(grid);

    let idx = 0;
    for await (const {sub, words} of generator) {
      idx++;

      // Register unique words per-slot
      for (const {entry, id} of words) {
        const slot = suggestionsByWord.get(id) || new Map;
        const word = entry.word;
        if (!slot.has(word)) {
          slot.set(word, entry);
          suggestionsByWord.set(id, slot);
        }
      }
      suggestionsByWord = suggestionsByWord;

      // Add to the full list of suggestions until we reach `maxResults`.
      // Afterwards keep collecting possible words, but don't collect
      // more full grids.
      if (idx <= maxResults) {
        suggestions.push({ sub, idx });
        suggestions = suggestions;
      }
    }
    if (status !== "canceled") status = "done";
  }

  const pickSuggestionOrder = sub => {
    // Collect all the lines
    const priorityComparator = (a, b) => b.filled - a.filled || a.missing - b.missing;
    const frontier = new Heap(priorityComparator);
    const current = new Map;
    const fromPattern = args => {
      const pattern = args.pattern;
      const len = pattern.length;
      const missing = pattern.reduce((agg, fill) => agg + (fill.length !== cellFillLen), 0);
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
        const isFilled = fill.length === cellFillLen;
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

  // &dict, &status, &mut progress
  function findFills(sub) {
    // https://stackoverflow.com/a/63646084
    // Finding fills is a slow process. We don't want to freeze the tab while we
    // churn on it. `await`ing a `setTimeout` allows the UI to update, preventing
    // the freezing effect. Running a `setTimeout` every iteration is slow, however
    // (slows down fill find results). So we only run it every 20ms.
    let startTime = performance.now();
    async function refreshUi() {
      const waitMs = 20;
      if(performance.now() > startTime + waitMs) {
        startTime = performance.now();
        await new Promise(r => setTimeout(r, 0));
        progress = progress;
      }
      return status === "canceled";
    }

    const { searcher, searchProgress } = dictFindFills(sub, refreshUi);
    progress = searchProgress;

    return searcher;
  }

  function dictFindFills(sub, heartbeat) {
    const order = pickSuggestionOrder(sub);
    const searchProgress = { value: 0, max: 0 };
    const searcher = dictFindFillsAiter(searchProgress, sub, order, heartbeat);
    return { searcher, searchProgress };
  }

  async function* dictFindFillsAiter(progress, sub, order, heartbeat) {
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
    // &mut stack, &sub, &order, &dict
    const addFrame = () => {
      const { start, step, end, id } = order[stack.length];
      const gridChunks = [];
      for (let idx = start; idx < end; idx += step) {
        gridChunks.push(sub.grid[idx].fill);
      }
      const gridFills = dict.filterFit(gridChunks, 0, true);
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

  // ===

  const cancelSearch = () => {
    status = "canceled";
  }

  // ===

  const displayStatus = status => {
    switch (status) {
      case "start":
        return ""
      case "searching":
        return "Searching..."
      case "truncated":
        return `Stopping after ${maxResults} results.`
      case "canceled":
        return "Canceled"
      case "done":
        if (suggestions.length === maxResults) {
          return `Done! Found ≥${maxResults} results.`
        }
        return `Done! Found ${suggestions.length} result${suggestions.length === 1 ? "" : "s"}.`
      default:
        throw new Error(`unexpected status ${status}`);
    }
  }
</script>

<div class="body">
  <div class="top-row">
    <button disabled={!ready} on:click={suggestRegion}>Suggest Fill</button>
    <button disabled={ready} on:click={cancelSearch}>Cancel</button>
    { displayStatus(status) }
    {#if status === "searching" && progress != null }
      <br><progress {...progress} />
      <span>{progress.value} / {progress.max}</span>
    {/if}
  </div>

  <SuggestionsBox
    theme="blue"
    fills={acrossSuggs}
    headerText={count => `${count ?? "?"} potential across fills`}
    onClick={entry => gridCallbacks.fillAcross(entry)}
    onMouseOver={entry => gridCallbacks.previewAcross(entry)}
    onMouseOut={() => gridCallbacks.clearPreview()}
  />
  <SuggestionsBox
    theme="blue"
    fills={downSuggs}
    headerText={count => `${count ?? "?"} potential down fills`}
    onClick={entry => gridCallbacks.fillDown(entry)}
    onMouseOver={entry => gridCallbacks.previewDown(entry)}
    onMouseOut={() => gridCallbacks.clearPreview()}
  />

  <SuggestionsBox
    theme="blue"
    --min-spacing="90px"
    fills={suggestions}
    headerText={false}
    fmtDisplay={s => `Option ${s.idx}`}
    onClick={suggestion => setFillFromSubgrid(suggestion.sub.clone(), searchedOffset)}
    onMouseOver={suggestion => setPreviewFromSubgrid(suggestion.sub, searchedOffset)}
    onMouseOut={() => clearPreview()}
  />
</div>

<style>
  .body {
    overflow: auto;
    background-color: lightblue;
    font-family: Arial;
    padding: 16px 15px;
  }

  .top-row {
    margin-bottom: 5px;
  }
</style>
