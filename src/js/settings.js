import { supabase } from "./supabase.js";
import { getUsername, USERNAME_PATTERN } from "./auth.js";
import { setUpAccountMenu, getAvatarUrl, hasGravatar, showVerifiedBadge } from "./account.js";

const GRAVATAR_EDIT_URL = "https://gravatar.com/profile/avatars";
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VISIBLE_EMAIL_CHARACTERS = 4;
// Must match Supabase: Authentication -> Email -> "Email OTP Expiration" (1200 seconds)
const EMAIL_LINK_MINUTES = 20;

const byId = (id) => document.getElementById(id);
const page = {
    card: byId("settings-card"),
    avatar: byId("settings-avatar"),
    gravatarLink: byId("gravatar-link"),
    gravatarText: byId("gravatar-link-text"),
    username: byId("settings-username"),
    changeUsername: byId("change-username"),
    email: byId("settings-email"),
    emailToggle: byId("email-toggle"),
    eyeOpen: byId("eye-open"),
    eyeClosed: byId("eye-closed"),
    changeEmail: byId("change-email"),
    emailNotice: byId("email-notice"),
    emailNoticeText: byId("email-notice-text"),
    emailCountdown: byId("email-countdown"),
    cancelEmailChange: byId("cancel-email-change")
};

let currentUser = null;
let currentUsername = "";
let emailRevealed = false;
let countdownTimer = null; // ticks once a second while a change is waiting

// ---------- Profile section ----------

async function loadProfile(user, admin) {
    currentUser = user;
    currentUsername = await getUsername(user);

    page.username.textContent = `@${currentUsername}`;
    showVerifiedBadge(page.username, admin);
    page.avatar.src = await getAvatarUrl(user.email, currentUsername, 144);

    page.gravatarLink.href = GRAVATAR_EDIT_URL;
    page.gravatarText.textContent = await hasGravatar(user.email)
        ? "Change on Gravatar"
        : "Upload a picture";
}

// ---------- Account Info section ----------

// "mjpister@example.com" -> "mjpi••••••••••••••••"
function hideEmail(email) {
    const shown = email.slice(0, VISIBLE_EMAIL_CHARACTERS);
    const hiddenCount = Math.max(email.length - VISIBLE_EMAIL_CHARACTERS, 0);
    return shown + "•".repeat(hiddenCount);
}

function showEmail() {
    const email = currentUser.email;
    page.email.textContent = emailRevealed ? email : hideEmail(email);
    // <svg> elements have no .hidden property, so set the attribute directly
    page.eyeOpen.toggleAttribute("hidden", !emailRevealed);
    page.eyeClosed.toggleAttribute("hidden", emailRevealed);
    page.emailToggle.setAttribute("aria-pressed", String(emailRevealed));
    page.emailToggle.setAttribute("aria-label", emailRevealed ? "Hide email" : "Show email");
}

// kind: "info" (blue), "success" (green) or "error" (red). No text hides the note.
// canCancel shows the red "Cancel change" text at the end.
function showEmailNotice(text, kind = "info", canCancel = false) {
    page.emailNoticeText.textContent = text || "";
    page.emailNotice.hidden = !text;
    page.emailNotice.dataset.kind = kind;
    page.cancelEmailChange.hidden = !canCancel;
    if (!canCancel) {
        stopCountdown();
    }
}

// ---------- Countdown until the links expire ----------

function stopCountdown() {
    clearInterval(countdownTimer);
    countdownTimer = null;
    page.emailCountdown.hidden = true;
}

