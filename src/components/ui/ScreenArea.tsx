import { StyleSheet, View, type ViewProps } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type Edge = "top" | "right" | "bottom" | "left";
const sides = { top: "Top", right: "Right", bottom: "Bottom", left: "Left" } as const;
const all: Edge[] = ["top", "right", "bottom", "left"];

// Pads for the status and navigation bars on the first frame. SafeAreaView adds
// its padding a frame later, which makes the header and tab bar jump.
export default function ScreenArea({ edges = all, style, ...rest }: ViewProps & { edges?: Edge[] }) {
  const insets = useSafeAreaInsets();
  const own: Record<string, unknown> = { ...StyleSheet.flatten(style) };
  const padding: Record<string, number> = {};
  for (const edge of edges) {
    const key = `padding${sides[edge]}`;
    const axis = edge === "top" || edge === "bottom" ? "paddingVertical" : "paddingHorizontal";
    padding[key] = Number(own[key] ?? own[axis] ?? own.padding ?? 0) + insets[edge];
  }
  return <View {...rest} style={[style, padding]} />;
}
