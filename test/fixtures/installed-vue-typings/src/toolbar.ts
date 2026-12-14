import { h } from "vue";
import { Button, Card, Divider, Table, Tabs } from "@example/vue-typings-ui";

function dismiss() {}

export const renderToolbar = () => [
  h(Table, { data: [], onRowClick: dismiss }),
  h(Tabs, { activeKey: "open", "onUpdate:activeKey": dismiss }),
  h(Button, { label: "Retry", onClickOnce: dismiss }),
  h(Card, { title: "Orders", onClose: dismiss }),
  h(Divider, { onToggle: dismiss }),
];
