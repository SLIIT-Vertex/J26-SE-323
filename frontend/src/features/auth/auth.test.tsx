import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type AuthApi, AuthError, type Child, authMessage } from "./api";
import { AddChild, ChildPin, ChooseChild, SignIn, SignUp } from "./AuthScreens";
import { activeLearnerId, session } from "./session";

const tokens = (role = "parent", learner: string | null = null) => ({
	access_token: `access-${role}`,
	refresh_token: role === "parent" ? "refresh-1" : null,
	expires_in: 900,
	role,
	account_id: "acc-1",
	learner_id: learner,
});
const NETHMI: Child = {
	id: "kid-1",
	display_name: "Nethmi",
	grade: 5,
	preferred_language: "si",
};

function fakeApi(overrides: Partial<AuthApi> = {}): AuthApi {
	return {
		signUp: vi.fn(async () => tokens()),
		signIn: vi.fn(async () => tokens()),
		refresh: vi.fn(async () => tokens()),
		signOut: vi.fn(async () => undefined),
		children: vi.fn(async () => [NETHMI]),
		addChild: vi.fn(async () => NETHMI),
		selectChild: vi.fn(async () => tokens("learner", NETHMI.id)),
		...overrides,
	};
}

let host: HTMLDivElement;
let root: Root;
beforeEach(async () => {
	localStorage.clear();
	await session.signOut(fakeApi());
	host = document.createElement("div");
	document.body.append(host);
	root = createRoot(host);
});
afterEach(async () => {
	await act(async () => root.unmount());
	host.remove();
});

async function show(element: React.ReactElement) {
	await act(async () => root.render(element));
	await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
}
async function type(index: number, value: string) {
	const input = host.querySelectorAll("input")[index];
	await act(async () => {
		Object.getOwnPropertyDescriptor(
			HTMLInputElement.prototype,
			"value",
		)?.set?.call(input, value);
		input.dispatchEvent(new Event("input", { bubbles: true }));
	});
}
const button = (text: string) =>
	[...host.querySelectorAll("button")].find(
		(b) =>
			b.textContent?.includes(text) || b.getAttribute("aria-label") === text,
	) as HTMLButtonElement;
async function press(text: string) {
	await act(async () => {
		button(text).click();
		await new Promise((resolve) => setTimeout(resolve, 0));
	});
}

describe("sign in", () => {
	it("signs a parent in and remembers only the refresh token", async () => {
		const api = fakeApi();
		const done = vi.fn();
		await show(<SignIn api={api} onSignedIn={done} onSignUp={vi.fn()} />);
		expect(button("පිවිසෙන්න").disabled).toBe(true);

		await type(0, "0771234567");
		await type(1, "good-password");
		await press("පිවිසෙන්න");

		expect(api.signIn).toHaveBeenCalledWith("0771234567", "good-password");
		expect(done).toHaveBeenCalled();
		expect(session.isSignedIn()).toBe(true);
		const saved = localStorage.getItem("mindbridge.session") ?? "";
		expect(saved).toContain("refresh-1");
		expect(saved).not.toContain("good-password");
		expect(saved).not.toContain("access-parent");
	});

	it("shows the reason in Sinhala when it fails", async () => {
		const api = fakeApi({
			signIn: vi.fn(async () =>
				Promise.reject(new AuthError("INVALID_CREDENTIALS", 401)),
			),
		});
		await show(<SignIn api={api} onSignedIn={vi.fn()} onSignUp={vi.fn()} />);
		await type(0, "0771234567");
		await type(1, "wrong-password");
		await press("පිවිසෙන්න");
		expect(host.querySelector("[role=alert]")?.textContent).toBe(
			"අංකය හෝ මුරපදය වැරදියි.",
		);
		expect(session.isSignedIn()).toBe(false);
	});
});

describe("sign up", () => {
	it("needs matching passwords of 8 or more letters", async () => {
		const api = fakeApi();
		const done = vi.fn();
		await show(<SignUp api={api} onSignedUp={done} onSignIn={vi.fn()} />);
		await type(0, "Amma");
		await type(1, "amma@example.com");
		await type(2, "good-password");
		await type(3, "other-password");
		expect(host.textContent).toContain("මුරපද දෙක සමාන නැත.");
		expect(button("ගිණුම සාදන්න").disabled).toBe(true);

		await type(3, "good-password");
		await press("ගිණුම සාදන්න");
		expect(api.signUp).toHaveBeenCalledWith(
			"amma@example.com",
			"good-password",
			"Amma",
		);
		expect(done).toHaveBeenCalled();
	});
});

