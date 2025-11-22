document.getElementById("summarize").addEventListener("click", () => {
  const resultDiv = document.getElementById("result");
  const summaryType = document.getElementById("summary-type").value;

  resultDiv.innerHTML = "<div class='loader'></div>";

  //getting user's gemini API key
  chrome.storage.sync.get(["geminiApiKey"], ({ geminiApiKey }) => {
    if (!geminiApiKey) {
      resultDiv.textContent = "No api key set. Click the gear icon to add one";
      return;
    }

    //asking content.js for page text
    chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
      if (!tab) {
        resultDiv.textContent = "Error: No active tab found!";
        return;
      }

      chrome.tabs.sendMessage(
        tab.id,
        { type: "GET_ARTICLE_TEXT" },
        async (response) => {
          if (chrome.runtime.lastError) {
            resultDiv.textContent =
              "Error: Content script not loaded. Refresh the page and try again.";
            console.error("Runtime error:", chrome.runtime.lastError);
            return;
          }

          if (!response || !response.text) {
            resultDiv.textContent = "No article text found!";
            return;
          }

          try {
            //send text to gemini
            const summary = await getGeminiSummary(
              response.text,
              summaryType,
              geminiApiKey
            );

            //display result to user
            resultDiv.textContent = summary;
          } catch (error) {
            resultDiv.textContent = "Gemini error: " + error.message;
          }
        }
      );
    });
  });
});

async function getGeminiSummary(rawText, type, apiKey) {
  const MAX = 20000;
  const text = rawText.length > MAX ? rawText.slice(0, MAX) + "..." : rawText;

  const promptMap = {
    brief: `Provide a brief summary of the following article in 2-3 sentences:\n\n${text}`,
    detailed: `Provide a detailed summary of the following article, covering all main points and key details:\n\n${text}`,
    bullets: `Summarize the following article in 5-7 key points starting with bullet symbol\n\n${text}`,
  };

  const prompt = promptMap[type] || promptMap.brief;

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.2 },
      }),
    }
  );

  if (!res.ok) {
    const { error } = await res.json();
    throw new Error(error?.message) || "Request failed!";
  }

  const data = await res.json();

  return data.candidates?.[0]?.content?.parts?.[0]?.text ?? "No summary";
}
