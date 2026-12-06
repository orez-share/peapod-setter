<script>
  export let onChange;
  export let checked;
  export let unchecked;

  let isChecked = false;
  $: cur = isChecked ? checked : unchecked;
</script>

<label class="this" >
  <img src={cur.icon} title={cur.description} />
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
    border: 1px solid gray;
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
</style>
