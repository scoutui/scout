import { defineComponent, h } from "vue";
import { VChip } from "@example/vue-ds";

export const StatusCell = defineComponent({
  name: "StatusCell",
  setup() {
    return () => h(VChip, { tone: "success" }, () => "Paid");
  },
});
