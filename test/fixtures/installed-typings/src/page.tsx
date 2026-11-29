import { Box, Button, Link, Root, Toggle } from "@example/typings-ui";
import { Chip } from "@example/typings-ui/chip";
import QrCode from "@example/typings-legacy";

export function Page() {
  return (
    <main>
      <Root modal={false}>
        <Button label="Save" variant="ghost" />
      </Root>
      <Link href="/docs" />
      <Toggle pressed />
      <Box />
      <Chip tone="warning" />
      <QrCode value="https://example.com" />
    </main>
  );
}
