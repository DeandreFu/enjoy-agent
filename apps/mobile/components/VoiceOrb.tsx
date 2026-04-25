import React, { useEffect, useRef } from "react";
import { View, Animated, StyleSheet } from "react-native";

type Props = {
  audioLevel?: number;
  isActive: boolean;
};

export function VoiceOrb({ audioLevel = 0, isActive }: Props) {
  const scale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!isActive) {
      Animated.spring(scale, { toValue: 1, useNativeDriver: true }).start();
      return;
    }
    const target = 1 + audioLevel * 0.5;
    Animated.spring(scale, { toValue: target, useNativeDriver: true }).start();
  }, [audioLevel, isActive, scale]);

  return (
    <View style={styles.container}>
      <Animated.View
        style={[
          styles.orb,
          isActive && styles.orbActive,
          { transform: [{ scale }] },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  orb: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: "#e2e8f0",
  },
  orbActive: {
    backgroundColor: "#6366f1",
  },
});
