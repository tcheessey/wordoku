import { directions, generateWordoku } from "./wordoku.js";

const $ = (id) => document.getElementById(id);
let current = null,
  showSolution = false;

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
      $("source").value,
      $("words").value,
      +$("clues").value,
      $("keep").checked,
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
