import { defineComponent, h } from "vue";
import { Button } from "@example/vue-props-ui";

export const ActionBar = defineComponent({
  name: "ActionBar",
  setup() {
    return () => h(Button, { type: "primary", loading: false }, () => "Save");
  },
});
