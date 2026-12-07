import { directions, generateWordoku } from "./wordoku.js";
import { hiddenWordSuggestions, sourceWords } from "./source-words.js";

const $ = (id) => document.getElementById(id);
const sourceInput = $("source");
const sourcePicker = $("source-picker");
const sourceOptions = $("source-words");
const wordsInput = $("words");
const suggestionSelect = $("hidden-suggestion");
const languageSelect = $("language");
let language = "en";
const dictionaries = {
  en: { sources: sourceWords, suggestions: hiddenWordSuggestions },
};
const loadDictionary = {
  ru: async () => {
    const { russianSourceWords, russianHiddenWordSuggestions } = await import("./russian-words.js");
    return { sources: russianSourceWords, suggestions: russianHiddenWordSuggestions };
  },
  cs: () => import("./czech-words.js"),
};
const examples = {
  en: { source: sourceInput.value, words: wordsInput.value },
  ru: { source: "БУХГАЛТЕР", words: "БЕЛУГА, ГУЛ" },
  cs: { source: "CESTOVÁNÍ", words: "VÍNO, SEN" },
};
const drafts = { ...examples };

function selectSourceWord(word) {
  sourceInput.value = word;
  sourceOptions.hidden = true;
  updateHiddenSuggestions();
}

$("random-source").addEventListener("click", () => {
  const { sources: sourceWords } = dictionaries[language];
  const currentIndex = sourceWords.indexOf(sourceInput.value.trim().normalize("NFC").toUpperCase());
  const count = sourceWords.length - Number(currentIndex !== -1);
  let index = Math.floor(Math.random() * count);
  if (currentIndex !== -1 && index >= currentIndex) index++;
  selectSourceWord(sourceWords[index]);
});

function showSourceOptions() {
  const query = sourceInput.value.trim().normalize("NFC").toUpperCase();
  const matches = dictionaries[language].sources
    .filter((word) => word.startsWith(query)).slice(0, 40);
  const options = document.createDocumentFragment();
  for (const word of matches) {
    const option = document.createElement("button");
    option.type = "button";
    option.textContent = word;
    option.addEventListener("click", () => {
      sourceInput.focus();
      selectSourceWord(word);
    });
    options.append(option);
  }
  sourceOptions.replaceChildren(options);
  sourceOptions.hidden = matches.length === 0;
}

sourceInput.addEventListener("focus", showSourceOptions);
sourcePicker.addEventListener("focusout", (event) => {
  if (!sourcePicker.contains(event.relatedTarget)) sourceOptions.hidden = true;
});
sourcePicker.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    sourceInput.focus();
    sourceOptions.hidden = true;
    return;
  }
  if (event.key === "ArrowDown" && sourceOptions.hidden) showSourceOptions();
  if (sourceOptions.hidden) return;

  const options = Array.from(sourceOptions.children);
  const index = options.indexOf(document.activeElement);
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    const next = event.key === "ArrowDown" ? index + 1 : index - 1;
    const target = options[next] ?? sourceInput;
    event.preventDefault();
    target.focus();
  }
});

function updateHiddenSuggestions() {
  const suggestions = dictionaries[language].suggestions(sourceInput.value);
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = suggestions.length
    ? "Choose a word"
    : "No suggestions";
  const options = document.createDocumentFragment();
  for (const word of suggestions) {
    const option = document.createElement("option");
    option.value = word;
    option.textContent = word;
    options.append(option);
  }
  suggestionSelect.replaceChildren(placeholder, options);
  suggestionSelect.disabled = suggestions.length === 0;
}

sourceInput.addEventListener("input", () => {
  showSourceOptions();
  updateHiddenSuggestions();
});
suggestionSelect.addEventListener("change", () => {
  const word = suggestionSelect.value;
  suggestionSelect.value = "";
  if (!word) return;

  const source = sourceInput.value.trim().normalize("NFC").toUpperCase();
  const existing = wordsInput.value.trim();
  const entries = existing
    .normalize("NFC")
    .toUpperCase()
    .split(/[, ;\n]+/)
    .filter(Boolean);
  // Drop the example words when they no longer fit the selected source.
  if (
    existing === wordsInput.defaultValue &&
    entries.some((entry) =>
      [...entry].some((letter) => !source.includes(letter)),
    )
  ) {
    wordsInput.value = word;
  } else if (!entries.includes(word)) {
    wordsInput.value = existing ? `${existing}, ${word}` : word;
  }
});
updateHiddenSuggestions();

let current = null,
  showSolution = false;

languageSelect.addEventListener("change", async () => {
  const selected = languageSelect.value;
  if (!dictionaries[selected]) {
    languageSelect.disabled = true;
    try {
      dictionaries[selected] = await loadDictionary[selected]();
    } catch {
      languageSelect.value = language;
      $("err").textContent = "Could not load word suggestions for that language. Try again.";
      return;
    } finally {
      languageSelect.disabled = false;
    }
  }

  drafts[language] = { source: sourceInput.value, words: wordsInput.value };
  language = selected;
  sourceInput.lang = wordsInput.lang = suggestionSelect.lang = language;
  sourceInput.value = drafts[language].source;
  wordsInput.defaultValue = examples[language].words;
  wordsInput.value = drafts[language].words;
  sourceOptions.hidden = true;
  updateHiddenSuggestions();
  current = null;
  showSolution = false;
  $("out").replaceChildren();
  $("err").textContent = "";
  $("info").textContent = "";
  $("toggle").disabled = true;
  $("toggle").textContent = "Show solution";
});

function render() {
  if (!current) return;
  const text = showSolution ? current.solution : current.puzzle;
  const hits = new Set();
  if (showSolution) {
    // highlight cells of the placed words
    for (const p of current.places) {
      const [dr, dc] = directions[p.dir];
      for (let k = 0; k < p.word.length; k++)
        hits.add((p.r + dr * k) * 9 + p.c + dc * k);
    }
  }
  const table = document.createElement("table");
  for (let r = 0; r < 9; r++) {
    const row = table.insertRow();
    for (let c = 0; c < 9; c++) {
      const index = r * 9 + c;
      const cell = row.insertCell();
      if (hits.has(index)) cell.className = "hit";
      cell.textContent = text[index] === "." ? "" : text[index];
    }
  }
  $("out").replaceChildren(table);
  $("toggle").textContent = showSolution ? "Show puzzle" : "Show solution";
}

$("go").onclick = () => {
  $("err").textContent = "";
  try {
    current = generateWordoku(
      sourceInput.value,
      wordsInput.value,
      +$("clues").value,
      Array.from($("word-directions").querySelectorAll("input:checked"), (input) => input.value),
    );
    showSolution = false;
    $("info").textContent = current.places
      .map((p) => `${p.word}: row ${p.r + 1}, col ${p.c + 1}, ${p.dir}`)
      .join("\n");
    $("toggle").disabled = false;
    render();
  } catch (e) {
    $("err").textContent = e.message ?? String(e);
  }
};
$("toggle").onclick = () => {
  showSolution = !showSolution;
  render();
};
