import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";

type Props = {
  isActive: boolean;
  onEnd: () => void;
};

export function BridgeCallBar({ isActive, onEnd }: Props) {
  if (!isActive) return null;

  return (
    <View style={styles.bar}>
      <Text style={styles.text}>Bridge call active</Text>
      <TouchableOpacity style={styles.endBtn} onPress={onEnd}>
        <Text style={styles.endText}>End</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "#6366f1",
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
  },
  text: {
    flex: 1,
    color: "#fff",
    fontWeight: "600",
  },
  endBtn: {
    backgroundColor: "#ef4444",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  endText: {
    color: "#fff",
    fontWeight: "600",
  },
});
