"use strict";

(function () {
    function safeFilename(value) {
        return String(value || "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[^a-zA-Z0-9-_]+/g, "_")
            .replace(/^_+|_+$/g, "");
    }

    window.downloadFormationCertificatePdf = async function (certificate) {
        const PDFLib = window.PDFLib;
        if (typeof window.qrcode !== "function") throw new Error("Le code QR est indisponible. Rechargez la page.");
        if (!PDFLib) throw new Error("Le générateur PDF est indisponible. Rechargez la page.");
        if (!certificate || !certificate.certificate_number || !certificate.student_number) {
            throw new Error("Les informations de l’attestation sont incomplètes.");
        }
        const issuedAt = new Date(certificate.issued_at);
        const issueDate = Number.isNaN(issuedAt.getTime())
            ? new Date().toLocaleDateString("fr-FR")
            : issuedAt.toLocaleDateString("fr-FR", {
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
                timeZone: "Africa/Bamako"
            });
        const studentName = String(certificate.student_name || "").trim();
        const formationTitle = String(certificate.formation_title || "").trim();
        if (!studentName || !formationTitle) {
            throw new Error("Le nom de l’apprenant et le module sont obligatoires pour générer l’attestation.");
        }

        const response = await fetch("assets/certificates/karamoko-plan.pdf");
        if (!response.ok) throw new Error("Le plan d’attestation est introuvable.");
        const templateBytes = await response.arrayBuffer();
        const pdf = await PDFLib.PDFDocument.load(templateBytes);
        const page = pdf.getPages()[0];
        const { height } = page.getSize();
        const helveticaBold = await pdf.embedFont(PDFLib.StandardFonts.HelveticaBold);
        const helvetica = await pdf.embedFont(PDFLib.StandardFonts.Helvetica);

        const white = PDFLib.rgb(1, 1, 1);
        const orange = PDFLib.rgb(1, 0.42, 0.05);
        const green = PDFLib.rgb(0.05, 0.48, 0.16);
        const black = PDFLib.rgb(0.08, 0.08, 0.08);

        page.drawRectangle({ x: 250, y: height - 259, width: 350, height: 31, color: white });
        page.drawRectangle({ x: 278, y: height - 318, width: 288, height: 25, color: white });
        page.drawRectangle({ x: 350, y: height - 335, width: 145, height: 20, color: white });
        page.drawRectangle({ x: 560, y: height - 380, width: 180, height: 18, color: white });

        function centeredText(text, font, size, y, color) {
            let fittedSize = size;
            let textWidth = font.widthOfTextAtSize(text, fittedSize);
            while (textWidth > 520 && fittedSize > 10) {
                fittedSize -= 1;
                textWidth = font.widthOfTextAtSize(text, fittedSize);
            }
            page.drawText(text, {
                x: (842 - textWidth) / 2,
                y,
                size: fittedSize,
                font,
                color
            });
        }

        centeredText(`M.  ${studentName.toUpperCase()}`, helveticaBold, 22, height - 254, orange);
        centeredText(`« ${formationTitle} »`, helveticaBold, 16, height - 311, green);

        page.drawText(`Fait à Bamako, le ${issueDate}`, {
            x: 568,
            y: height - 378,
            size: 10,
            font: helveticaBold,
            color: black
        });
        page.drawText(`N° apprenant : ${certificate.student_number}`, {
            x: 24,
            y: 100,
            size: 8,
            font: helvetica,
            color: PDFLib.rgb(0.04, 0.17, 0.35)
        });
        page.drawText(`N° d’attestation : ${certificate.certificate_number}`, {
            x: 24,
            y: 84,
            size: 8,
            font: helvetica,
            color: PDFLib.rgb(0.04, 0.17, 0.35)
        });

        const verificationUrl = new URL("verification-attestation.html", window.location.origin);
        verificationUrl.searchParams.set("numero", certificate.certificate_number);
        const qr = window.qrcode(0, "H");
        qr.addData(verificationUrl.toString());
        qr.make();
        const qrSize = 56;
        const qrX = 32;
        const qrY = 124;
        const moduleCount = qr.getModuleCount();
        const moduleSize = qrSize / moduleCount;
        page.drawRectangle({ x: qrX, y: qrY, width: qrSize, height: qrSize, color: PDFLib.rgb(1, 1, 1) });
        for (let row = 0; row < moduleCount; row += 1) {
            for (let column = 0; column < moduleCount; column += 1) {
                if (!qr.isDark(row, column)) continue;
                page.drawRectangle({
                    x: qrX + column * moduleSize,
                    y: qrY + qrSize - (row + 1) * moduleSize,
                    width: moduleSize + 0.05,
                    height: moduleSize + 0.05,
                    color: PDFLib.rgb(0.03, 0.17, 0.33)
                });
            }
        }
        page.drawText("Verifier cette attestation", { x: 32, y: 116, size: 7, font: helvetica, color: PDFLib.rgb(0.04, 0.17, 0.35) });

        const pdfBytes = await pdf.save();
        const blob = new Blob([pdfBytes], { type: "application/pdf" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        const filename = `Attestation_${safeFilename(studentName)}_${safeFilename(formationTitle)}.pdf`;
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        return filename;
    };
})();


