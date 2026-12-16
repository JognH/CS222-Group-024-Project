// The account area in the top-right corner of the header:
// "Login" when logged out, or avatar + username + arrow with a small menu when logged in.
import { supabase } from "./supabase.js";
import { getCurrentUser, getUsername, openAuthDialog, isAdmin } from "./auth.js";

const AVATAR_SIZE = 64; // shown at 32px, fetched at 2x so it stays sharp

// Gravatar looks people up by the SHA-256 hash of their email.
async function sha256Hex(text) {
    const bytes = new TextEncoder().encode(text);
    const hash = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(hash))
        .map((byte) => byte.toString(16).padStart(2, "0"))
        .join("");
}

// If the email has no Gravatar, d=initials makes a picture with the first letter of the username.
export async function getAvatarUrl(email, username, size = AVATAR_SIZE) {
    const hash = await sha256Hex(email.trim().toLowerCase());
    const params = new URLSearchParams({
        s: size,
        d: "initials",
        initials: username.charAt(0).toUpperCase()
    });
    return `https://gravatar.com/avatar/${hash}?${params}`;
}

// d=404 makes Gravatar return an error instead of a default picture,
// so the image only loads if this email has a real Gravatar.
export async function hasGravatar(email) {
    const hash = await sha256Hex(email.trim().toLowerCase());
    return new Promise((resolve) => {
        const image = new Image();
        image.onload = () => resolve(true);
        image.onerror = () => resolve(false);
        image.src = `https://gravatar.com/avatar/${hash}?s=1&d=404`;
    });
}

// ---------- Verified badge (shown next to admins' usernames) ----------

const SVG_NS = "http://www.w3.org/2000/svg";

// <span class="verified-badge"> holds the icon. Its data-tip text becomes the gray
// "Administrator" bubble on hover (drawn in CSS, since an <svg> can't have ::before/::after).
function makeVerifiedBadge() {
    const badge = document.createElement("span");
    badge.className = "verified-badge";
    badge.dataset.tip = "Administrator";
    badge.setAttribute("role", "img");
    badge.setAttribute("aria-label", "Administrator");

    const icon = document.createElementNS(SVG_NS, "svg");
    icon.setAttribute("viewBox", "0 0 24 24");
    icon.setAttribute("aria-hidden", "true");

    // Blue seal with wavy edges
    const seal = document.createElementNS(SVG_NS, "polygon");
    seal.setAttribute("class", "verified-seal");
    seal.setAttribute("points", "12.00,1.00 14.41,3.02 17.50,2.47 18.58,5.42 21.53,6.50 20.98,9.59 23.00,12.00 20.98,14.41 21.53,17.50 18.58,18.58 17.50,21.53 14.41,20.98 12.00,23.00 9.59,20.98 6.50,21.53 5.42,18.58 2.47,17.50 3.02,14.41 1.00,12.00 3.02,9.59 2.47,6.50 5.42,5.42 6.50,2.47 9.59,3.02");

    // White check mark
    const check = document.createElementNS(SVG_NS, "path");
    check.setAttribute("class", "verified-check");
    check.setAttribute("d", "M7.5 12.3l3 3 6-6.3");

    icon.append(seal, check);
    badge.append(icon);
    return badge;
}

// Puts the badge right after nameElement (or removes it). Safe to call again and again.
export function showVerifiedBadge(nameElement, show) {
    const next = nameElement.nextElementSibling;
    const hasBadge = next !== null && next.classList.contains("verified-badge");
    if (show && !hasBadge) {
        nameElement.after(makeVerifiedBadge());
    } else if (!show && hasBadge) {
        next.remove();
    }
}

// Wires up the account area. onChange(user, admin) runs every time the login state is redrawn
// (admin is true when the logged-in user is an admin).
// Returns a function that redraws it (for example, after a login that happened elsewhere).
export function setUpAccountMenu({ onChange = () => {}, onLogout = () => {} } = {}) {
    const byId = (id) => document.getElementById(id);
    const elements = {
        login: byId("auth-link"),
        button: byId("account-button"),
        avatar: byId("account-avatar"),
        name: byId("account-name"),
        menu: byId("account-menu"),
        logout: byId("logout-button")
    };

    function setMenuOpen(open) {
        elements.menu.hidden = !open;
        elements.button.setAttribute("aria-expanded", String(open));
    }

    async function refresh() {
        const user = await getCurrentUser();
        setMenuOpen(false);
        elements.login.hidden = Boolean(user);
        elements.button.hidden = !user;

        let admin = false;
        if (user) {
            const username = await getUsername(user);
            admin = await isAdmin();
            elements.name.textContent = username;
            showVerifiedBadge(elements.name, admin);
            elements.avatar.src = await getAvatarUrl(user.email, username);
        }

        await onChange(user, admin);
    }

    elements.login.addEventListener("click", async (event) => {
        event.preventDefault();
        await openAuthDialog();
        refresh();
    });

    // The avatar, username and arrow are all inside this one button.
    elements.button.addEventListener("click", (event) => {
        event.stopPropagation();
        setMenuOpen(elements.menu.hidden);
    });

    // Close the menu when clicking anywhere else, or pressing Esc.
    document.addEventListener("click", (event) => {
        if (!elements.menu.hidden && !elements.menu.contains(event.target)) {
            setMenuOpen(false);
        }
    });
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
            setMenuOpen(false);
        }
    });

    elements.logout.addEventListener("click", async () => {
        await supabase.auth.signOut();
        await refresh();
        onLogout();
    });

    refresh();
    return refresh;
}
