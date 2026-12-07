import type { PropsWithChildren } from "react";
import { ImageBackground, StyleSheet, View } from "react-native";
import { NetworkCanvas } from "./NetworkCanvas";

type Props = PropsWithChildren<{
  blurRadius?: number;
}>;

export function GameBackdrop({ children, blurRadius = 2 }: Props) {
  return (
    <View style={styles.frame}>
      <NetworkCanvas>
        <View aria-hidden pointerEvents="none" style={StyleSheet.absoluteFill}>
          <ImageBackground
            source={require("../assets/images/background.jpg")}
            style={StyleSheet.absoluteFill}
            blurRadius={blurRadius}
          />
        </View>
      </NetworkCanvas>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1, overflow: "hidden", backgroundColor: "#080f1b" },
});
