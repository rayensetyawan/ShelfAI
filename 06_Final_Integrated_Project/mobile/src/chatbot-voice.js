/* Voice input for the ShelfAI assistant, with the browser's own speech recognition (Web Speech API). No library, no key.
 *
 *    ShelfAIVoice.supported                               -> false where the browser has none: the chat then leaves out the microphone
 *    ShelfAIVoice.listen({ lang, onText, onDone, onFail }) -> { stop, abort }
 *
 * One call listens for one sentence and ends with exactly one of these, or with none after abort():
 *    onDone(text)   what was said
 *    onFail(why)    "denied", "silent", "network", "nomic" or "failed"
 * onText(text) runs on every partial result. stop() keeps what was heard so far, abort() throws it away.
 * Some browsers send the sound to their own speech service; the page itself never sees it.
 */
(() => {
  "use strict";

  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const WHY = { "not-allowed": "denied", "service-not-allowed": "denied", "no-speech": "silent", network: "network", "audio-capture": "nomic" };

  function listen({ lang, onText, onDone, onFail }) {
    let over = false;
    let heard = "";
    const finish = (report, value) => {
      if (over) return;
      over = true;
      report?.(value);
    };

    const recognition = new Recognition();
    recognition.lang = lang === "zh" ? "zh-CN" : "en-US";
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = ({ results }) => {
      if (over) return;
      const all = Array.from(results);
      heard = all.map((result) => result[0].transcript).join("").trim();
      onText(heard);
      if (heard && all.every((result) => result.isFinal)) {
        finish(onDone, heard);
        recognition.stop();
      }
    };
    recognition.onerror = ({ error }) => finish(onFail, WHY[error] || "failed");
    // Ended without a final result: use what there is, or say that nothing was heard.
    recognition.onend = () => (heard ? finish(onDone, heard) : finish(onFail, "silent"));
    try {
      recognition.start();
    } catch {
      setTimeout(() => finish(onFail, "failed"));
    }

    return {
      stop() {
        if (heard) finish(onDone, heard);
        else finish();
        try { recognition.stop(); } catch { /* it had not started */ }
      },
      abort() {
        finish();
        try { recognition.abort(); } catch { /* it had not started */ }
      },
    };
  }

  window.ShelfAIVoice = { supported: Boolean(Recognition), listen };
})();
