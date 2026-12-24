"use strict";

(function () {
    const STORAGE_BUCKET = "formation-submissions";

    function escapeHtml(value) {
        return String(value ?? "").replace(/[&<>"']/g, (character) => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[character]);
    }

    function formatDate(value) {
        const date = new Date(value);
        return Number.isNaN(date.getTime())
            ? "Date non disponible"
            : date.toLocaleString("fr-FR");
    }

    function statusLabel(status) {
        if (status === "passed") return "Validée";
        if (status === "rejected") return "À reprendre";
        return "À corriger";
    }

    function formatAnswer(answer) {
        if (Array.isArray(answer)) return answer.map(String).join(", ");
        if (answer === null || answer === undefined || answer === "") return "Aucune réponse saisie.";
        return String(answer);
    }

    function hasSubmittedAnswer(answers, questionId) {
        const response = answers?.[String(questionId)];
        return Array.isArray(response)
            ? response.some((value) => String(value).trim())
            : typeof response === "string" && Boolean(response.trim());
    }

    function initials(name) {
        return String(name || "Apprenant")
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map((part) => part.charAt(0).toUpperCase())
            .join("");
    }

    function renderResponse(item) {
        const answers = item.progress.answers && typeof item.progress.answers === "object"
            ? item.progress.answers
            : {};
        const progressionOptions = item.formationLessons.map((lesson) => `
            <option value="${escapeHtml(lesson.id)}"${String(lesson.id) === String(item.lesson.id) ? " selected" : ""}>
                ${escapeHtml(lesson.position)}. ${escapeHtml(lesson.title)}
            </option>
        `).join("");
        const questions = item.questions.length
            ? item.questions.map((question) => `
                <article class="formation-answer-question">
                    <h4>${escapeHtml(question.prompt)}</h4>
                    <p>${escapeHtml(formatAnswer(answers[question.id]))}</p>
                </article>
            `).join("")
            : `<p class="formation-answer-empty">Aucune question n’est actuellement associée à cette étape.</p>`;
        const attachments = Array.isArray(answers.__attachments) ? answers.__attachments : [];
        const attachmentList = attachments.length
            ? `<div class="formation-answer-files">
                <h4>Fichiers joints <span>${attachments.length}</span></h4>
                <ul>${attachments.map((attachment) => `
                    <li>
                        <button type="button" data-submission-file
                            data-file-path="${escapeHtml(attachment.path)}"
                            data-file-name="${escapeHtml(attachment.name || "Fichier joint")}">
                            <i class="fa-solid fa-paperclip" aria-hidden="true"></i>
                            <span>${escapeHtml(attachment.name || "Fichier joint")}</span>
                            <i class="fa-solid fa-arrow-down" aria-hidden="true"></i>
                        </button>
                    </li>
                `).join("")}</ul>
            </div>`
            : "";
        const score = Number(item.progress.score_total) > 0
            ? `<span class="formation-answer-score">${Number(item.progress.score_correct)}/${Number(item.progress.score_total)} QCM</span>`
            : "";
        const correction = item.progress.correction
            ? `<div class="formation-answer-correction"><strong>Retour précédent</strong><p>${escapeHtml(item.progress.correction)}</p></div>`
            : "";
        const progression = `
            <div class="formation-answer-progression" data-formation-level-control>
                <label>
                    Niveau actuel de l’apprenant
                    <select data-formation-level-select>${progressionOptions}</select>
                </label>
                <button class="formation-answer-progression-button" type="button"
                    data-set-student-level data-student-id="${escapeHtml(item.progress.student_id)}">
                    Définir ce niveau
                </button>
                <p data-formation-level-feedback role="status" aria-live="polite"></p>
            </div>`;
        const correctionForm = item.progress.status === "passed"
            ? ""
            : `<form class="formation-answer-review" data-student-id="${escapeHtml(item.progress.student_id)}"
                    data-lesson-id="${escapeHtml(item.progress.lesson_id)}">
                <label>Commentaire pour l’apprenant
                    <textarea name="correction" maxlength="5000"
                        placeholder="Précisez les points à corriger ou les éléments validés.">${escapeHtml(item.progress.correction || "")}</textarea>
                </label>
                <p class="formation-answer-form-feedback" role="status" aria-live="polite"></p>
                <div class="formation-answer-review-actions">
                    <button class="primary-btn" type="submit" name="passed" value="true">
                        <i class="fa-solid fa-check" aria-hidden="true"></i>
                        Marquer comme validée et débloquer l’étape suivante
                    </button>
                    <button class="formation-answer-review-retry" type="submit" name="passed" value="false">
                        Demander une reprise
                    </button>
                </div>
            </form>`;

        return `
            <article class="formation-answer-card">
                <header class="formation-answer-card-header">
                    <div class="formation-answer-heading">
                        <p class="formation-answer-formation">${escapeHtml(item.formationTitle)}</p>
                        <h3>${escapeHtml(item.lesson.title)}</h3>
                    </div>
                    <span class="formation-answer-status is-${escapeHtml(item.progress.status === "passed" ? "passed" : item.progress.status === "rejected" ? "rejected" : "pending")}">
                        ${statusLabel(item.progress.status)}
                    </span>
                </header>
                <div class="formation-answer-meta">
                    <span class="formation-answer-student-avatar" aria-hidden="true">${escapeHtml(initials(item.student.full_name))}</span>
                    <span class="formation-answer-student">
                        <strong>${escapeHtml(item.student.full_name || "Apprenant")}</strong>
                        <small>${escapeHtml(item.student.student_number || "Identifiant non renseigné")}</small>
                    </span>
                    <span class="formation-answer-submitted">
                        <i class="fa-regular fa-clock" aria-hidden="true"></i>
                        Reçue le ${escapeHtml(formatDate(item.progress.submitted_at))}
                    </span>
                    ${score}
                </div>
                ${progression}
                <div class="formation-answer-body">
                    <h4>Réponses de l’apprenant</h4>
                    <div class="formation-answer-questions">${questions}</div>
                    ${attachmentList}
                </div>
                ${correction}
                ${correctionForm}
            </article>
        `;
    }

    function init() {
        const panel = document.querySelector("[data-formation-responses]");
        if (!panel) return;

        const client = window.supabaseClient;
        const list = panel.querySelector("[data-formation-response-list]");
        const feedback = panel.querySelector("[data-formation-response-feedback]");
        const refreshButton = panel.querySelector("[data-formation-response-refresh]");
        const formationFilter = panel.querySelector("[data-formation-response-formation]");
        const studentFilter = panel.querySelector("[data-formation-response-student]");
        const statusFilter = panel.querySelector("[data-formation-response-status]");
        const requiredRole = document.body.dataset.requiredRole;
        let responseItems = [];

        function setFeedback(message, isError) {
            feedback.textContent = message;
            feedback.classList.toggle("is-error", Boolean(isError));
        }

        function updateStudentFilter() {
            if (!studentFilter) return;
            const selectedStudent = studentFilter.value;
            const selectedFormation = formationFilter?.value || "";
            const studentsById = new Map(responseItems
                .filter((item) => !selectedFormation || String(item.lesson.formation_id) === String(selectedFormation))
                .map((item) => [
                    String(item.student.id),
                    item.student
                ]));
            studentFilter.replaceChildren(new Option("Tous les étudiants", ""));
            [...studentsById.entries()]
                .sort(([, first], [, second]) =>
                    String(first.full_name || first.student_number || "")
                        .localeCompare(String(second.full_name || second.student_number || ""), "fr")
                )
                .forEach(([id, student]) => {
                    const name = student.full_name || "Étudiant";
                    const label = student.student_number
                        ? `${name} · ${student.student_number}`
                        : name;
                    studentFilter.appendChild(new Option(label, id));
                });
            if (studentsById.has(selectedStudent)) studentFilter.value = selectedStudent;
        }

        function render() {
            const formationId = formationFilter?.value || "";
            const studentId = studentFilter?.value || "";
            const selectedStatus = statusFilter?.value || "all";
            const filtered = responseItems.filter((item) => {
                if (formationId && String(item.lesson.formation_id) !== String(formationId)) return false;
                if (studentId && String(item.progress.student_id) !== String(studentId)) return false;
                if (selectedStatus === "to-review" && !["submitted", "pending_correction"].includes(item.progress.status)) return false;
                if (selectedStatus !== "all" && selectedStatus !== "to-review" && item.progress.status !== selectedStatus) return false;
                return true;
            });

            if (!filtered.length) {
                list.innerHTML = '<div class="formation-answer-empty-state">Aucune réponse ne correspond à ces filtres.</div>';
                return;
            }
            list.innerHTML = filtered.map(renderResponse).join("");
        }

        async function loadResponses() {
            if (!client) throw new Error("Connexion Supabase indisponible.");
            setFeedback("Chargement des réponses…", false);

            const { data: authData, error: authError } = await client.auth.getUser();
            if (authError) throw authError;
            if (!authData?.user) throw new Error("Reconnectez-vous pour consulter les réponses.");

            const { data: profile, error: profileError } = await client.from("profiles")
                .select("role, status")
                .eq("id", authData.user.id)
                .maybeSingle();
            if (profileError) throw profileError;
            const allowedRoles = requiredRole === "teacher-or-admin"
                ? ["admin", "teacher"]
                : [requiredRole];
            if (!profile || !allowedRoles.includes(profile.role) || profile.status !== "Actif") {
                throw new Error("Un compte actif autorisé est nécessaire pour consulter les réponses.");
            }
            const role = profile.role;
            const dashboardLink = document.getElementById("responseDashboardLink");
            if (dashboardLink) {
                dashboardLink.href = role === "teacher" ? "dashboard_professeur.html" : "dashboard_admin.html";
                document.getElementById("responseBackLabel").textContent = role === "teacher"
                    ? " Retour à l’espace professeur"
                    : " Retour au dashboard administrateur";
            }

            let formations = [];
            if (role === "teacher") {
                const { data: courses, error: coursesError } = await client.from("cours")
                    .select("formation_id, title")
                    .eq("professor_id", authData.user.id)
                    .not("formation_id", "is", null);
                if (coursesError) throw coursesError;
                const formationIds = [...new Set((courses || [])
                    .map((course) => String(course.formation_id || ""))
                    .filter(Boolean))];
                if (formationIds.length) {
                    const { data, error } = await client.from("formations")
                        .select("id, title")
                        .in("id", formationIds)
                        .order("title", { ascending: true });
                    if (error) throw error;
                    formations = data || [];
                }
            } else if (role === "admin") {
                const { data, error } = await client.from("formations")
                    .select("id, title")
                    .order("title", { ascending: true });
                if (error) throw error;
                formations = data || [];
            } else {
                throw new Error("Ce compte ne peut pas consulter les réponses aux exercices.");
            }

            const formationIds = formations.map((formation) => String(formation.id));
            if (formationFilter) {
                const selectedFormation = formationFilter.value;
                formationFilter.replaceChildren(new Option(
                    role === "teacher" ? "Toutes mes formations" : "Toutes les formations",
                    ""
                ));
                formations.forEach((formation) => formationFilter.appendChild(
                    new Option(formation.title, formation.id)
                ));
                if (formations.some((formation) => String(formation.id) === selectedFormation)) {
                    formationFilter.value = selectedFormation;
                }
            }

            if (!formationIds.length) {
                responseItems = [];
                updateStudentFilter();
                render();
                setFeedback("Aucune formation associée à ce compte professeur.", false);
                return;
            }

            let lessonsQuery = client.from("formation_lessons")
                .select("id, formation_id, title, position");
            if (role === "teacher") lessonsQuery = lessonsQuery.in("formation_id", formationIds);
            lessonsQuery = lessonsQuery.order("position", { ascending: true });
            const { data: lessons, error: lessonsError } = await lessonsQuery;
            if (lessonsError) throw lessonsError;

            const lessonIds = (lessons || []).map((lesson) => String(lesson.id));
            if (!lessonIds.length) {
                responseItems = [];
                updateStudentFilter();
                render();
                setFeedback("Aucune étape avec exercice n’a été créée pour ces formations.", false);
                return;
            }

            const [progressResult, questionsResult] = await Promise.all([
                client.from("formation_lesson_progress")
                    .select("student_id, lesson_id, answers, status, correction, submitted_at, score_correct, score_total")
                    .in("lesson_id", lessonIds)
                    .order("submitted_at", { ascending: false }),
                client.from("formation_lesson_questions")
                    .select("id, lesson_id, prompt, question_type, position")
                    .in("lesson_id", lessonIds)
                    .order("position", { ascending: true })
            ]);
            if (progressResult.error) throw progressResult.error;
            if (questionsResult.error) throw questionsResult.error;

            const progressRows = progressResult.data || [];
            const studentIds = [...new Set(progressRows.map((progress) => String(progress.student_id)))];
            let studentsById = new Map();
            if (studentIds.length) {
                const { data: students, error: studentsError } = await client.from("profiles")
                    .select("id, full_name, student_number")
                    .in("id", studentIds);
                if (studentsError) throw studentsError;
                studentsById = new Map((students || []).map((student) => [String(student.id), student]));
            }

            const questionsByLesson = new Map();
            (questionsResult.data || []).forEach((question) => {
                const key = String(question.lesson_id);
                if (!questionsByLesson.has(key)) questionsByLesson.set(key, []);
                questionsByLesson.get(key).push(question);
            });
            const formationsById = new Map(formations.map((formation) => [String(formation.id), formation]));
            const lessonsById = new Map((lessons || []).map((lesson) => [String(lesson.id), lesson]));
            const lessonsByFormation = new Map();
            (lessons || []).forEach((lesson) => {
                const key = String(lesson.formation_id);
                if (!lessonsByFormation.has(key)) lessonsByFormation.set(key, []);
                lessonsByFormation.get(key).push(lesson);
            });

            responseItems = progressRows
                .filter((progress) => lessonsById.has(String(progress.lesson_id)) && studentsById.has(String(progress.student_id)))
                .map((progress) => {
                    const lesson = lessonsById.get(String(progress.lesson_id));
                    const questions = questionsByLesson.get(String(lesson.id)) || [];
                    if (!questions.some((question) => hasSubmittedAnswer(progress.answers, question.id))) return null;
                    return {
                        progress,
                        lesson,
                        formationTitle: formationsById.get(String(lesson.formation_id))?.title || "Formation",
                        formationLessons: lessonsByFormation.get(String(lesson.formation_id)) || [],
                        student: studentsById.get(String(progress.student_id)),
                        questions
                    };
                })
                .filter(Boolean);
            updateStudentFilter();
            render();
            const pendingCount = responseItems.filter((item) => ["submitted", "pending_correction"].includes(item.progress.status)).length;
            setFeedback(`${responseItems.length} réponse(s) chargée(s) · ${pendingCount} à corriger.`, false);
        }

        refreshButton?.addEventListener("click", async () => {
            refreshButton.disabled = true;
            try {
                await loadResponses();
            } catch (error) {
                console.error("Chargement des réponses aux exercices impossible :", error);
                setFeedback(error.message || "Impossible de charger les réponses.", true);
            } finally {
                refreshButton.disabled = false;
            }
        });
        formationFilter?.addEventListener("change", () => {
            updateStudentFilter();
            render();
        });
        studentFilter?.addEventListener("change", render);
        statusFilter?.addEventListener("change", render);

        panel.addEventListener("click", async (event) => {
            const fileButton = event.target.closest("[data-submission-file]");
            if (fileButton) {
                fileButton.disabled = true;
                try {
                    const { data, error } = await client.storage.from(STORAGE_BUCKET).createSignedUrl(
                        fileButton.dataset.filePath,
                        3600,
                        { download: fileButton.dataset.fileName || true }
                    );
                    if (error) throw error;
                    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
                } catch (error) {
                    console.error("Ouverture du fichier étudiant impossible :", error);
                    setFeedback(error.message || "Impossible d’ouvrir le fichier joint.", true);
                } finally {
                    fileButton.disabled = false;
                }
                return;
            }

            const levelButton = event.target.closest("[data-set-student-level]");
            if (!levelButton) return;
            const controls = levelButton.closest("[data-formation-level-control]");
            const levelSelect = controls.querySelector("[data-formation-level-select]");
            const levelFeedback = controls.querySelector("[data-formation-level-feedback]");
            const lessonId = levelSelect.value;
            const lessonTitle = levelSelect.selectedOptions[0]?.textContent.trim() || "l’étape choisie";
            levelButton.disabled = true;
            levelFeedback.textContent = "Mise à jour de la progression…";
            try {
                const { error } = await client.rpc("admin_set_formation_student_level", {
                    p_student_id: levelButton.dataset.studentId,
                    p_lesson_id: lessonId
                });
                if (error) throw error;
                await loadResponses();
                setFeedback(`Progression définie à « ${lessonTitle} ».`, false);
            } catch (error) {
                console.error("Mise à jour de la progression impossible :", error);
                levelFeedback.textContent = error.message || "Impossible de définir cette étape.";
                levelFeedback.classList.add("is-error");
                levelButton.disabled = false;
            }
        });

        panel.addEventListener("submit", async (event) => {
            const form = event.target.closest(".formation-answer-review");
            if (!form) return;
            event.preventDefault();
            const button = event.submitter;
            const formFeedback = form.querySelector(".formation-answer-form-feedback");
            const formData = new FormData(form);
            const decision = button?.value;
            if (decision !== "true" && decision !== "false") {
                formFeedback.textContent = "Choisissez une action de correction.";
                return;
            }

            button.disabled = true;
            formFeedback.textContent = decision === "true"
                ? "Validation de l’étape…"
                : "Enregistrement de la demande de reprise…";
            try {
                const { error } = await client.rpc("grade_formation_lesson_progress", {
                    p_student_id: form.dataset.studentId,
                    p_lesson_id: form.dataset.lessonId,
                    p_passed: decision === "true",
                    p_correction: String(formData.get("correction") || "").trim() || null
                });
                if (error) throw error;
                await loadResponses();
                setFeedback(decision === "true"
                    ? "Étape validée et suivante débloquée pour l’étudiant."
                    : "La reprise a été demandée à l’étudiant.", false);
            } catch (error) {
                console.error("Correction de la réponse étudiante impossible :", error);
                formFeedback.textContent = error.message || "Impossible d’enregistrer la correction.";
                formFeedback.classList.add("is-error");
                button.disabled = false;
            }
        });

        loadResponses().catch((error) => {
            console.error("Chargement des réponses aux exercices impossible :", error);
            setFeedback(error.message || "Impossible de charger les réponses.", true);
            if (list) list.innerHTML = '<div class="formation-answer-empty-state is-error">Les réponses ne sont pas disponibles pour le moment.</div>';
        });
    }

    document.addEventListener("DOMContentLoaded", init);
})();
