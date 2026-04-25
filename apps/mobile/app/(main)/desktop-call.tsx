import React from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Alert,
} from "react-native";
import { router } from "expo-router";
import { useDesktopList } from "../../hooks/useDesktopList";
import { useBridgeCall } from "../../hooks/useBridgeCall";
import { DesktopCard } from "../../components/DesktopCard";
import type { DesktopDevice } from "@voiceagent/shared-types";

export default function DesktopCallScreen() {
  const { devices, error } = useDesktopList();
  const { isInitiating, initiate } = useBridgeCall();

  async function handleSelectDevice(device: DesktopDevice) {
    try {
      await initiate(device.id);
      router.push("/(main)/voice");
    } catch (err) {
      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "Failed to initiate call",
      );
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Select Desktop</Text>
      {error && <Text style={styles.error}>{error}</Text>}
      {devices.length === 0 && !error && (
        <Text style={styles.empty}>
          No desktops online. Make sure the desktop app is running.
        </Text>
      )}
      <FlatList
        data={devices}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <DesktopCard
            device={item}
            onPress={(d) => void handleSelectDevice(d)}
          />
        )}
      />
      {isInitiating && (
        <Text style={styles.initiating}>Calling desktop...</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: "#f8fafc" },
  title: { fontSize: 24, fontWeight: "bold", marginBottom: 16 },
  error: { color: "#ef4444", marginBottom: 8 },
  empty: { color: "#94a3b8", textAlign: "center", marginTop: 48 },
  initiating: { color: "#6366f1", textAlign: "center", marginTop: 16 },
});
