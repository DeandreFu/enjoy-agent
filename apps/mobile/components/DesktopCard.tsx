import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import type { DesktopDevice } from "@voiceagent/shared-types";

type Props = {
  device: DesktopDevice;
  onPress: (device: DesktopDevice) => void;
};

export function DesktopCard({ device, onPress }: Props) {
  return (
    <TouchableOpacity style={styles.card} onPress={() => onPress(device)}>
      <Text style={styles.hostname}>{device.hostname}</Text>
      <Text style={styles.platform}>{device.platform}</Text>
      <View style={styles.statusDot} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 16,
    marginVertical: 6,
    flexDirection: "row",
    alignItems: "center",
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  hostname: {
    flex: 1,
    fontSize: 16,
    fontWeight: "600",
  },
  platform: {
    fontSize: 12,
    color: "#888",
    marginRight: 8,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#22c55e",
  },
});
