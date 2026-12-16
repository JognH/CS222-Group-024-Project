import { getCurrentUser, openAuthDialog } from "./auth.js";
import { setUpAccountMenu } from "./account.js";

const statsLink = document.getElementById("stats-link");
const adminButton = document.getElementById("admin-open");

const refreshAccount = setUpAccountMenu({
    onChange: (user, admin) => {
        statsLink.hidden = !user;
        adminButton.hidden = !admin;
    }
});

// Pages this site may send people back to after logging in.
const RETURN_PAGES = ["stats.html", "settings.html"];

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
        return;
    }
    refreshAccount();
}

handleLoginRequest();
