<template>
  <Card is-preview data-test="card" :on-select="pick">Draft</Card>
  <Field v-model="name" v-model:open="isOpen" />
  <Field v-model.trim="name" />
  <x-toggle v-model="isOpen" />
  <Dialog @close="pick" v-on:row-click="pick" @open="pick" />
  <Dialog @confirm.stop="pick" @close.once="pick" />
  <Dialog :on-close="pick" @close="pick" />
</template>
<script setup lang="ts">
import Card from "../components/Card.vue";
import Dialog from "../components/Dialog.vue";
import Field from "../components/Field.vue";

const name = "";
const isOpen = false;
const pick = () => {};
</script>
