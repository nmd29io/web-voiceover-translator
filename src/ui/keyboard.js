    // Register at document-start, before player hotkeys. Keep native editing defaults.
    function settingsKeyboardTarget(event, settingsRoot) {
        if (!settingsRoot) return null;
        const path = typeof event.composedPath === 'function' ? event.composedPath() : [event.target];
        const inside = path.includes(settingsRoot) || path.includes(settingsRoot.host) || settingsRoot.contains?.(event.target);
        if (!inside) return null;
        const editable = element => element?.nodeType === 1 && (
            /^(INPUT|TEXTAREA|SELECT)$/.test(element.tagName) || element.isContentEditable
        );
        return path.find(editable) || (editable(settingsRoot.activeElement) ? settingsRoot.activeElement : null);
    }
    function isolateSettingsKeyboard(event) {
        if (!settingsKeyboardTarget(event, root)) return;
        // Do not preventDefault: typing, IME, clipboard, arrows and Tab stay native.
        // Capture on window also shields against document/player capture listeners.
        event.stopImmediatePropagation();
    }
    for (const type of ['keydown', 'keyup', 'keypress']) {
        window.addEventListener(type, isolateSettingsKeyboard, true);
    }
