---
description: "What \"renders\" and \"rendered by\" mean in Scout, how they differ from how tags nest in your markup, and where you can see them."
sidebar_label: "Renders and rendered by"
---

# Renders and rendered by

Besides where your code uses each component, a scan records which components render which. If `ProductCard` uses a `Button`, then `ProductCard` *renders* `Button`, and `Button` is *rendered by* `ProductCard`. This page explains what counts, why it isn't the same as how tags nest in your markup, and where you see it.

## Renders means "written in its own code"

Component A renders component B when A's own code uses B: the function, or the `.vue` file, that defines A.

That's not the same as nesting in markup. Take this `Page`:

```tsx title="Page.tsx"
export function Page() {
  return (
    <Card>
      <Button>Buy</Button>
    </Card>
  );
}
```

`Button` sits between the `<Card>` tags, but it's `Page`'s code that puts it there. `Card` only receives it as content and shows it wherever `Card` shows its children. So `Page` renders both `Card` and `Button`, and `Card` doesn't render `Button`. If `Card`'s own function wrote `<Button>`, then `Card` would render it.

So if you replace `Button`, the components that render it are the files to edit.

A tag inside a helper function that isn't a component, such as a `renderRow()` that returns JSX, counts for every component that calls the helper.

A [web component](/docs/reference/glossary#web-component) such as `<acme-button>` counts for the component whose code uses it. It renders nothing itself: what a web component draws inside itself isn't read.

## In the dashboard

On a component's page for one repo, open a file to see **Rendered by** and the component whose code holds the uses there. That name links to the component's own page, so you can follow a `Button` up to `ProductCard`, then to whatever renders `ProductCard`. [Find where a component is used](/docs/guides/dashboard/find-where-a-component-is-used#read-the-file-list) shows where to look.

The dashboard doesn't list what a component renders. That's in the scan file.

:::note
A component can have uses and still have nothing that renders it. That's expected when every use sits outside a component. For example, an `App` that `main.tsx` mounts with `createRoot(root).render(<App />)` has a use, but no component renders it. Those uses still count, and have no **Rendered by**.
:::

## In the JSON

Each component's `composition` holds the direct links only: which components it renders and which render it, with how many times each. The [scan file reference](/docs/reference/artifact#composition) lists the fields.

Each use also records how the scan reached the component, such as through a helper function or a wrapper, in [`trace`](/docs/reference/artifact#trace).
