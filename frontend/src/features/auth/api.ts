// The sign-in endpoints of the backend (app.identity). Passwords and PINs go only to these calls.

const apiBase = import.meta.env.VITE_API_URL ?? "http://127.0.0.1:8000/api/v1";

export type Tokens = {
	access_token: string;
	refresh_token: string | null;
	expires_in: number;
	role: string;
	account_id: string;
	learner_id: string | null;
};

export type Child = {
	id: string;
	display_name: string | null;
	grade: number;
	preferred_language: "si" | "ta";
};

export class AuthError extends Error {
	constructor(
		readonly code: string,
		readonly status: number,
	) {
		super(code);
	}
}

async function call<T>(
	path: string,
	init: RequestInit = {},
	token?: string,
): Promise<T> {
	let response: Response;
	try {
		response = await fetch(`${apiBase}/auth${path}`, {
			...init,
			headers: {
				"Content-Type": "application/json",
				...(token ? { Authorization: `Bearer ${token}` } : {}),
			},
		});
	} catch {
		throw new AuthError("NETWORK", 0);
	}
	if (response.status === 204) return undefined as T;
	const body = await response.json().catch(() => ({}));
	if (!response.ok) {
		const code =
			typeof body?.detail?.code === "string"
				? body.detail.code
				: `HTTP_${response.status}`;
		throw new AuthError(code, response.status);
	}
	return body as T;
}

const post = (body: unknown): RequestInit => ({
	method: "POST",
	body: JSON.stringify(body),
});

export const authApi = {
	signUp: (login: string, password: string, displayName: string) =>
		call<Tokens>(
			"/sign-up",
			post({ login, password, display_name: displayName || null }),
		),
	signIn: (login: string, password: string) =>
		call<Tokens>("/sign-in", post({ login, password })),
	refresh: (refreshToken: string) =>
		call<Tokens>("/refresh", post({ refresh_token: refreshToken })),
	signOut: (refreshToken: string) =>
		call<void>("/sign-out", post({ refresh_token: refreshToken })),
	children: (token: string) => call<Child[]>("/children", {}, token),
	addChild: (
		token: string,
		child: { display_name: string; preferred_language: string; pin: string },
	) => call<Child>("/children", post({ ...child, grade: 5 }), token),
	selectChild: (token: string, childId: string, pin: string) =>
		call<Tokens>(`/children/${childId}/select`, post({ pin }), token),
};

export type AuthApi = typeof authApi;

/** What each error code means to a parent, in Sinhala. */
export function authMessage(error: unknown): string {
	const code = error instanceof AuthError ? error.code : "";
	const messages: Record<string, string> = {
		INVALID_LOGIN: "දුරකථන අංකය හෝ ඊමේල් ලිපිනය නිවැරදි නැත.",
		WEAK_PASSWORD: "මුරපදයට අවම වශයෙන් අකුරු 8ක් තිබිය යුතුයි.",
		LOGIN_TAKEN: "මෙම අංකයෙන් දැනටමත් ගිණුමක් ඇත. පිවිසෙන්න.",
		INVALID_CREDENTIALS: "අංකය හෝ මුරපදය වැරදියි.",
		TOO_MANY_ATTEMPTS: "වැරදි උත්සාහයන් වැඩියි. මිනිත්තු 15කින් නැවත උත්සාහ කරන්න.",
		INVALID_PIN: "PIN අංකය වැරදියි.",
		INVALID_NAME: "නමක් ඇතුළත් කරන්න.",
		AUTH_NOT_CONFIGURED: "පිවිසීම තවම සකසා නැත. කරුණාකර පසුව උත්සාහ කරන්න.",
		NETWORK: "සේවාවට සම්බන්ධ විය නොහැක. අන්තර්ජාලය පරීක්ෂා කරන්න.",
	};
	return messages[code] ?? "යමක් වැරදී ගියා. නැවත උත්සාහ කරන්න.";
}
