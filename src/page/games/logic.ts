import { ADULT_GAME_KEYS, DEFAULT_PREMIUM_GAMES, GAME_CONSTANTS, type AdultGameKey } from "../../shared/constants";

export type Cell = number | null;
export const SOLVED_PUZZLE: readonly Cell[] = [1, 2, 3, 4, 5, 6, 7, 8, null];

export function shufflePuzzle(random: () => number = Math.random, steps = GAME_CONSTANTS.puzzleShuffleSteps): Cell[] {
  return shufflePuzzleForSize(GAME_CONSTANTS.puzzleGrid, random, steps);
}

export function shufflePuzzleForSize(size: number, random: () => number = Math.random, steps = GAME_CONSTANTS.puzzleShuffleSteps): Cell[] {
  if (!Number.isInteger(size) || size < 2 || size > 5) throw new RangeError("puzzle size must be 2 to 5");
  const total = size * size; const board: Cell[] = [...Array.from({ length: total - 1 }, (_, index) => index + 1), null];
  let blank = total - 1;
  let previous = -1;
  for (let step = 0; step < steps; step += 1) {
    const neighbors = [blank - size, blank + size, ...(blank % size > 0 ? [blank - 1] : []), ...(blank % size < size - 1 ? [blank + 1] : [])]
      .filter((index) => index >= 0 && index < total && index !== previous);
    const next = neighbors[Math.floor(random() * neighbors.length)] ?? neighbors[0] ?? blank;
    [board[blank], board[next]] = [board[next] ?? null, board[blank] ?? null];
    previous = blank; blank = next;
  }
  return board;
}

export function isSolvablePuzzle(board: readonly Cell[], size: number = GAME_CONSTANTS.puzzleGrid): boolean {
  if (!Number.isInteger(size) || size < 2 || board.length !== size * size || board.filter((value) => value === null).length !== 1) return false;
  const values = board.filter((value): value is number => value !== null);
  if (new Set(values).size !== values.length || values.some((value) => value < 1 || value >= size * size)) return false;
  let inversions = 0;
  for (let left = 0; left < values.length; left += 1) for (let right = left + 1; right < values.length; right += 1) if ((values[left] ?? 0) > (values[right] ?? 0)) inversions += 1;
  if (size % 2 === 1) return inversions % 2 === 0;
  const blankRowFromBottom = size - Math.floor(board.indexOf(null) / size);
  return (inversions + blankRowFromBottom) % 2 === 1;
}

export function blockLineScore(count: number, level: number): number {
  return (GAME_CONSTANTS.blockLinePoints[count] ?? 0) * level;
}

export function blockProgress(totalLines: number): { level: number; speedMs: number } {
  const level = Math.floor(totalLines / GAME_CONSTANTS.blockLinesPerLevel) + 1;
  return { level, speedMs: Math.max(GAME_CONSTANTS.blockMinDropMs, GAME_CONSTANTS.blockInitialDropMs - (level - 1) * GAME_CONSTANTS.blockSpeedStepMs) };
}

export const BLOCK_SHAPES: readonly (readonly [number, number][])[] = [
  [[0, 0], [1, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [2, 0], [3, 0]],
  [[0, 0], [1, 0], [2, 0], [1, 1]], [[1, 0], [2, 0], [0, 1], [1, 1]],
  [[0, 0], [1, 0], [1, 1], [2, 1]], [[0, 0], [0, 1], [1, 1], [2, 1]], [[2, 0], [0, 1], [1, 1], [2, 1]],
];

export function rotateBlock(shape: readonly (readonly [number, number])[]): Array<[number, number]> {
  const rotated = shape.map(([x, y]) => [y, -x] as [number, number]);
  const minX = Math.min(...rotated.map(([x]) => x)); const minY = Math.min(...rotated.map(([, y]) => y));
  return rotated.map(([x, y]) => [x - minX, y - minY]);
}

export function blockFits(board: readonly (readonly (number | null)[])[], shape: readonly (readonly [number, number])[], x: number, y: number): boolean {
  return shape.every(([dx, dy]) => x + dx >= 0 && x + dx < GAME_CONSTANTS.blockColumns && y + dy < GAME_CONSTANTS.blockRows && (y + dy < 0 || board[y + dy]?.[x + dx] === null));
}
export function tryRotateBlock(board: readonly (readonly (number | null)[])[], shape: readonly (readonly [number, number])[], x: number, y: number): { shape: Array<[number, number]>; x: number } | null {
  const rotated = rotateBlock(shape);
  for (const offset of [0, -1, 1, -2, 2]) if (blockFits(board, rotated, x + offset, y)) return { shape: rotated, x: x + offset };
  return null;
}

export function waveEnemyCount(wave: number): number { return GAME_CONSTANTS.shooterEnemiesBase + GAME_CONSTANTS.shooterEnemiesPerWave * wave; }
export function snakeSpeed(food: number): number { return Math.min(GAME_CONSTANTS.snakeMaxMovesPerSecond, GAME_CONSTANTS.snakeMovesPerSecond + Math.floor(food / GAME_CONSTANTS.snakeSpeedEveryFood)); }
export function snakeCollides(next: { x: number; y: number }, body: readonly { x: number; y: number }[]): boolean {
  return next.x < 0 || next.x >= GAME_CONSTANTS.snakeGrid || next.y < 0 || next.y >= GAME_CONSTANTS.snakeGrid || body.slice(0, -1).some((part) => part.x === next.x && part.y === next.y);
}
export function premiumGames(input: unknown): AdultGameKey[] {
  if (!Array.isArray(input)) return [...DEFAULT_PREMIUM_GAMES];
  const valid = input.filter((key): key is AdultGameKey => typeof key === "string" && (ADULT_GAME_KEYS as readonly string[]).includes(key));
  const unique = [...new Set(valid)];
  return unique.length === 2 ? unique : [...DEFAULT_PREMIUM_GAMES];
}

export function nextTruthDare(deck: readonly string[], used: readonly number[], random: () => number = Math.random): { index: number; used: number[] } {
  const available = deck.map((_, index) => index).filter((index) => !used.includes(index));
  const pool = available.length > 0 ? available : deck.map((_, index) => index);
  const index = pool[Math.floor(random() * pool.length)] ?? pool[0] ?? 0;
  return { index, used: available.length > 0 ? [...used, index] : [index] };
}

export function memoryPairMatch(first: number | null, second: number | null): boolean { return first !== null && first === second; }
export function loseLife(lives: number): { lives: number; gameOver: boolean } { const nextLives = Math.max(0, lives - 1); return { lives: nextLives, gameOver: nextLives === 0 }; }

export function scheduleMismatchFlip(cards: boolean[], update: (cards: boolean[]) => void, done: () => void = () => undefined): ReturnType<typeof setTimeout> {
  return globalThis.setTimeout(() => { update(cards.map(() => false)); done(); }, GAME_CONSTANTS.memoryMismatchMs);
}

export function readBest(game: string): number {
  try { const value = Number(localStorage.getItem(`tapnosh.${game}.best`)); return Number.isFinite(value) ? value : 0; }
  catch { return 0; }
}

export function saveBest(game: string, score: number): number {
  const best = Math.max(readBest(game), score);
  try { localStorage.setItem(`tapnosh.${game}.best`, String(best)); } catch { /* The game remains playable without browser storage. */ }
  return best;
}
