<script>
  import IconCheckbox from './IconCheckbox.svelte';

  export let gridCallbacks;
</script>

<span>
  <IconCheckbox
    checked={({
      icon: "exacth.svg",
      description: "Force across suggestions to fill the space",
    })}
    unchecked={({
      icon: "inexacth.svg",
      description: "Allow any length for across suggestions",
    })}
    onChange={evt => gridCallbacks.updateExact("across", evt.target.checked)}
  />
  <IconCheckbox
    checked={({
      icon: "exactv.svg",
      description: "Force down suggestions to fill the space",
    })}
    unchecked={({
      icon: "inexactv.svg",
      description: "Allow any length for down suggestions",
    })}
    onChange={evt => gridCallbacks.updateExact("down", evt.target.checked)}
  />
</span>