// 1185000 ms -> "19:45", 59000 ms -> "00:59" (MM:SS)
function formatTimeLeft(ms) {
    const totalSeconds = Math.ceil(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

// Shows "Expires in 19:45" and updates it every second.
// When it reaches 0, the change is cancelled and the note goes away.
function startCountdown(expiresAt) {
    stopCountdown();

    function tick() {
        const msLeft = expiresAt - Date.now();
        if (msLeft <= 0) {
            cancelEmailChange();
            return;
        }
        page.emailCountdown.textContent = `Expires in ${formatTimeLeft(msLeft)}`;
    }

    tick();
    page.emailCountdown.hidden = false;
    countdownTimer = setInterval(tick, 1000);
}

// Clears the pending change in the database (see cancel_email_change in db/schema.sql).
async function cancelEmailChange() {
    stopCountdown();
    const { error } = await supabase.rpc("cancel_email_change");
    if (error) {
        console.error(error);
        showEmailNotice("Couldn't cancel the email change. Please try again.", "error", true);
        return;
    }
    showEmailNotice("");
    await refreshAccount(); // reload so the page no longer sees a pending change
}

// After someone clicks a confirmation link, Supabase sends them back here with details after the #.
// (Saved by the small script at the top of settings.html, before Supabase clears the address.)
// (Don't clear the address here: Supabase still needs to read the login details in it.)
const linkResult = new URLSearchParams(window.supabaseRedirectHash || "");

// Asks the database which of the two confirmation links has been clicked.
// Returns { current_confirmed, new_confirmed }, or null if it can't tell.
async function getEmailChangeStatus() {
    const { data, error } = await supabase.rpc("email_change_status");
    if (error) {
        console.error(error);
        return null;
    }
    return data && data.length > 0 ? data[0] : null;
}

async function loadAccountInfo(user) {
    showEmail();

    const linkError = linkResult.get("error_description");

    if (linkError) {
        // e.g. an expired or already-used link
        showEmailNotice(linkError, "error");
    } else if (user.new_email) {
        // A change is in progress. Supabase keeps the old email until it's confirmed;
        // meanwhile, new_email holds the new one.
        const status = await getEmailChangeStatus();
        const oldEmail = user.email;
        const newEmail = user.new_email;

        // The links stop working EMAIL_LINK_MINUTES after they were sent.
        // After that, quietly cancel the change so the note goes away.
        let expiresAt = null;
        if (status && status.sent_at) {
            expiresAt = new Date(status.sent_at).getTime() + EMAIL_LINK_MINUTES * 60 * 1000;
            if (expiresAt <= Date.now()) {
                await cancelEmailChange();
                return;
            }
        }

        if (status && status.current_confirmed) {
            // Stage 2a: old address confirmed, new one still waiting
            showEmailNotice(`${oldEmail} is confirmed! Please verify ${newEmail} to finish changing your email.`, "info", true);
        } else if (status && status.new_confirmed) {
            // Stage 2b: new address confirmed, old one still waiting
            showEmailNotice(`${newEmail} is confirmed! Please verify ${oldEmail} to finish changing your email.`, "info", true);
        } else {
            // Stage 1: change requested, no links clicked yet
            showEmailNotice(`Almost done! We sent a confirmation link to both ${oldEmail} and ${newEmail}. Click both links to finish changing your email.`, "info", true);
        }

        if (expiresAt) {
            startCountdown(expiresAt);
        }
    } else if (linkResult.get("type") === "email_change") {
        // Stage 3: both links clicked, the change went through
        showEmailNotice(`Your email has been changed to ${user.email}.`, "success");
    } else {
        showEmailNotice("");
    }
}

// ---------- Start ----------

// Settings are only for logged-in players. Send everyone else to log in first.
const refreshAccount = setUpAccountMenu({
    onChange: async (user, admin) => {
        if (!user) {
            window.location.replace("index.html?login=settings.html");
            return;
        }
        await loadProfile(user, admin);
        await loadAccountInfo(user);
        page.card.hidden = false;
    }
});

page.cancelEmailChange.addEventListener("click", cancelEmailChange);

page.emailToggle.addEventListener("click", () => {
    emailRevealed = !emailRevealed;
    showEmail();
});

// ---------- "Change ..." popups (shared by username and email) ----------
//
// Each popup has: a text box, a Save button that turns into "Are you sure?" on the first click,
// and a list of rules (<li data-rule="...">) that turn green or red as the person types.
//   prefix     - start of the element ids, e.g. "username" -> #username-dialog, #username-input, ...
//   checkRules - takes the typed text, returns { ruleName: true/false, ... }
//   save       - takes the typed text, returns an error message, or null if it worked
function setUpChangeDialog({ prefix, checkRules, save }) {
    const dialog = {
        box: byId(`${prefix}-dialog`),
        close: byId(`${prefix}-close`),
        form: byId(`${prefix}-form`),
        input: byId(`${prefix}-input`),
        save: byId(`${prefix}-save`),
        saveText: byId(`${prefix}-save-text`),
        rules: byId(`${prefix}-rules`),
        error: byId(`${prefix}-error`)
    };
    let confirming = false; // true after the first click on Save

    function setConfirming(value) {
        confirming = value;
        dialog.save.classList.toggle("confirm", value);
        dialog.saveText.textContent = value ? "Are you sure?" : "Save";
    }

    // Runs on every keystroke: colors each rule and turns Save on only when all pass.
    function updateRules() {
        const results = checkRules(dialog.input.value.trim());
        for (const item of dialog.rules.querySelectorAll("li")) {
            const passed = results[item.dataset.rule];
            item.classList.toggle("pass", passed);
            item.classList.toggle("fail", !passed);
        }
        dialog.save.disabled = !Object.values(results).every(Boolean);
        setConfirming(false);
        dialog.error.textContent = "";
    }

    dialog.close.addEventListener("click", () => dialog.box.close());
    dialog.input.addEventListener("input", updateRules);

    dialog.form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (dialog.save.disabled) {
            return;
        }
        if (!confirming) {
            setConfirming(true); // first click: ask "Are you sure?"
            return;
        }

        // second click: save
        dialog.save.disabled = true;
        dialog.saveText.textContent = "Saving...";
        const errorMessage = await save(dialog.input.value.trim());

        if (errorMessage) {
            setConfirming(false);
            dialog.save.disabled = false;
            dialog.error.textContent = errorMessage;
            return;
        }
        dialog.box.close();
        await refreshAccount(); // redraws the top-right menu and this page
    });

    // Opens the popup with an empty text box
    return function open(placeholder) {
        dialog.input.value = "";
        dialog.input.placeholder = placeholder;
        updateRules();
        dialog.box.showModal();
        dialog.input.focus();
    };
}

