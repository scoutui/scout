import { Pressable, Text } from "react-native";

/** The Web button. */
export function Button({ label }: { label: string }) {
  return (
    <Pressable>
      <Text>{label}</Text>
    </Pressable>
  );
}
