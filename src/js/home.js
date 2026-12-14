import { supabase } from "./supabase.js";
import { getCurrentUser, getUsername, openAuthDialog, isAdmin } from "./auth.js";

const authLink = document.getElementById("auth-link");
const statsLink = document.getElementById("stats-link");

// ---------- Admin game picker ----------

document.body.insertAdjacentHTML("beforeend", `
    // Insert button design here, put ?replay=1 in the game's URL so it isn't rejected
    `);

const adminPicker = document.getElementById("admin-picker");
const adminButton = document.createElement("button");
adminButton.type = "button";
adminButton.textContent = "Pick Game";
adminButton.hidden = true;
adminButton.addEventListener("click", () => adminPicker.showModal());
statsLink.after(adminButton);

async function updateAuthLink() {
    const user = await getCurrentUser();
    authLink.textContent = user ? `Logout (${await getUsername(user)})` : "Login";
    statsLink.hidden = !user;
    adminButton.hidden = !(user && await isAdmin());
}

authLink.addEventListener("click", async (event) => {
    event.preventDefault();
    if (await getCurrentUser()) {
        await supabase.auth.signOut();
    } else {
        await openAuthDialog();
    }
    updateAuthLink();
});

// Pages this site may send people back to after logging in.
const RETURN_PAGES = ["stats.html"];

async function handleLoginRequest() {
    const params = new URLSearchParams(window.location.search);
    const returnPage = params.get("login");
    if (returnPage === null) {
        return;
    }

    // Remove ?login=... from the address bar so a refresh doesn't reopen the popup.
    history.replaceState(null, "", "index.html");

    if (await getCurrentUser()) {
        return; // already logged in
    }

    const user = await openAuthDialog();
    if (user && RETURN_PAGES.includes(returnPage)) {
        window.location.href = returnPage;
    }
}

updateAuthLink();
handleLoginRequest();