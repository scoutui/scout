import { Pressable, Text, View } from "react-native";
import { Button } from "./components/Button";
import { Card } from "#/components/Card";
import { Profile } from "./screens/Profile";

export default function App() {
  return (
    <View>
      <Card title="Welcome">
        <Text>Hello</Text>
        <Button label="Start" />
      </Card>
      <Pressable>
        <Profile />
      </Pressable>
    </View>
  );
}
