export const directions = {
  "→": [0, 1],
  "←": [0, -1],
  "↓": [1, 0],
  "↑": [-1, 0],
  "↘": [1, 1],
  "↗": [-1, 1],
  "↙": [1, -1],
  "↖": [-1, -1],
};

const defaultDirections = ["→", "↓", "↘", "↗"];
const cellRows = Uint8Array.from({ length: 81 }, (_, i) => Math.floor(i / 9));
const cellCols = Uint8Array.from({ length: 81 }, (_, i) => i % 9);
const cellBoxes = Uint8Array.from(
  { length: 81 },
  (_, i) => Math.floor(i / 27) * 3 + Math.floor(cellCols[i] / 3),
);
const bitCounts = new Uint8Array(512);
for (let mask = 1; mask < bitCounts.length; mask++)
  bitCounts[mask] = bitCounts[mask >> 1] + (mask & 1);

function randomInt(max) {
  return Math.floor(Math.random() * max);
}

function shuffle(values) {
  for (let i = values.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [values[i], values[j]] = [values[j], values[i]];
  }
  return values;
}

function canPlace(grid, index, value) {
  const r = cellRows[index];
  const c = cellCols[index];
  for (let i = 0; i < 9; i++)
    if (grid[r * 9 + i] === value || grid[i * 9 + c] === value) return false;

  const boxStart = (r - (r % 3)) * 9 + c - (c % 3);
  for (let dr = 0; dr < 3; dr++)
    for (let dc = 0; dc < 3; dc++)
      if (grid[boxStart + dr * 9 + dc] === value) return false;
  return true;
}

function tryPlace(grid, values, word, wordCells, allowedDirections) {
  for (let attempt = 0; attempt < 300; attempt++) {
    const dir = allowedDirections[randomInt(allowedDirections.length)];
    const [dr, dc] = directions[dir];
    const r = randomInt(9);
    const c = randomInt(9);
    const endRow = r + dr * (values.length - 1);
    const endCol = c + dc * (values.length - 1);
    if (endRow < 0 || endRow > 8 || endCol < 0 || endCol > 8) continue;

    const cells = [];
    const added = [];
    for (let k = 0; k < values.length; k++) {
      const index = (r + dr * k) * 9 + c + dc * k;
      const value = values[k];
      if (grid[index] !== value) {
        if (grid[index] || !canPlace(grid, index, value)) break;
        grid[index] = value;
        added.push(index);
      }
      cells.push(index);
    }
    if (cells.length === values.length) {
      for (const index of cells) wordCells.add(index);
      return { word, r, c, dir };
    }
    for (const index of added) grid[index] = 0;
  }
  return null;
}

function solve(grid, limit, randomize, budget) {
  const current = grid.slice();
  const rows = new Uint16Array(9);
  const cols = new Uint16Array(9);
  const boxes = new Uint16Array(9);
  for (let i = 0; i < 81; i++) {
    if (!current[i]) continue;
    const bit = 1 << (current[i] - 1);
    rows[cellRows[i]] |= bit;
    cols[cellCols[i]] |= bit;
    boxes[cellBoxes[i]] |= bit;
  }

  let nodes = 0;
  let found = 0;
  let solution = null;

  function search() {
    if (++nodes > budget) return true;

    let best = -1;
    let bestMask = 0;
    let bestCount = 10;
    for (let i = 0; i < 81; i++) {
      if (current[i]) continue;
      const mask =
        ~(rows[cellRows[i]] | cols[cellCols[i]] | boxes[cellBoxes[i]]) & 0x1ff;
      const count = bitCounts[mask];
      if (count === 0) return false;
      if (count < bestCount) {
        best = i;
        bestMask = mask;
        bestCount = count;
      }
    }

    if (best === -1) {
      found++;
      if (randomize) solution = current.slice();
      return found >= limit;
    }

    const r = cellRows[best];
    const c = cellCols[best];
    const b = cellBoxes[best];
    while (bestMask) {
      let bit = bestMask & -bestMask;
      if (randomize) {
        let skip = randomInt(bitCounts[bestMask]);
        let remaining = bestMask;
        while (skip-- > 0) remaining &= remaining - 1;
        bit = remaining & -remaining;
      }
      bestMask ^= bit;
      current[best] = 32 - Math.clz32(bit);
      rows[r] |= bit;
      cols[c] |= bit;
      boxes[b] |= bit;
      if (search()) return true;
      rows[r] ^= bit;
      cols[c] ^= bit;
      boxes[b] ^= bit;
      current[best] = 0;
    }
    return false;
  }

  search();
  return { solution, found, aborted: nodes > budget };
}

function toText(grid, source) {
  return Array.from(grid, (value) => (value ? source[value - 1] : ".")).join(
    "",
  );
}

export function generateWordoku(
  source,
  words,
  clues = 30,
  allowedDirections = defaultDirections,
) {
  const selectedDirections = [...new Set(allowedDirections)].filter((dir) =>
    Object.hasOwn(directions, dir),
  );
  if (!selectedDirections.length) throw new Error("Select at least one word direction.");

  source = source.trim().normalize("NFC").toUpperCase();
  if (source.length !== 9 || new Set(source.split("")).size !== 9)
    throw new Error("Source word must have 9 different letters.");

  const hiddenWords = words
    .split(/[, ;\n]/)
    .map((word) => word.trim().normalize("NFC").toUpperCase())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  if (!hiddenWords.length) throw new Error("Give at least one word.");

  const allowsDiagonal = selectedDirections.some((dir) => {
    const [rowStep, columnStep] = directions[dir];
    return rowStep !== 0 && columnStep !== 0;
  });
  const encoded = hiddenWords.map((word) => {
    if (word.length > 9) throw new Error(`'${word}' is longer than 9 letters.`);
    if (!allowsDiagonal && new Set(word).size !== word.length) {
      throw new Error(
        `'${word}' has repeated letters. Choose a different word or enable a diagonal direction.`,
      );
    }
    return word.split("").map((letter) => {
      const index = source.indexOf(letter);
      if (index === -1)
        throw new Error(
          `'${word}' uses letter '${letter}' that is not in '${source}'.`,
        );
      return index + 1;
    });
  });
  const targetClues = Math.min(81, Math.max(17, Math.trunc(clues) || 0));

  for (let attempt = 0; attempt < 500; attempt++) {
    const grid = new Uint8Array(81);
    const wordCells = new Set();
    const places = [];
    for (let i = 0; i < hiddenWords.length; i++) {
      const place = tryPlace(grid, encoded[i], hiddenWords[i], wordCells, selectedDirections);
      if (!place) break;
      places.push(place);
    }
    if (places.length !== hiddenWords.length) continue;

    const { solution } = solve(grid, 1, true, 100_000);
    if (!solution) continue;

    const puzzle = solution.slice();
    let filled = 81;
    // Keep a removal only when the solver proves the puzzle still has one solution.
    for (const index of shuffle(Array.from({ length: 81 }, (_, i) => i))) {
      if (filled <= targetClues) break;
      puzzle[index] = 0;
      const { found, aborted } = solve(puzzle, 2, false, 50_000);
      if (found === 1 && !aborted) filled--;
      else puzzle[index] = solution[index];
    }

    return {
      puzzle: toText(puzzle, source),
      solution: toText(solution, source),
      places,
    };
  }
  throw new Error(
    "Could not fit the words into a valid grid. Try allowing more directions or using fewer words.",
  );
}
