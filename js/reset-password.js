"use strict";

document.addEventListener("DOMContentLoaded", async () => {
    const form = document.getElementById("resetForm");
    const loading = document.getElementById("loading");
    const message = document.getElementById("message");
    const submitButton = document.getElementById("submitBtn");

    function showMessage(text, type) {
        message.textContent = text;
        message.className = `reset-message ${type}`;
        message.hidden = false;
    }

    const client = window.supabaseClient;
    if (!client) {
        loading.textContent = "Impossible d'initialiser la connexion Supabase.";
        return;
    }

    try {
        const { data, error } = await client.auth.getSession();
        if (error) throw error;
        if (!data.session) {
            loading.textContent =
                "Votre lien est invalide ou expiré. Demandez un nouveau lien de récupération.";
            return;
        }

        loading.hidden = true;
        form.hidden = false;
    } catch (error) {
        console.error("Vérification du lien de récupération impossible :", error);
        loading.textContent =
            "Une erreur est survenue pendant la vérification du lien.";
        return;
    }

    form.addEventListener("submit", async (event) => {
        event.preventDefault();

        const password = document.getElementById("password").value;
        const confirmation = document.getElementById("confirmPassword").value;

        if (password.length < 8) {
            showMessage("Le mot de passe doit contenir au moins 8 caractères.", "error");
            return;
        }

        if (password !== confirmation) {
            showMessage("Les deux mots de passe ne correspondent pas.", "error");
            return;
        }

        submitButton.disabled = true;
        submitButton.textContent = "Enregistrement en cours...";

        try {
            const { data, error } = await client.auth.updateUser({ password });
            if (error) throw error;
            if (!data.user) throw new Error("Utilisateur non confirmé.");

            form.hidden = true;
            showMessage(
                "Votre mot de passe a été modifié avec succès. Vous pouvez maintenant vous connecter avec votre nouveau mot de passe.",
                "success"
            );
            await client.auth.signOut();
        } catch (error) {
            showMessage(
                error.message || "Impossible de modifier le mot de passe.",
                "error"
            );
            submitButton.disabled = false;
            submitButton.textContent = "Enregistrer le nouveau mot de passe";
        }
    });
});
