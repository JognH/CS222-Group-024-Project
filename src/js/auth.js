import { supabase, SUPABASE_URL, SUPABASE_KEY } from "./supabase.js";

const SITE_KEY = "0x4AAAAAAGuQWKIjC3Ylo4e4";
const TURNSTILE_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
export const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,20}$/;

const DIALOG_HTML = `
<dialog id="auth-dialog">
    <form id="auth-form">
        <h2 id="auth-title">Log In</h2>
        <div id="signup-closed" class="signup-closed" role="alert" hidden>
            <svg class="signup-closed-icon" viewBox="0 0 24 24" aria-hidden="true">
                <polygon points="7.03,1 16.97,1 23,7.03 23,16.97 16.97,23 7.03,23 1,16.97 1,7.03" />
                <rect x="10.75" y="5.5" width="2.5" height="8.5" rx="1.25" />
                <circle cx="12" cy="17.5" r="1.5" />
            </svg>
            <div>
                <h3>Signing up is currently disabled</h3>
                <p>We are doing maintenance on the account system, check back soon!</p>
            </div>
        </div>
        <input id="auth-username" type="text" placeholder="Username" hidden>
        <input id="auth-email" type="email" placeholder="Email" required>
        <input id="auth-password" type="password" placeholder="Password" required>
        <div id="turnstile-box"></div>
        <button id="auth-submit" type="submit" disabled>Log In</button>
        <p id="auth-message"></p>
        <p>
            <span id="switch-text">Don't have an account?</span>
            <a href="#" id="switch-link">Sign up</a>
        </p>
        <button type="button" id="auth-close">Close</button>
    </form>
</dialog>`;

let elements = null;       // filled in the first time the popup is needed
let mode = "login";
let captchaToken = null;
let widgetId = null;
let turnstileLoading = null;
let resolveDialog = null;  // finishes the promise from openAuthDialog()
let signupsDisabled = false;

// ---------- Public functions (what other files use) ----------

export async function isAdmin() {
    const { data, error } = await supabase.rpc("is_admin");
    return !error && data === true;
}

export async function getCurrentUser() {
    const { data: { user } } = await supabase.auth.getUser();
    return user;
}

export async function getUsername(user) {
    const { data } = await supabase
        .from("profiles")
        .select("username")
        .eq("id", user.id)
        .single();
    return data ? data.username : user.email;
}

export function openAuthDialog() {
    setUpDialog();
    setMode("login");
    elements.dialog.showModal();
    renderCaptcha();
    return new Promise((resolve) => {
        resolveDialog = resolve;
    });
}

export async function requireLogin() {
    const user = await getCurrentUser();
    if (user) {
        return user;
    }
    return openAuthDialog();
}

// ---------- Setup (runs once per page) ----------

function setUpDialog() {
    if (elements) {
        return;
    }

    document.body.insertAdjacentHTML("beforeend", DIALOG_HTML);

    const byId = (id) => document.getElementById(id);
    elements = {
        dialog: byId("auth-dialog"),
        form: byId("auth-form"),
        title: byId("auth-title"),
        signupClosed: byId("signup-closed"),
        turnstileBox: byId("turnstile-box"),
        username: byId("auth-username"),
        email: byId("auth-email"),
        password: byId("auth-password"),
        submit: byId("auth-submit"),
        message: byId("auth-message"),
        switchText: byId("switch-text"),
        switchLink: byId("switch-link"),
        close: byId("auth-close")
    };

    elements.switchLink.addEventListener("click", (event) => {
        event.preventDefault();
        setMode(mode === "login" ? "signup" : "login");
    });

    elements.close.addEventListener("click", () => elements.dialog.close());

    // Runs whenever the popup closes, for any reason (button, Esc, or a successful login).
    elements.dialog.addEventListener("close", async () => {
        if (resolveDialog) {
            const resolve = resolveDialog;
            resolveDialog = null;
            resolve(await getCurrentUser());
        }
    });

    elements.form.addEventListener("submit", handleSubmit);

    checkSignupsAllowed();
}

