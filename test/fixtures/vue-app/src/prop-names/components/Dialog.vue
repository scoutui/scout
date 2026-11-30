<template>
  <dialog open><slot /></dialog>
</template>
<script setup lang="ts">
defineProps<{ onClose?: () => void; onRowClick?: (row: number) => void; onConfirm?: () => void }>();
defineEmits<{ close: []; open: [] }>();
</script>
