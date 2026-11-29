import { Badge, Banner, Divider, Notice, Panel, Toggle } from "@example/proptypes-ui";

export function Page() {
  return (
    <main>
      <Banner tone="warning">Saved</Banner>
      <Badge label="New" />
      <Panel title="Details" />
      <Notice message="Heads up" />
      <Toggle label="Dark mode" />
      <Divider />
    </main>
  );
}
