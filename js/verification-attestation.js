"use strict";

document.getElementById("certificateVerifyForm")
    .addEventListener("submit", async (event) => {
        event.preventDefault();
        const number = document.getElementById("certificateVerifyNumber").value.trim();
        const result = document.getElementById("certificateVerifyResult");
        const button = document.querySelector("#certificateVerifyForm button[type='submit']");

        button.disabled = true;
        showVerificationMessage(result, "Vérification en cours...");

        try {
            const client = window.supabaseClient;
            if (!client) throw new Error("Connexion Supabase indisponible.");

            const { data, error } = await client.rpc(
                "verify_formation_certificate",
                { p_certificate_number: number }
            );
            if (error) throw error;

            if (!data?.valid) {
                showVerificationMessage(
                    result,
                    "Attestation non reconnue",
                    "Aucune attestation active ne correspond à ce numéro.",
                    "invalid"
                );
                return;
            }

            const issuedAt = new Date(data.issued_at);
            const issueDate = Number.isNaN(issuedAt.getTime())
                ? "Date inconnue"
                : issuedAt.toLocaleDateString("fr-FR", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                    timeZone: "Africa/Bamako"
                });

            result.className = "verify-result valid";
            result.replaceChildren();

            const heading = document.createElement("strong");
            heading.textContent = "Attestation authentique";
            result.appendChild(heading);

            const details = document.createElement("dl");
            [
                ["Apprenant", data.student_name],
                ["Formation", data.formation_title],
                ["Identifiant", data.student_number],
                ["Numéro", data.certificate_number],
                ["Date de délivrance", issueDate],
                ["Statut", "Valide"]
            ].forEach(([label, value]) => {
                const term = document.createElement("dt");
                term.textContent = label;
                const description = document.createElement("dd");
                description.textContent = String(value ?? "");
                details.append(term, description);
            });
            result.appendChild(details);
        } catch (error) {
            console.error("Vérification impossible :", error);
            showVerificationMessage(
                result,
                "Vérification impossible",
                "Réessayez dans quelques instants.",
                "invalid"
            );
        } finally {
            button.disabled = false;
        }
    });

const certificateNumberFromUrl = new URLSearchParams(window.location.search).get("numero");
if (certificateNumberFromUrl) {
    document.getElementById("certificateVerifyNumber").value = certificateNumberFromUrl;
    document.getElementById("certificateVerifyForm").requestSubmit();
}

function showVerificationMessage(result, headingText, detailText, state = "") {
    result.hidden = false;
    result.className = `verify-result${state ? ` ${state}` : ""}`;
    result.replaceChildren();

    const heading = document.createElement("strong");
    heading.textContent = headingText;
    result.appendChild(heading);

    if (detailText) {
        const detail = document.createElement("span");
        detail.textContent = detailText;
        result.appendChild(detail);
    }
}



