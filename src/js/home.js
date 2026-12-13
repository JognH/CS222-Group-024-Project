import { supabase } from "./supabase.js";
import { getCurrentUser, getUsername, openAuthDialog } from "./auth.js";

const authLink = document.getElementById("auth-link");

async function updateAuthLink() {
    const user = await getCurrentUser();
    authLink.textContent = user ? `Logout (${await getUsername(user)})` : "Login";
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

updateAuthLink();