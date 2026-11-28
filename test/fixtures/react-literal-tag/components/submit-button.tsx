import { WebBadge, WebButton } from "@example/web-button/dist/react.js";

export function SubmitButton(props: { variant?: "primary" | "secondary" }) {
  return <WebButton variant={props.variant ?? "primary"}>Submit</WebButton>;
}

export function WideButton() {
  return (
    <>
      <WebButton fullWidth>Wide</WebButton>
      <WebBadge />
    </>
  );
}
