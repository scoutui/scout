import { Pressable, Text } from "react-native";

/** The Android button. */
export function Button({ label }: { label: string }) {
  return (
    <Pressable>
      <Text>{label}</Text>
    </Pressable>
  );
}
