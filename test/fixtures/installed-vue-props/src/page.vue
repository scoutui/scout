<template>
  <main>
    <Badge label="New" icon-position="end" @close="dismiss" />
    <Card title="Orders" :elevated="true">
      <Space :gap="8">
        <Icon />
        <Tabs active-key="open" />
      </Space>
    </Card>
    <Select :options="choices" />
    <Modal :open="isOpen" />
    <Button native-type="submit" :loading="false" @update:model-value="dismiss">Save</Button>
  </main>
</template>
<script setup lang="ts">
import { ref } from "vue";
import { Badge, Button, Card, Icon, Modal, Select, Space, Tabs } from "@example/vue-props-ui";

const choices = [{ label: "One", value: 1 }];
const isOpen = ref(false);
function dismiss() {}
</script>
