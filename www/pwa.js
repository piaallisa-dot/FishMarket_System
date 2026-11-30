/* =====================================================
   FISHMARKET CONNECT — INSTALL AS AN APP (PWA)
   Used by index.html and admin.html
===================================================== */

(function () {
    const isStandalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        window.navigator.standalone === true;

    const isIOS =
        /iphone|ipad|ipod/i.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

    let installPrompt = null;

    function setInstallButtons(visible) {
        document.querySelectorAll("[data-install-app]").forEach(button => {
            button.classList.toggle("hidden", !visible);
        });
    }

    // 1) Register the service worker (needs https or localhost)
    if ("serviceWorker" in navigator && (location.protocol === "https:" || ["localhost", "127.0.0.1"].includes(location.hostname))) {
        window.addEventListener("load", () => {
            navigator.serviceWorker.register("service-worker.js").catch(error => {
                console.warn("Service worker not registered:", error);
            });
        });
    }

    // 2) Android / Windows / Mac (Chrome, Edge): show our own Install button
    window.addEventListener("beforeinstallprompt", event => {
        event.preventDefault();
        installPrompt = event;
        setInstallButtons(true);
    });

    window.addEventListener("appinstalled", () => {
        installPrompt = null;
        setInstallButtons(false);
    });

    // 3) iPhone / iPad: Safari has no install popup, so show instructions
    if (isIOS && !isStandalone) {
        document.addEventListener("DOMContentLoaded", () => setInstallButtons(true));
    }

    document.addEventListener("click", async event => {
        const button = event.target.closest("[data-install-app]");
        if (!button) return;

        if (installPrompt) {
            installPrompt.prompt();
            await installPrompt.userChoice;
            installPrompt = null;
            setInstallButtons(false);
            return;
        }

        if (isIOS) {
            alert(
                "To install FishMarket Connect on your iPhone/iPad:\n\n" +
                "1. Open this page in Safari\n" +
                "2. Tap the Share button (square with an arrow)\n" +
                "3. Tap \"Add to Home Screen\""
            );
        }
    });
})();
