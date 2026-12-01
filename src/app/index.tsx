import { Redirect } from "expo-router";
import { useAuthState } from "@/lib/AuthStateContext";

export default function Index() {
  const { signedIn, role } = useAuthState();
  if (!signedIn) return <Redirect href="/login" />;
  return <Redirect href={role === "admin" ? "/admin" : "/home"} />;
}
