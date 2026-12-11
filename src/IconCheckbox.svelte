<script>
  export let onChange;
  export let checked;
  export let unchecked;

  let isChecked = false;
  $: cur = isChecked ? checked : unchecked;
</script>

<label class="this" >
  <img draggable="false" src={cur.icon} title={cur.description} />
  <input
    type="checkbox"
    on:change={onChange}
    bind:checked={isChecked}
  />
</label>

<style>
  .this {
    cursor: pointer;
    background-color: white;
    border: 1px solid;
    border-color: lightgray gray gray lightgray;
    display: inline-block;
    user-select: none;
    /* i don't know why there's extra spacing??
    and I don't know how to make it go away, so,
    we just hardcode a height. */
    height: 24px;
  }

  .this input {
    display: none;
  }

  /* on mouse hold */
  .this:active {
    filter: brightness(0.9);
    border-color: gray lightgray lightgray gray;
  }

  .this:active img {
    position: relative;
    left: 1px;
    top: 1px;
  }
</style>
