<script>
  import { onMount } from 'svelte';
  import Grid from '../Grid.svelte';
  import Suggestions from '../Suggestions.svelte';
  import loadDict from '../dict.js';
  import { cellFillLen } from '../constants.js'

  let grid;
  let dict = null;
  let downFills = null;
  let acrossFills = null;
  let cellFills = null;
  let selectedRegion = null;
  let cellSearchParams = {
    primed: false,
    isWall: false,
    across: {},
    down: {},
  };

  onMount(async () => {
    dict = await loadDict();
  });

  const intersect = (left, right) => {
    // XXX: should probably clone here.
    if (!left || !right) return left || right;
    let both = new Set;
    for (const elem of right) {
      if (left.has(elem)) {
        both.add(elem);
      }
    }
    return both;
  }

  const updateFocalCell = evt => {
    delete cellSearchParams.primed;
    selectedRegion = evt.detail.selectedRegion;
    cellSearchParams.isWall = evt.detail.cell?.wall;
    Object.assign(cellSearchParams.across, evt.detail.acrossPattern);
    Object.assign(cellSearchParams.down, evt.detail.downPattern);
    cellSearchParams = cellSearchParams;
  }

  const updateExact = ({axis, value}) => {
    cellSearchParams[axis].exact = value;
    cellSearchParams = cellSearchParams;
    // TODO: weird to put this here, but like,
    // ᖍ(∙⟞∙)ᖌ ᖍ(∙⟞∙)ᖌ ᖍ(∙⟞∙)ᖌ ᖍ(∙⟞∙)ᖌ
    grid.focus();
  }

  const generateCellOptions = (cellSearchParams) => {
    if (!grid || cellSearchParams.primed === false) { return }
    grid.clearPreview();
    if (cellSearchParams.isWall) {
      downFills = null;
      acrossFills = null;
      cellFills = null;
      return
    }
    let allCellFills;
    const getStats = ({ pattern, index, exact, rowSelected }) => {
      // Only look for fits if we have some cell on this axis to anchor on
      if (pattern.some(cell => cell.length === cellFillLen)) {
        const gridFills = dict.filterFit(pattern, index, exact || rowSelected);
        const cellFills = new Set;
        for (const { entry, pivotIdx } of gridFills) {
          cellFills.add(entry.chunks[pivotIdx]);
        }
        allCellFills = intersect(allCellFills, cellFills);
        return gridFills;
      }
      return null;
    }

    downFills = getStats(cellSearchParams.down);
    acrossFills = getStats(cellSearchParams.across);

    // Limit to entries that are fill-able on the other axis.
    // XXX: should this be toggleable?
    downFills = downFills?.filter(({ entry, pivotIdx }) => {
      let pivot = entry.chunks[pivotIdx];
      return allCellFills.has(pivot);
    });
    acrossFills = acrossFills?.filter(({ entry, pivotIdx }) => {
      let pivot = entry.chunks[pivotIdx];
      return allCellFills.has(pivot);
    });

    if (allCellFills != null) {
      cellFills = [...allCellFills];
      cellFills.sort();
    } else {
      cellFills = null;
    }
  }

  $: generateCellOptions(cellSearchParams);

  const gridCallbacks = {
    fillAcross: (evt => grid.setAcrossFillAtSelected(evt)),
    fillDown: (evt => grid.setDownFillAtSelected(evt)),
    fillCell: (evt => grid.setFillAtSelected(evt.fill)),
    previewAcross: (evt => grid.setPreviewAcrossAtSelected(evt)),
    previewDown: (evt => grid.setPreviewDownAtSelected(evt)),
    previewCell: (evt => grid.setPreviewAtSelected(evt.fill)),
    clearPreview: (evt => grid.clearPreview()),
    getSelectedRegion: (() => grid.getSelectedRegion()),
    setHighlight: (region => grid.setHighlight(region)),
    setPreviewFromSubgrid: ((sub, offset) => grid.setPreviewFromSubgrid(sub, offset)),
    setFillFromSubgrid: ((sub, offset) => grid.setFillFromSubgrid(sub, offset)),
    updateExact: ((axis, value) => updateExact({axis, value})),
  };
</script>

<svelte:head>
  <title>🫛 Peapod Crossword Setter</title>
</svelte:head>

<div id="body-wrapper">
  <Grid bind:this={grid} on:update={updateFocalCell} />
  <Suggestions {dict} {downFills} {acrossFills} {cellFills} {selectedRegion} {gridCallbacks} />
</div>

<style>
  #body-wrapper {
    display: grid;
    grid-template-columns: auto 1fr;
    grid-gap: 10px;
  }
</style>
