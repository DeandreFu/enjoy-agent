import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { router } from "expo-router";

export default function HomeScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>VoiceAgent</Text>
      <TouchableOpacity
        style={styles.button}
        onPress={() => router.push("/(main)/voice")}
      >
        <Text style={styles.buttonText}>Talk to AI</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.button, styles.secondaryButton]}
        onPress={() => router.push("/(main)/desktop-call")}
      >
        <Text style={styles.buttonText}>Call Desktop</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
    backgroundColor: "#fff",
  },
  title: { fontSize: 28, fontWeight: "bold", marginBottom: 48 },
  button: {
    backgroundColor: "#6366f1",
    borderRadius: 12,
    padding: 18,
    width: "100%",
    alignItems: "center",
    marginBottom: 16,
  },
  secondaryButton: { backgroundColor: "#8b5cf6" },
  buttonText: { color: "#fff", fontSize: 18, fontWeight: "600" },
});
