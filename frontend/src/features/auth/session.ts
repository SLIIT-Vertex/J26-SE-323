// Who is signed in, kept between visits. Only the parent's refresh token and the chosen child are
// saved; access tokens live in memory and are fetched again when needed. On a phone build this
// should move to secure storage (Capacitor Secure Storage) before real children use the app.

import { type AuthApi, type Child, type Tokens, authApi } from "./api";

const KEY = "mindbridge.session";

type Saved = { refreshToken: string; child: Child | null };

let saved: Saved | null = read();
let parentAccess: { token: string; until: number } | null = null;
const listeners = new Set<() => void>();

function read(): Saved | null {
	try {
		const raw = globalThis.localStorage?.getItem(KEY);
		return raw ? (JSON.parse(raw) as Saved) : null;
	} catch {
		return null;
	}
}

function write(next: Saved | null): void {
	saved = next;
	if (next) globalThis.localStorage?.setItem(KEY, JSON.stringify(next));
	else globalThis.localStorage?.removeItem(KEY);
	for (const listener of listeners) listener();
}

function keep(tokens: Tokens): void {
	parentAccess = {
		token: tokens.access_token,
		until: Date.now() + (tokens.expires_in - 30) * 1000,
	};
	if (tokens.refresh_token)
		write({ refreshToken: tokens.refresh_token, child: saved?.child ?? null });
}

export const session = {
	isSignedIn: (): boolean => saved !== null,
	child: (): Child | null => saved?.child ?? null,
	subscribe(listener: () => void): () => void {
		listeners.add(listener);
		return () => listeners.delete(listener);
	},

	async signIn(
		login: string,
		password: string,
		api: AuthApi = authApi,
	): Promise<void> {
		keep(await api.signIn(login, password));
	},
	async signUp(
		login: string,
		password: string,
		name: string,
		api: AuthApi = authApi,
	): Promise<void> {
		keep(await api.signUp(login, password, name));
	},

	/** A parent access token, refreshed when it has run out. */
	async parentToken(api: AuthApi = authApi): Promise<string> {
		if (parentAccess && parentAccess.until > Date.now())
			return parentAccess.token;
		if (!saved) throw new Error("not signed in");
		try {
			keep(await api.refresh(saved.refreshToken));
		} catch (error) {
			write(null);
			throw error;
		}
		return (parentAccess as { token: string }).token;
	},

	async selectChild(
		child: Child,
		pin: string,
		api: AuthApi = authApi,
	): Promise<void> {
		await api.selectChild(await this.parentToken(api), child.id, pin);
		if (saved) write({ ...saved, child });
	},
	switchChild(): void {
		if (saved) write({ ...saved, child: null });
	},
	async signOut(api: AuthApi = authApi): Promise<void> {
		const refresh = saved?.refreshToken;
		parentAccess = null;
		write(null);
		if (refresh) await api.signOut(refresh).catch(() => undefined);
	},
};

/** The learner the app works for: the chosen child, or `fallback` when nobody is signed in. */
export function activeLearnerId(fallback: string): string {
	return saved?.child?.id ?? fallback;
}
