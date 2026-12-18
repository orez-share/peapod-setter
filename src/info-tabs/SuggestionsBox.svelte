<script>
  const highlightEntry = ({entry, pivotIdx}) => {
    const front = entry.chunks.slice(0, pivotIdx).join("");
    const pivot = entry.chunks[pivotIdx];
    const back = entry.chunks.slice(pivotIdx+1).join("");
    return `${front}<strong>${pivot}</strong>${back}`;
  };

  export let fills;
  export let headerText = len => `${len ?? "?"} results`;
  export let onClick;
  export let onMouseOver;
  export let onMouseOut;
  export let suggestionLimit = 100;
  export let fmtDisplay = highlightEntry;
  export let theme = "yellow";
</script>

<div class="section">
  {#if headerText}
    {headerText(fills?.length)}
  {/if}
  {#if fills?.length}
    <div class="section-contents theme-{theme}">
      <ol class="suggestion-grid">
        {#each fills?.slice(0, suggestionLimit) as entry}
          <li>
            <button
              on:click={() => onClick(entry)}
              on:mouseover={() => onMouseOver(entry)}
              on:mouseout={() => onMouseOut(entry)}
            >
              {@html fmtDisplay(entry)}
            </button>
          </li>
        {/each}
      </ol>
    </div>
  {/if}
</div>

<style>
  ol {
    list-style-type: none;
    padding-left: 15px;
    margin-top: 5px;
    margin-bottom: 5px;
  }

  ol.suggestion-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(var(--min-spacing, 200px), 1fr));
  }

  ol.suggestion-grid > li {
    margin-right: var(--elem-margin, 10px);
  }

  button {
    all: unset;
    cursor: pointer;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 100%;
  }

  .section {
    padding: 0;
  }

  .section-contents {
    max-height: 20.5em;
    overflow-y: scroll;
    border: solid 1px;
    margin-top: 3px;
    margin-bottom: 10px;
    clear: both;
  }

  .section-contents.theme-yellow {
    background-color: #ffe;
    border-color: #cc9;
  }

  .section-contents.theme-blue {
    background-color: #d0eaf2;
    border-color: #9aacb3;
  }
</style>
