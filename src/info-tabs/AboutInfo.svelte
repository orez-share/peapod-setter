<div class="body">
  <div class="inner">
    <h1>🫛 Peapod Crossword Setter</h1>
    <p>
      A <strong>peapod crossword</strong> (or just "<strong>peapod</strong>") is a crossword puzzle where each cell contains <strong>two letters</strong>.
      This website is a tool for helping you create peapods.
    </p>
    <p>
      <a target="_blank" href="https://orez-share.github.io/peapods/">See some examples of peapods</a> (opens in new tab).
    </p>
    <h2>Basic Navigation</h2>
    <ul>
      <li>Click the grid on the left to select a cell, then type letters to set the fill. You can also use the arrow keys to navigate the grid.</li>
      <li>Right click or <code class="key">.</code> to toggle walls.</li>
      <li>You can click and drag to select a region, and then <code class="key">Ctrl+C</code> to copy or <code class="key">Ctrl+X</code> to cut.</li>
      <ul>
        <li>Note that the copied region is plaintext. You may find this useful to back up your grids.</li>
      </ul>
      <li><code class="key">Ctrl+V</code> to paste. The pasted chunk's top left corner will start at the selected cell.</li>
      <ul>
        <li>Note that there's a weird browser bug that may cause a tiny context menu to appear when you paste. Clicking the "Paste" button in the context menu should allow the paste action to work.</li>
      </ul>
      <li><code class="key">Ctrl+Z</code> to undo, and <code class="key">Ctrl+Shift+Z</code> to redo. There are also buttons for these actions at the top of the page.
      </li>
    </ul>
    <h2>Fill Suggestions</h2>
    <p>
      The "Cell" and "Region" tabs above are essential for creating a peapod.
      The "Cell" tab automatically finds words that fit in your grid at the given cell.
      You can hover over the words to see a preview, and click them to add them to the grid.
      Note that the "Cell" tab will only search for words when there's a fully filled cell in the row to match against.
    </p>
    <p>
      The "Region" tab works similarly, but it performs a deeper search over a selected region.
      It only returns results that completely fill the region.
    </p>
    <h2>Exporting</h2>
    <ul>
      <li>Once you've filled out your grid to your satisfaction, don't forget to set clues for your crossword. Use the textboxes beneath the grid for this.</li>
      <li>You can set the puzzle's <code>title</code> and <code>author</code> at the top of the page.</li>
      <ul>
        <li>Traditionally peapod titles start with a peapod emoji 🫛 to indicate the puzzle variant, but this is up to you.</li>
      </ul>
      <li>When you're done, select the area you wish to export and click the "Export Selected" button at the top. You'll be prompted to download an <code>.ipuz</code> file, which can be shared and played in any crossword solving app that supports rebuses!
      </li>
    </ul>
    <h2>Who made this?</h2>
    <p>
      Orez made this. You can <a target="_blank" href="https://github.com/orez-share/peapod-setter">check out the code on GitHub</a>.
    </p>
    <p>
      The word list is a modified snapshot from the Crossword Nexus <a target="_blank" href="https://github.com/Crossword-Nexus/collaborative-word-list">Collaborative Word List</a> project.
      It's got a lot of good words, phrases, and names. But gosh does it contain a lot of crap too.
      I remove the misspellings, slurs, and hate figures when I see them, but please exercise your own judgment and caution when selecting words for your grid.
    </p>
  </div>
</div>

<style>
  .body {
    background-color: #beb;
    font-family: Arial;
    color: #363;
    padding: 16px 15px;
    line-height: 1.3em;
  }

  .inner {
    max-width: 720px;
  }

  ul {
    padding-left: 20px;
  }

  .key {
    background-color: lightgray;
    border: darkgray 1px solid;
    padding: 0 2px;
  }
</style>