// ---------- Change Username ----------

const openUsernameDialog = setUpChangeDialog({
    prefix: "username",
    checkRules: (name) => ({
        length: name.length >= 3 && name.length <= 20,
        characters: name.length > 0 && /^[A-Za-z0-9_]+$/.test(name),
        different: name.length > 0 && name !== currentUsername,
        // Same rule signup uses (hidden from the list, but Save stays off unless it passes)
        pattern: USERNAME_PATTERN.test(name)
    }),
    save: async (newName) => {
        const { error } = await supabase
            .from("profiles")
            .update({ username: newName })
            .eq("id", currentUser.id)
            .select("username")
            .single();

        if (error) {
            console.error(error);
            // 23505 = unique_violation: someone else already has this username
            return error.code === "23505"
                ? "That username is already taken."
                : "Couldn't change your username. Please try again.";
        }

        // Keep the Display name in Supabase Authentication in sync too.
        const { error: metaError } = await supabase.auth.updateUser({
            data: { username: newName, display_name: newName }
        });
        if (metaError) {
            console.error(metaError);
        }
        return null;
    }
});

page.changeUsername.addEventListener("click", () => openUsernameDialog(currentUsername));

// ---------- Change Email ----------

const openEmailDialog = setUpChangeDialog({
    prefix: "email",
    checkRules: (email) => ({
        valid: EMAIL_PATTERN.test(email),
        different: email.length > 0 && email.toLowerCase() !== currentUser.email.toLowerCase()
    }),
    save: async (newEmail) => {
        // Supabase doesn't change the email right away. It emails a confirmation link first,
        // and the link brings the person back to this page.
        const { error } = await supabase.auth.updateUser(
            { email: newEmail },
            { emailRedirectTo: new URL("../settings.html", import.meta.url).href }
        );

        if (error) {
            console.error(error);
            if (error.code === "email_exists") {
                return "Another account already uses that email.";
            }
            if (error.code === "over_email_send_rate_limit") {
                return "Too many emails were sent recently. Please try again later.";
            }
            return error.message;
        }

        return null; // the page reloads its info, and loadAccountInfo shows the "Almost done!" note
    }
});

page.changeEmail.addEventListener("click", () => openEmailDialog(currentUser.email));
