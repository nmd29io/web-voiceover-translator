    // One text policy for speech, cached audio and captions. No network or cache writes.
    function getTranslatedText(c){return c&&translationNeeded()?translations.get(translationKey(c)):null;}
    function getSpeechText(c){return c?(translationNeeded()?translations.get(translationKey(c)):c.text):null;}
