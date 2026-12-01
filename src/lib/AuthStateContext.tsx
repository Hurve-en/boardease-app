import type { AuthState } from "@/lib/auth";
import { createContext, useContext } from "react";

export const AuthStateContext = createContext<AuthState>({
	signedIn: false,
	role: null,
});

export function useAuthState() {
	return useContext(AuthStateContext);
}
