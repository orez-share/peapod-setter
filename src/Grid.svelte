<script>
  import { createEventDispatcher, onMount } from 'svelte';
  import init, { generate_puz } from "xword-puz";
  import { cellFillLen } from './constants';
  import { normalizedRegion } from './util';
  import { serializeGrid, deserializeGrid } from './serde';
  import Grid from "./grid";

  const gridObj = new Grid({width: 20, height: 20});
  $: grid = gridObj.grid;
  $: width = gridObj.width;
  $: height = gridObj.height;

  const dispatch = createEventDispatcher();
  let undos = [];
  let redos = [];

  let gridRef;
  let preview = new Map;
  let title = "Untitled";
  let author = "Anonymous";
  let selected = null;
  $: selectedCell = selected && grid[selected.x + selected.y * width];
  $: showClues = selectedCell && !selectedCell.wall;
  $: isAreaSelected = selected && (selected.x != selected.x2 || selected.y != selected.y2);

  let highlightedRegion = null;

  const setSelected = sel => {
    selected = {x: sel.x, y: sel.y, x2: sel.x, y2: sel.y};
    dispatchUpdate();
  }

  export const getSelectedRegion = () => {
    // Only fetches a _region_. If we're only selecting a single cell,
    // returns `null`.
    if (!isAreaSelected) return;
    const region = normalizedSelected();
    const sub = gridObj.cloneSubgrid(region);
    return { region, grid: sub };
  }

  const dispatchUpdate = () => {
    if (!selected) return;
    let idx = selected.y * width + selected.x;
    dispatch('update', {
      selectedRegion: {...selected},
      downPattern: gridObj.downPattern(selected),
      acrossPattern: gridObj.acrossPattern(selected),
      cell: grid[idx],
    });
  }

  const setUpdates = updates => {
    performAction("Set fill", updates);
    gridRef.focus();
    gridObj.renumber();
    dispatchUpdate();
  };

  export const setAcrossFillAtSelected = args => {
    const updates = gridObj.updatesForAcrossFill({...selected, ...args});
    setUpdates(updates);
  };
  export const setDownFillAtSelected = args => {
    const updates = gridObj.updatesForDownFill({...selected, ...args});
    setUpdates(updates);
  }
  export const setFillFromSubgrid = (sub, offset) => {
    const updates = gridObj.updatesForBlitSubgrid(sub, offset);
    setUpdates(updates);
  }

  export const setHighlight = region => {
    highlightedRegion = region;
  }

  // ===

  // &mut preview
  export const setPreviewFromSubgrid = (sub, {offX, offY}) => {
    preview.clear();
    for (let y = 0; y < sub.height; y++) {
      for (let x = 0; x < sub.width; x++) {
        const subIdx = y * sub.width + x;
        const supIdx = (y + offY) * width + (x + offX);
        const cell = sub.grid[subIdx];
        if (cell.wall) continue;
        preview.set(supIdx, cell.fill);
      }
    }
    preview = preview;
  }

  const setPreview = ({step, x, y, entry, pivotIdx}) => {
    let idx = y * width + x - pivotIdx * step;
    preview.clear();
    for (const chunk of entry.chunks) {
      preview.set(idx, chunk);
      idx += step;
    }
    preview = preview;
  };
  const setPreviewAcross = gridObj.acrossStep(setPreview).bind(gridObj);
  const setPreviewDown = gridObj.downStep(setPreview).bind(gridObj);
  export const setPreviewAcrossAtSelected = args => setPreviewAcross({...selected, ...args});
  export const setPreviewDownAtSelected = args => setPreviewDown({...selected, ...args});
  export const setPreviewAtSelected = fill => {
    let idx = selected.y * width + selected.x;
    preview.clear();
    preview.set(idx, fill);
    preview = preview;
  };
  export const clearPreview = () => {
    preview.clear();
    preview = preview;
  }

  // ===

  export const focus = () => gridRef.focus();
  export const setFillAtSelected = fill => {
    performAction("Set fill", [{
      idx: selected.y * width + selected.x,
      is: {
        wall: false,  // ᖍ(∙⟞∙)ᖌ
        fill,
      },
    }]);
    gridRef.focus();
    dispatchUpdate();
  }

  const toggleWall = (evt, x, y) => {
    evt.preventDefault();
    const idx = y * width + x;
    performAction("Toggle wall", [{
      idx,
      is: {
        fill: "",
        wall: !grid[idx].wall,
      }
    }]);
    gridObj.renumber();
  }

  const toggleWalls = (region) => {
    if (!region) return;
    const fill = "";
    const wall = regionIdxs(region).some(idx => !grid[idx].wall);
    const updates = mapRegionForUpdate(region, idx => ({ fill, wall }));
    performAction("Toggle walls", updates);
    gridObj.renumber();
  }

  const handleCellMouseOver = ({event, x, y}) => {
    if (event.buttons != 1 || selected?.state !== "area") return;
    selected.x2 = x;
    selected.y2 = y;
    dispatchUpdate();
  }

  const handleKey = evt => {
    switch (evt.keyCode) {
      case 37: // <
        evt.preventDefault();
        if (selected && selected.x > 0) {
          setSelected({x: selected.x - 1, y: selected.y});
        }
        break;
      case 38: // ^
        evt.preventDefault();
        if (selected && selected.y > 0) {
          setSelected({x: selected.x, y: selected.y - 1});
        }
        break;
      case 39: // >
        evt.preventDefault();
        if (selected && selected.x < width-1) {
          setSelected({x: selected.x + 1, y: selected.y});
        }
        break;
      case 40: // v
        evt.preventDefault();
        if (selected && selected.y < height-1) {
          setSelected({x: selected.x, y: selected.y + 1});
        }
        break;
      case 8: // bksp
        if (!selected) return;
        if (isAreaSelected) {
          deleteSelected("Delete region");
          break;
        }
        const idx = selected.y * width + selected.x;
        if (grid[idx].fill.length) {
          performAction("Delete cell contents", [{idx, is: {fill: ""}}]);
        } else if (selected.x != 0 && !grid[idx-1].wall) {
          setSelected({x: selected.x - 1, y: selected.y});
        }
        break;
      case 190: // .
        toggleWalls(selected);
        break;
      default:
        if (!selected) return;
        if (evt.ctrlKey || evt.metaKey) {
          switch (evt.keyCode) {
            case 67: // C
              copySelected();
              break;
            case 88: // X
              copySelected();
              deleteSelected("Cut region");
              break;
            case 86: // V
              navigator.clipboard.readText().then(text => {
                // TODO: we should REALLY, REALLY sanitize this input.
                let obj;
                let pastable;
                try {
                  obj = JSON.parse(text);
                  pastable = deserializeGrid(obj);
                } catch (exc) {
                  console.warn(exc);
                  return
                };
                paste(pastable);
              })
              break;
            case 90: // Z
              if (evt.shiftKey) {
                redo();
              } else {
                undo();
              }
              break;
          }
        }
        if (evt.ctrlKey || evt.altKey || evt.metaKey) return;
        if (evt.keyCode > 64 && evt.keyCode < 91) {
          const chr = String.fromCharCode(evt.keyCode);
          const idx = selected.y * width + selected.x;
          if (grid[idx].wall) return;
          if (grid[idx].fill.length < cellFillLen) {
            const fill = grid[idx].fill + chr;
            performAction("Type character", [{idx, is: {fill}}]);
          }
        }
    }
  };

  const cellIsSelected = (selected, x, y) => {
    if (!selected) return false;
    const { minX, maxX, minY, maxY } = normalizedSelected();
    return minX <= x && x <= maxX &&
      minY <= y && y <= maxY;
  }

  const onRegionEdge = (hi, minF, f, maxF, g, gF) => {
    return hi && hi[minF] <= f && f <= hi[maxF] && g == hi[gF];
  }

  // Perform an undo-able action, and register it to the undo stack.
  const performAction = (action, updates) => {
    for (let update of updates) {
      const keys = Object.keys(update.is);
      update.was = Object.fromEntries(keys.map(key => [key, grid[update.idx][key]]));
      grid[update.idx] = {...grid[update.idx], ...update.is};
    }

    undos.push({action, updates});
    undos = undos;
    redos = [];
    dispatchUpdate();
  }

  const undo = () => {
    let action = undos.pop();
    if (action == null) return;
    redos.push(action);

    for (let update of action.updates) {
      grid[update.idx] = {...grid[update.idx], ...update.was};
    }

    undos = undos;
    redos = redos;
    gridObj.renumber(); // TODO: could only renumber if a wall were changed.
    gridRef.focus();
    dispatchUpdate();
  }

  const redo = () => {
    let action = redos.pop();
    if (action == null) return;
    undos.push(action);

    for (let update of action.updates) {
      grid[update.idx] = {...grid[update.idx], ...update.is};
    }

    undos = undos;
    redos = redos;
    gridObj.renumber(); // TODO: could only renumber if a wall were changed.
    gridRef.focus();
    dispatchUpdate();
  }

  const paste = (sub) => {
    if (!selected) return;
    const offset = {offX: selected.x, offY: selected.y};
    const updates = gridObj.updatesForBlitSubgrid(sub, offset);
    if (!updates) return;
    performAction("Paste region", updates);
    gridObj.renumber();
  }

  const downloadURL = (data, fileName) => {
    const a = document.createElement('a');
    a.href = data;
    a.download = fileName;
    document.body.appendChild(a);
    a.style.display = 'none';
    a.click();
    a.remove();
  }

  const downloadBlob = (data, fileName, mimeType) => {
    const blob = new Blob([data], {
      type: mimeType
    });
    const url = window.URL.createObjectURL(blob);
    downloadURL(url, fileName);
    setTimeout(() => window.URL.revokeObjectURL(url), 1000);
  }

  function* regionIdxs(region) {
    const { minX, maxX, minY, maxY } = normalizedRegion(region);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        yield y * width + x;
      }
    }
  }

  const mapRegionForUpdate = (region, fIs) => {
    const it = regionIdxs(region).map(idx => {
      const is = fIs(idx);
      return { idx, is };
    });
    return Array.from(it);
  }

  const normalizedSelected = () => normalizedRegion(selected);

  const copySelected = () => {
    if (!selected) return;
    let region = normalizedSelected();
    const clone = gridObj.cloneSubgrid(region);
    let serialized = serializeGrid(clone);
    navigator.clipboard.writeText(JSON.stringify(serialized));
  }

  const deleteSelected = (action) => {
    if (!selected) return;
    const updates = mapRegionForUpdate(selected, idx => ({
      fill: "",
      wall: false,
    }));
    performAction(action, updates);
    gridObj.renumber();
  }

  const exportPuz = () => {
    let region;
    if (isAreaSelected) {
      region = normalizedSelected();
    } else {
      region = {
        minX: 0,
        minY: 0,
        maxX: width-1,
        maxY: height-1,
      };
    }

    const sub = gridObj.cloneSubgrid(region);
    const acrossClues = [];
    const downClues = [];
    for (const cell of sub.grid) {
      if (cell.number == null) continue
      if (cell.acrossClue != null) {
        acrossClues.push([cell.number, cell.acrossClue]);
      }
      if (cell.downClue != null) {
        downClues.push([cell.number, cell.downClue]);
      }
    }
    const fill = sub.grid.map(cell => cell.wall ? null : cell.fill);

    const payload = {
      width: sub.width,
      height: sub.height,
      grid: fill,
      acrossClues,
      downClues,
      title,
      author,
    };
    let fileContents = generate_puz(payload, "ipuz");
    // Inject the peapod `kind` into the ipuz payload.
    // Arguably this should be handled by the puzzle generation code,
    // but I don't like any of the APIs I'm coming up with for that.
    const ipuz = JSON.parse(new TextDecoder().decode(fileContents));
    const peapodKind = "https://orez-share.github.io/peapods/format";
    ipuz.kind.push(peapodKind);
    fileContents = JSON.stringify(ipuz);

    const filename = sanitizeFilename(title) || "Untitled";
    downloadBlob(fileContents, `${filename}.ipuz`, "application/octet-stream");
  }

  const sanitizeFilename = (title) => {
    return title
      .replace(/[^\x23-\x7F]/g, "")
      .replace(/[/?<>\\:*|"]/g, "");
  }

  const inscribePreview = (cell, preview) => {
    if (!preview) return null;
    const idx = preview.indexOf(cell);
    if (idx === -1) {
      // No overlap. We're fully replacing the cell contents.
      return { before: preview, existing: "", after: "" };
    }
    return {
      before: preview.substring(0, idx),
      existing: cell,
      after: preview.substring(idx + cell.length),
    };
  }

  // doing an unpack here to coerce `null` to an object
  $: selAcrossClueCell = gridObj.acrossClueCell({...selected}).cell;
  $: selDownClueCell = gridObj.downClueCell({...selected}).cell;

  onMount(async () => {
    await init();
  });
</script>

<svelte:window
  on:mouseup={() => selected && (selected.state = null)}
/>
<div id="grid-wrapper">
  <div class="header">
    <div class="meta">
      <div class="flex-container">
        <input class="title fill-width" type="text" bind:value={title} />
      </div>
      <div class="flex-container">
        by&nbsp;<input class="fill-width" type="text" bind:value={author} />
      </div>
    </div>
    <button on:click={exportPuz}>Export{#if isAreaSelected}&nbsp;Selected{/if}</button>
    <button class="push" disabled={undos.length === 0} on:click={undo}>Undo</button>
    <button disabled={redos.length === 0} on:click={redo}>Redo</button>
  </div>
  <div id="grid"
    tabindex="0"
    style="grid-template-columns: repeat({width}, 1fr)"
    on:keydown={handleKey}
    on:contextmenu={evt => evt.preventDefault()}
    bind:this={gridRef}
  >
    {#each {length: height} as _, y }
      {#each {length: width} as _, x }
        {@const idx = width * y + x}
        {@const cell = grid[idx]}
        {@const previewFill = inscribePreview(cell.fill, preview.get(idx))}
        {@const isSelected = selected && selected.x == x && selected.y == y}
        <div class="cell"
          class:top-hilite={onRegionEdge(highlightedRegion, "minX", x, "maxX", y, "minY")}
          class:left-hilite={onRegionEdge(highlightedRegion, "minY", y, "maxY", x, "minX")}
          class:bottom-hilite={onRegionEdge(highlightedRegion, "minX", x, "maxX", y, "maxY")}
          class:right-hilite={onRegionEdge(highlightedRegion, "minY", y, "maxY", x, "maxX")}
          class:selected-area={cellIsSelected(selected, x, y)}
          class:selected={isSelected}
          class:wall={cell.wall}
          class:error={cell.fill.length > 0 && cell.fill.length < cellFillLen}
          on:mousedown={evt => {
            if (evt.buttons === 1) {
              setSelected({x, y});
              selected.state = "area";
            }
          }}
          on:mouseover={event => handleCellMouseOver({event, x, y})}
          on:contextmenu={evt => toggleWall(evt, x, y)}
        >
          {#if cell.number}
            <span class="cell-number">{cell.number}</span>
          {/if}
          {#if previewFill }
            {""+/* We need to cram all these spans into one line because html is maintaining the spaces */""}
            <span class="cell-fill">
              <span class="preview">{previewFill.before}</span><span>{previewFill.existing}</span><span class="preview">{previewFill.after}</span>
            </span>
          {:else}
            <span class="cell-fill">{cell.fill}</span>
          {/if}
        </div>
      {/each}
    {/each}
  </div>
  {#if showClues}
    {#if selAcrossClueCell.acrossClue != null}
      <div class="clue">
        <label for="across-clue">{selAcrossClueCell.number}A</label>
        <div class="flex-container">
          <input id="across-clue"
            class="fill-width"
            type="text"
            bind:value={selAcrossClueCell.acrossClue}
          />
        </div>
      </div>
    {/if}
    {#if selDownClueCell.downClue != null}
      <div class="clue">
        <label for="down-clue">{selDownClueCell.number}D</label>
        <div class="flex-container">
          <input id="down-clue"
            class="fill-width"
            type="text"
            bind:value={selDownClueCell.downClue}
          />
        </div>
      </div>
    {/if}
  {/if}
</div>

<style>
  #grid-wrapper {
    display: flex;
    flex-direction: column;
  }

  #grid {
    display: grid;
    background-color: #111;
    grid-gap: 1px;
    padding: 1px;
  }

  .cell {
    background-color: white;
    width: 2em;
    height: 2em;
    text-align: center;
    font-family: "DejaVu Sans Mono", monospace;
    user-select: none;
    position: relative;
    box-sizing: border-box;
  }

  .cell {
    border-color: #82a2c2;
  }

  .cell.top-hilite {
    border-top-width: 5px;
    border-top-style: dashed;
  }

  .cell.left-hilite {
    border-left-width: 5px;
    border-left-style: dashed;
  }

  .cell.bottom-hilite {
    border-bottom-width: 5px;
    border-bottom-style: dashed;
  }

  .cell.right-hilite {
    border-right-width: 5px;
    border-right-style: dashed;
  }

  .error {
    background-color: lightpink;
  }

  #grid:focus .selected.wall {
    background-color: #550;
  }

  #grid:focus .selected {
    background-color: yellow;
  }

  .selected.selected-area.wall {
    background-color: #441;
  }

  .selected.selected-area {
    background-color: #cc6;
  }

  .selected-area.wall {
    background-color: #234;
  }

  .selected-area {
    background-color: #ace;
  }

  .wall {
    background-color: #111;
  }

  .cell-number {
    font-size: 0.5em;
    left: 1px;
    top: 1px;
    position: absolute;
  }

  .cell-fill {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 2px;
    margin-left: auto;
    margin-right: auto;
  }

  .preview {
    color: darkgray;
  }

  .clue label {
    display: block;
  }

  .meta {
    display: inline-block;
    width: 400px;
    margin-right: 10px;
  }

  .flex-container {
    display: flex;
  }

  .fill-width {
    flex: 1;
  }

  .header {
    display: flex;
    margin-bottom: 10px;
    width: 661px; /* TODO: don't */
    flex-wrap: wrap;
  }

  .push {
    margin-left: auto;
  }

  input.title {
    font-size: 1.5em;
    display: block;
    margin-bottom: 5px;
  }

  button {
    margin-bottom: 10px;
  }
</style>
