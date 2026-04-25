import React, { useEffect } from "react";
import { View, Text, TouchableOpacity, StyleSheet, Alert } from "react-native";
import { router } from "expo-router";
import { useVoiceSession } from "../../hooks/useVoiceSession";

export default function VoiceScreen() {
  const { isConnected, isConnecting, start, end } = useVoiceSession();

  useEffect(() => {
    void start().catch((err: unknown) => {
      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "Failed to start session",
      );
      router.back();
    });
    return () => {
      void end();
    };
  }, []);

  return (
    <View style={styles.container}>
      <View style={[styles.orb, isConnected && styles.orbActive]} />
      <Text style={styles.status}>
        {isConnecting
          ? "Connecting..."
          : isConnected
            ? "Listening..."
            : "Disconnected"}
      </Text>
      <TouchableOpacity
        style={styles.endButton}
        onPress={() => {
          void end();
          router.back();
        }}
      >
        <Text style={styles.endButtonText}>End Session</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#0f0f0f",
  },
  orb: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: "#4338ca",
    marginBottom: 32,
  },
  orbActive: {
    backgroundColor: "#6366f1",
    shadowColor: "#6366f1",
    shadowRadius: 20,
    shadowOpacity: 0.8,
  },
  status: { color: "#fff", fontSize: 18, marginBottom: 48 },
  endButton: {
    backgroundColor: "#ef4444",
    borderRadius: 32,
    paddingHorizontal: 32,
    paddingVertical: 16,
  },
  endButtonText: { color: "#fff", fontSize: 16, fontWeight: "600" },
});
