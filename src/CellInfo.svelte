<script>
  import CellInfoConfig from './CellInfoConfig.svelte';
  import SuggestionsBox from './SuggestionsBox.svelte';

  export let acrossFills;
  export let downFills;
  export let cellFills;
  export let gridCallbacks;
</script>

<div id="cell-data">
  <div class="first-row">
    <CellInfoConfig {gridCallbacks} />
  </div>
  <SuggestionsBox
    theme="yellow"
    fills={acrossFills}
    headerText={count => `${count ?? "?"} potential across fills`}
    onClick={entry => gridCallbacks.fillAcross({
      word: entry.entry.word,
      pivotIdx: entry.pivotIdx,
    })}
    onMouseOver={entry => gridCallbacks.previewAcross({
      word: entry.entry.word,
      pivotIdx: entry.pivotIdx,
    })}
    onMouseOut={() => gridCallbacks.clearPreview()}
  />
  <SuggestionsBox
    theme="yellow"
    fills={downFills}
    headerText={count => `${count ?? "?"} potential down fills`}
    onClick={entry => gridCallbacks.fillDown({
      word: entry.entry.word,
      pivotIdx: entry.pivotIdx,
    })}
    onMouseOver={entry => gridCallbacks.previewDown({
      word: entry.entry.word,
      pivotIdx: entry.pivotIdx,
    })}
    onMouseOut={() => gridCallbacks.clearPreview()}
  />
  <SuggestionsBox
    theme="yellow"
    --min-spacing="2em"
    fmtDisplay={fill => fill}
    fills={cellFills}
    suggestionLimit={1000}
    headerText={count => `${count ?? "?"} potential fills for this cell`}
    onClick={fill => gridCallbacks.fillCell({ fill })}
    onMouseOver={fill => gridCallbacks.previewCell({ fill })}
    onMouseOut={() => gridCallbacks.clearPreview()}
  />
</div>

<style>
  #cell-data {
    background-color: lightyellow;
    font-family: Arial;
    padding: 10px 15px;
  }

  .first-row {
    float: right;
  }
</style>
