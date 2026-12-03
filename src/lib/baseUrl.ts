// The web API's address. Release builds refuse anything that is not https.
export function apiBaseUrl() {
  const url = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, "");
  if (typeof __DEV__ !== "undefined" && !__DEV__ && !url?.startsWith("https:")) return undefined;
  return url;
}
