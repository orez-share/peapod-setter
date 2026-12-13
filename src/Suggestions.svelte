<script>
  import { base } from '$app/paths';
  import AboutInfo from './info-tabs/AboutInfo.svelte';
  import CellInfo from './info-tabs/CellInfo.svelte';
  import RegionInfo from './info-tabs/RegionInfo.svelte';
  export let dict;
  export let acrossFills;
  export let downFills;
  export let cellFills;
  export let gridCallbacks;
  export let selectedRegion;

  let selectedTab = "about";
</script>

<div>
  <div class="tabs">
    <button class="about tab" on:click={() => selectedTab = "about"}>About</button>
    <button class="cell tab" on:click={() => selectedTab = "cell"}>Cell</button>
    <button class="region tab" on:click={() => selectedTab = "region"}>Region</button>
  </div>
  <div class="body">
    <div class:hidden={selectedTab !== "about"}>
      <AboutInfo />
    </div>
    {#if dict}
    <div class:hidden={selectedTab !== "cell"}>
      <CellInfo {downFills} {acrossFills} {cellFills} {gridCallbacks} />
    </div>
    <div class:hidden={selectedTab !== "region"}>
      <RegionInfo {dict} {gridCallbacks} {selectedRegion} />
    </div>
    {/if}
  </div>
</div>

<style>
  .hidden {
    display: none;
  }

  .tabs {
    display: flex;
  }

  .tab {
    user-select: none;
    cursor: pointer;
    padding: 10px 20px;
    margin-right: 5px;
    border-bottom: none;
    font-family: Arial;
  }

  .about {
    background-color: #beb;
  }

  .cell {
    background-color: lightyellow;
  }

  .region {
    background-color: lightblue;
  }

  button {
    all: unset;
  }
</style>