// Asks Supabase whether "Allow new users to sign up" is turned on.
async function checkSignupsAllowed() {
    try {
        const response = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
            headers: { apikey: SUPABASE_KEY }
        });
        const settings = await response.json();
        signupsDisabled = settings.disable_signup === true;
    } catch {
        signupsDisabled = false; // if the check fails, Supabase still blocks the signup
    }

    // If the answer arrives after someone already clicked "Sign up", redraw the form.
    if (mode === "signup") {
        setMode("signup");
    }
}

function setMode(newMode) {
    mode = newMode;
    const isSignup = mode === "signup";

    elements.title.textContent = isSignup ? "Sign Up" : "Log In";
    elements.submit.textContent = isSignup ? "Sign Up" : "Log In";
    const closed = isSignup && signupsDisabled;

    // When sign-ups are off, swap the form fields for the "disabled" banner.
    elements.signupClosed.hidden = !closed;
    elements.username.hidden = !isSignup || closed;
    elements.username.required = isSignup && !closed;
    elements.email.hidden = closed;
    elements.email.required = !closed;
    elements.password.hidden = closed;
    elements.password.required = !closed;
    elements.turnstileBox.hidden = closed;
    elements.submit.hidden = closed;

    elements.switchText.textContent = isSignup ? "Already have an account?" : "Don't have an account?";
    elements.switchLink.textContent = isSignup ? "Log in" : "Sign up";
    elements.message.textContent = "";
}

// ---------- Turnstile ----------

function loadTurnstile() {
    if (!turnstileLoading) {
        turnstileLoading = new Promise((resolve, reject) => {
            const script = document.createElement("script");
            script.src = TURNSTILE_URL;
            script.onload = resolve;
            script.onerror = reject;
            document.head.appendChild(script);
        });
    }
    return turnstileLoading;
}

async function renderCaptcha() {
    await loadTurnstile();
    if (widgetId !== null) {
        return;
    }
    widgetId = turnstile.render("#turnstile-box", {
        sitekey: SITE_KEY,
        callback: (token) => {
            captchaToken = token;
            elements.submit.disabled = false;
        },
        "expired-callback": () => {
            captchaToken = null;
            elements.submit.disabled = true;
        }
    });
}

function resetCaptcha() {
    captchaToken = null;
    elements.submit.disabled = true;
    turnstile.reset(widgetId);
}

// ---------- Submitting ----------

function sendAuthRequest(username, email, password) {
    if (mode === "signup") {
        return supabase.auth.signUp({
            email,
            password,
            options: {
                data: { username, display_name: username },
                captchaToken,
                // Where the confirmation email link sends people
                emailRedirectTo: new URL("../confirmed.html", import.meta.url).href
            }
        });
    }
    return supabase.auth.signInWithPassword({
        email,
        password,
        options: { captchaToken }
    });
}

async function handleSubmit(event) {
    event.preventDefault();

    if (mode === "signup" && signupsDisabled) {
        return; // the banner already explains why
    }

    if (!captchaToken) {
        elements.message.textContent = "Please complete the human check.";
        return;
    }

    const username = elements.username.value.trim();
    const email = elements.email.value.trim();
    const password = elements.password.value;

    if (mode === "signup" && !USERNAME_PATTERN.test(username)) {
        elements.message.textContent = "Username must be 3-20 characters: letters, numbers, or _.";
        return;
    }

    elements.submit.disabled = true;
    elements.message.textContent = mode === "signup" ? "Creating account..." : "Logging in...";

    const { error } = await sendAuthRequest(username, email, password);
    resetCaptcha();

    if (error) {
        elements.message.textContent = error.message;
        return;
    }

    if (mode === "signup") {
        setMode("login");
        elements.message.textContent = "Check your email to confirm your account, then log in.";
    } else {
        elements.form.reset();
        elements.dialog.close();
    }
}