describe("children", () => {
	it("lists the parent's children and offers to add one", async () => {
		const api = fakeApi();
		await session.signIn("0771234567", "good-password", api);
		const chosen = vi.fn();
		const add = vi.fn();
		await show(
			<ChooseChild
				api={api}
				onChoose={chosen}
				onAddChild={add}
				onSignedOut={vi.fn()}
			/>,
		);

		expect(api.children).toHaveBeenCalledWith("access-parent");
		await press("Nethmi");
		expect(chosen).toHaveBeenCalledWith(NETHMI);
		await press("දරුවෙකු එක් කරන්න");
		expect(add).toHaveBeenCalled();
	});

	it("adds a child with a 4-digit PIN entered twice", async () => {
		const api = fakeApi();
		await session.signIn("0771234567", "good-password", api);
		const added = vi.fn();
		await show(<AddChild api={api} onAdded={added} onBack={vi.fn()} />);
		await type(0, "Nethmi");
		await type(1, "12ab34");
		expect(host.querySelectorAll("input")[1].value).toBe("1234");
		await type(2, "1234");
		await press("தமிழ்");
		await press("දරුවා එක් කරන්න");
		expect(api.addChild).toHaveBeenCalledWith("access-parent", {
			display_name: "Nethmi",
			preferred_language: "ta",
			pin: "1234",
		});
		expect(added).toHaveBeenCalledWith(NETHMI);
	});

	it("opens the child's profile after 4 digits, and the app then works for that child", async () => {
		const api = fakeApi();
		await session.signIn("0771234567", "good-password", api);
		const opened = vi.fn();
		await show(
			<ChildPin api={api} child={NETHMI} onOpened={opened} onBack={vi.fn()} />,
		);
		for (const digit of ["1", "2", "3", "4"]) await press(digit);

		expect(api.selectChild).toHaveBeenCalledWith(
			"access-parent",
			"kid-1",
			"1234",
		);
		expect(opened).toHaveBeenCalledWith(NETHMI);
		expect(activeLearnerId("shared")).toBe("kid-1");
		session.switchChild();
		expect(activeLearnerId("shared")).toBe("shared");
	});

	it("clears the dots and explains a wrong PIN", async () => {
		const api = fakeApi({
			selectChild: vi.fn(async () =>
				Promise.reject(new AuthError("INVALID_PIN", 401)),
			),
		});
		await session.signIn("0771234567", "good-password", api);
		await show(
			<ChildPin api={api} child={NETHMI} onOpened={vi.fn()} onBack={vi.fn()} />,
		);
		for (const digit of ["9", "9", "9", "9"]) await press(digit);
		expect(host.querySelector("[role=alert]")?.textContent).toBe(
			"PIN අංකය වැරදියි.",
		);
		expect(host.querySelectorAll(".auth-dots .is-filled")).toHaveLength(0);
	});
});

describe("session", () => {
	it("refreshes an expired parent token, and a refused refresh signs out", async () => {
		const api = fakeApi({
			refresh: vi.fn(async () =>
				Promise.reject(new AuthError("INVALID_REFRESH_TOKEN", 401)),
			),
		});
		await session.signIn(
			"0771234567",
			"good-password",
			fakeApi({ signIn: vi.fn(async () => ({ ...tokens(), expires_in: 0 })) }),
		);
		await expect(session.parentToken(api)).rejects.toBeInstanceOf(AuthError);
		expect(session.isSignedIn()).toBe(false);
		expect(localStorage.getItem("mindbridge.session")).toBeNull();
	});

	it("signing out forgets everything and tells the backend", async () => {
		const api = fakeApi();
		await session.signIn("0771234567", "good-password", api);
		await session.signOut(api);
		expect(api.signOut).toHaveBeenCalledWith("refresh-1");
		expect(session.isSignedIn()).toBe(false);
	});

	it("explains unknown problems without showing codes", () => {
		expect(authMessage(new AuthError("SOMETHING_NEW", 500))).toBe(
			"යමක් වැරදී ගියා. නැවත උත්සාහ කරන්න.",
		);
	});
});
