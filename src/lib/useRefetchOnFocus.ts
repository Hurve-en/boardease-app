import { useFocusEffect } from "expo-router";
import { useCallback, useRef } from "react";

// Refetch when a screen is returned to. The first focus is the initial load.
export function useRefetchOnFocus(refetch: () => void) {
  const first = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (first.current) {
        first.current = false;
        return;
      }
      refetch();
    }, [refetch]),
  );
}
