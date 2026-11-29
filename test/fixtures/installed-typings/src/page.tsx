import { Badge, Box, Button, Link, Portal, Root, Toggle } from "@example/typings-ui";
import { Chip } from "@example/typings-ui/chip";
import QrCode from "@example/typings-legacy";
import Rating from "@example/typings-cjs";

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
      <Badge label="New" />
      <Portal>
        <Box />
      </Portal>
      <Rating value={4} />
      <QrCode value="https://example.com" />
    </main>
  );
}
