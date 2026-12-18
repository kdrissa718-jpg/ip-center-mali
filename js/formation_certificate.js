"use strict";

(function () {
    function safeFilename(value) {
        return String(value || "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[^a-zA-Z0-9-_]+/g, "_")
            .replace(/^_+|_+$/g, "");
    }

    async function loadPng(path) {
        const response = await fetch(path);
        if (!response.ok) throw new Error(`Impossible de charger l’image ${path}.`);
        const blob = await response.blob();
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(new Error(`Impossible de lire l’image ${path}.`));
            reader.readAsDataURL(blob);
        });
    }

    function fitFontSize(pdf, text, maxWidth, startingSize) {
        let size = startingSize;
        pdf.setFontSize(size);
        while (pdf.getTextWidth(text) > maxWidth && size > 14) {
            size -= 1;
            pdf.setFontSize(size);
        }
        return size;
    }

    window.downloadFormationCertificatePdf = async function (certificate) {
        const JsPDF = window.jspdf && window.jspdf.jsPDF;
        if (!JsPDF) throw new Error("Le générateur PDF est indisponible. Rechargez la page.");
        if (!certificate || !certificate.certificate_number || !certificate.student_number) {
            throw new Error("Les informations de l’attestation sont incomplètes.");
        }

        const [logo, stamp, signature] = await Promise.all([
            loadPng("assets/certificates/logo.png"),
            loadPng("assets/certificates/cachet-crop.png"),
            loadPng("assets/certificates/signature.png")
        ]);
        const pdf = new JsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
        const pageWidth = pdf.internal.pageSize.getWidth();
        const pageHeight = pdf.internal.pageSize.getHeight();
        const center = pageWidth / 2;
        const issuedAt = new Date(certificate.issued_at);
        const issueDate = Number.isNaN(issuedAt.getTime())
            ? new Date().toLocaleDateString("fr-FR")
            : issuedAt.toLocaleDateString("fr-FR", {
                day: "numeric",
                month: "long",
                year: "numeric",
                timeZone: "Africa/Bamako"
            });
        const studentName = String(certificate.student_name || "Apprenant");
        const formationTitle = String(certificate.formation_title || "Formation");

        pdf.setFillColor(255, 253, 247);
        pdf.rect(0, 0, pageWidth, pageHeight, "F");
        pdf.setDrawColor(9, 43, 89);
        pdf.setLineWidth(1.2);
        pdf.roundedRect(8, 8, pageWidth - 16, pageHeight - 16, 3, 3, "S");
        pdf.setDrawColor(245, 158, 11);
        pdf.setLineWidth(0.45);
        pdf.roundedRect(11, 11, pageWidth - 22, pageHeight - 22, 2, 2, "S");

        pdf.addImage(logo, "PNG", 20, 17, 34, 34);
        pdf.setTextColor(9, 43, 89);
        pdf.setFont("times", "bold");
        pdf.setFontSize(23);
        pdf.text("ATTESTATION DE RÉUSSITE", center, 35, { align: "center" });
        pdf.setDrawColor(245, 158, 11);
        pdf.setLineWidth(0.8);
        pdf.line(85, 42, pageWidth - 85, 42);

        pdf.setFont("times", "normal");
        pdf.setFontSize(15);
        pdf.text("IP Center Mali certifie que", center, 57, { align: "center" });
        pdf.setFont("times", "bold");
        fitFontSize(pdf, studentName.toUpperCase(), pageWidth - 70, 25);
        pdf.text(studentName.toUpperCase(), center, 76, { align: "center" });

        pdf.setFont("times", "normal");
        pdf.setFontSize(14);
        pdf.text("a suivi et validé avec succès l’ensemble des étapes de la formation", center, 92, {
            align: "center"
        });
        pdf.setFont("times", "bold");
        fitFontSize(pdf, formationTitle, pageWidth - 60, 21);
        pdf.text(formationTitle, center, 108, { align: "center" });

        pdf.setFont("times", "normal");
        pdf.setFontSize(11);
        pdf.setTextColor(51, 65, 85);
        pdf.text(`Identifiant apprenant : ${certificate.student_number}`, center, 123, {
            align: "center"
        });
        pdf.text(`N° d’attestation : ${certificate.certificate_number}`, center, 130, {
            align: "center"
        });
        pdf.text(`Fait à Bamako, le ${issueDate}`, center, 141, { align: "center" });

        pdf.setTextColor(9, 43, 89);
        pdf.setFont("times", "italic");
        pdf.setFontSize(18);
        pdf.text("La Direction", 77, 153, { align: "center" });
        pdf.addImage(signature, "PNG", 52, 157, 50, 15);
        pdf.addImage(stamp, "PNG", 68, 174, 18, 18);
        pdf.setTextColor(100, 116, 139);
        pdf.setFont("times", "normal");
        pdf.setFontSize(8);
        pdf.text("Document délivré par IP Center Mali", center, pageHeight - 15, {
            align: "center"
        });

        const filename = `Attestation_${safeFilename(studentName)}_${safeFilename(formationTitle)}.pdf`;
        pdf.save(filename);
        return filename;
    };
})();
