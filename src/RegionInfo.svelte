<script>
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

    const { searcher, searchProgress } = dict.findFills(sub, refreshUi);
    progress = searchProgress;

    return searcher;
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
