import React from "react";
import { Stack } from "expo-router";

export default function MainLayout() {
  return (
    <Stack>
      <Stack.Screen name="index" options={{ title: "Home" }} />
      <Stack.Screen name="voice" options={{ title: "Voice Session" }} />
      <Stack.Screen name="desktop-call" options={{ title: "Call Desktop" }} />
    </Stack>
  );
}
