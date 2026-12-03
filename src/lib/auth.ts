import {clearStoredSession, supabase} from "./supabase";

export type UserRole = "admin" | "tenant";
export type AuthState = {signedIn: boolean; role: UserRole | null};

type Listener = (state: AuthState) => void;
const listeners = new Set<Listener>();
const notify = (state: AuthState) => listeners.forEach((fn) => fn(state));

export function onAuthChange(fn: Listener) {
	listeners.add(fn);
	return () => {
		listeners.delete(fn);
	};
}

// Read from the token itself so it works offline. The role only chooses which
// screens to show; the server checks it again on every request.
function roleFromToken(token: string): UserRole {
	try {
		const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
		const claims = JSON.parse(atob(part.padEnd(Math.ceil(part.length / 4) * 4, "=")));
		return claims.user_role === "admin" ? "admin" : "tenant";
	} catch {
		return "tenant";
	}
}

// Uses the stored session, so opening the app offline does not sign anyone out.
export async function getAuthState(): Promise<AuthState> {
	if (!supabase) return {signedIn: false, role: null};
	const {data, error} = await supabase.auth.getSession();
	if (error) throw error;
	if (!data.session) return {signedIn: false, role: null};
	return {signedIn: true, role: roleFromToken(data.session.access_token)};
}

// Follows sessions that expire, are revoked, or recover once back online.
export function watchSession() {
	if (!supabase) return () => {};
	const {data} = supabase.auth.onAuthStateChange((event, session) => {
		// Keep this synchronous: awaiting Supabase here can deadlock it.
		if (event === "SIGNED_OUT") notify({signedIn: false, role: null});
		else if (session && (event === "SIGNED_IN" || event === "TOKEN_REFRESHED")) {
			notify({signedIn: true, role: roleFromToken(session.access_token)});
		}
	});
	return () => data.subscription.unsubscribe();
}

export async function getUserRole(): Promise<UserRole> {
	if (!supabase) return "tenant";
	const {data, error} = await supabase.auth.getClaims();
	if (error) throw error;
	const role = (data?.claims as {user_role?: string | null} | undefined)
		?.user_role;
	return role === "admin" ? "admin" : "tenant";
}

// Use the same persisted/refreshed Supabase session as the dashboard API client.
export async function getAccessToken() {
	if (!supabase) return null;
	const {data, error} = await supabase.auth.getSession();
	if (error) throw error;
	return data.session?.access_token ?? null;
}

// Returns an error message, or null on success.
export async function signIn(email: string, password: string) {
	if (!supabase) {
		return "Sign in is not configured. Please contact the administrator.";
	}

	try {
		const {error} = await supabase.auth.signInWithPassword({
			email: email.trim(),
			password,
		});
		if (error) return error.message;
		const role = await getUserRole();
		notify({signedIn: true, role});
		return null;
	} catch {
		return "Can't reach the authentication service.";
	}
}

// Work that needs the session, run before it ends. A hook, because
// notifications.ts already imports this module.
const cleanups = new Set<() => Promise<unknown>>();
export function onBeforeSignOut(task: () => Promise<unknown>) {
	cleanups.add(task);
	return () => {
		cleanups.delete(task);
	};
}

// Resolves to undefined if the work takes more than 5 seconds.
async function withLimit<T>(work: PromiseLike<T>): Promise<T | undefined> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const result = await Promise.race([
		work,
		new Promise<undefined>((resolve) => {
			timer = setTimeout(() => resolve(undefined), 5000);
		}),
	]);
	clearTimeout(timer);
	return result;
}

// Best effort: being offline must not trap someone in a signed-in app.
const runCleanups = () =>
	withLimit(Promise.allSettled([...cleanups].map(async (task) => task())));

export async function signOut() {
	if (supabase) {
		await runCleanups();
		const result = await withLimit(supabase.auth.signOut({scope: "local"}));
		if (!result || result.error?.name === "AuthRetryableFetchError") {
			// Unreachable server: Supabase keeps the session, so remove it here.
			await clearStoredSession();
		} else if (result.error) {
			throw result.error;
		}
	}
	notify({signedIn: false, role: null});
}
