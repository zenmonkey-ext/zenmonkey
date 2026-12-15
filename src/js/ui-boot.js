(() => {
    try {
        const raw = localStorage.getItem("zenmonkey:uiBoot");
        if (!raw) return;
        const { theme, palette } = JSON.parse(raw);
        const root = document.documentElement;
        if (theme === "light" || theme === "dark") {
            root.dataset.theme = theme;
            root.style.colorScheme = theme;
        }
        if (typeof palette === "string" && palette && palette !== "moss") {
            root.dataset.palette = palette;
        }
    } catch {
        // Ignore storage or JSON parse errors during early boot.
    }
})();
