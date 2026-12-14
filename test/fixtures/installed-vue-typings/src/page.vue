<template>
  <main>
    <Card title="Orders" header-extra-class="muted" @close="dismiss" @expand="dismiss">
      <Tabs active-key="open" @tab-change="dismiss" :onTabChange="dismiss" />
      <Table :data="rows" row-key="id" @row-click="dismiss" :on-row-click="dismiss" />
    </Card>
    <Icon :size="16" stroke-width="2" :on-load="dismiss" />
    <Divider />
    <Button label="Save" html-type="submit" @click="dismiss" />
  </main>
</template>
<script setup lang="ts">
import { Button, Card, Divider, Icon, Table, Tabs } from "@example/vue-typings-ui";

const rows = [{ id: "1" }];
function dismiss() {}
</script>
