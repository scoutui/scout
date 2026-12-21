import type { ReactNode } from "react";
import { Text, View } from "react-native";

/** The card on iOS and Android. */
export function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View>
      <Text>{title}</Text>
      {children}
    </View>
  );
}
