(() => {
    const section = document.querySelector(".students-section");
    const video = section?.querySelector(".students-video");

    if (!section || !video || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        return;
    }

    let updateScheduled = false;

    const updateVideoFrame = () => {
        updateScheduled = false;

        if (video.readyState < HTMLMediaElement.HAVE_METADATA || !Number.isFinite(video.duration) || video.duration <= 0) {
            return;
        }

        const bounds = section.getBoundingClientRect();
        const scrollDistance = window.innerHeight + bounds.height;
        const progress = Math.min(1, Math.max(0, (window.innerHeight - bounds.top) / scrollDistance));
        const targetTime = progress * video.duration;

        if (progress === 0 && video.currentTime <= 0.03) {
            return;
        }

        if (Math.abs(video.currentTime - targetTime) > 0.03) {
            video.currentTime = targetTime;
        }
    };

    const scheduleVideoUpdate = () => {
        if (updateScheduled) {
            return;
        }

        updateScheduled = true;
        window.requestAnimationFrame(updateVideoFrame);
    };

    video.pause();
    video.addEventListener("loadedmetadata", scheduleVideoUpdate, { once: true });
    video.addEventListener("error", () => {
        console.error("Impossible de charger la vidéo d’animation IP Center Mali.", video.error);
    });
    window.addEventListener("scroll", scheduleVideoUpdate, { passive: true });
    window.addEventListener("resize", scheduleVideoUpdate);
    scheduleVideoUpdate();
})();
