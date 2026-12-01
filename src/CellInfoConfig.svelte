<script>
  export let gridCallbacks;
</script>

<label>⛭ Config <input class="hidden" type="checkbox" /><span class="arrow">▸</span></label>
<div class="section-contents">
  <ul>
    <li>
      <label>
        <input
          on:change={evt => gridCallbacks.updateExact("across", evt.target.checked)}
          type="checkbox" /> full across
      </label>
    </li>
    <li>
      <label>
        <input
          on:change={evt => gridCallbacks.updateExact("down", evt.target.checked)}
          type="checkbox" /> full down
      </label>
    </li>
  </ul>
</div>

<style>
  label {
    cursor: pointer;
    user-select: none;
  }

  input.hidden {
    display: none;
  }

  span.arrow {
    display: inline-block;
  }

  input:checked + span.arrow {
    transform: rotate(90deg);
  }

  ul {
    padding-left: 10px;
  }

  li {
    list-style-type: none;
  }

  label:has(input:not(:checked)) + .section-contents {
    display: none;
  }

  /* todo: dedup this? how does svelte want me to do styles? */
  .section-contents {
    max-height: 20.5em;
    overflow-y: scroll;
    background-color: #ffe;
    border: solid 1px #cc9;
    margin-top: 3px;
    margin-bottom: 10px;
  }
</style>
