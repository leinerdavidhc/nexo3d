import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyMove,
  buildShareText,
  canPlaceMove,
  chooseAiMove,
  createEmptyBoard,
  createInitialLocalStats,
  evaluateBoard,
  recordMatchOutcome,
  sanitizeDisplayName,
} from './rules';

test('evaluateBoard detects horizontal, vertical, diagonal wins and draws', () => {
  assert.deepEqual(evaluateBoard(['X', 'X', 'X', null, 'O', 'O', null, null, null]), {
    winner: 'X',
    line: [0, 1, 2],
  });
  assert.deepEqual(evaluateBoard(['O', 'X', null, 'O', 'X', null, 'O', null, 'X']), {
    winner: 'O',
    line: [0, 3, 6],
  });
  assert.deepEqual(evaluateBoard(['X', 'O', 'X', 'O', 'X', 'O', 'O', 'X', 'X']), {
    winner: 'X',
    line: [0, 4, 8],
  });
  assert.deepEqual(evaluateBoard(['X', 'O', 'X', 'X', 'O', 'O', 'O', 'X', 'X']), {
    winner: 'draw',
    line: null,
  });
  assert.deepEqual(evaluateBoard(createEmptyBoard()), {
    winner: null,
    line: null,
  });
});

test('canPlaceMove and applyMove prevent invalid or post-win placements', () => {
  const board = createEmptyBoard();
  assert.equal(canPlaceMove(board, -1), false);
  assert.equal(canPlaceMove(board, 9), false);
  assert.equal(canPlaceMove(board, 4), true);

  const afterMove = applyMove(board, 4, 'X');
  assert.ok(afterMove);
  assert.equal(afterMove[4], 'X');
  assert.equal(canPlaceMove(afterMove, 4), false);

  const wonBoard = ['X', 'X', 'X', 'O', 'O', null, null, null, null] as const;
  assert.equal(canPlaceMove(wonBoard, 5), false);
  assert.equal(applyMove(wonBoard, 5, 'O'), null);
});

test('AI difficulty levels behave distinctly across easy, medium, and hard', () => {
  // Hard AI ('O') should take winning move at index 2 and block X at index 6
  const winningOpportunity = ['O', 'O', null, 'X', 'X', null, null, null, null] as const;
  assert.equal(chooseAiMove(winningOpportunity, 'O', 'hard', () => 0), 2);
  assert.equal(chooseAiMove(winningOpportunity, 'O', 'medium', () => 0), 2);

  const mustBlock = ['X', 'O', null, 'X', null, null, null, null, 'O'] as const;
  assert.equal(chooseAiMove(mustBlock, 'O', 'hard', () => 0), 6);
  assert.equal(chooseAiMove(mustBlock, 'O', 'medium', () => 0), 6);

  // Easy AI chooses a random valid move when rng < 0.8 instead of optimal block
  const easyMove = chooseAiMove(mustBlock, 'O', 'easy', () => 0);
  assert.equal(easyMove, 2);
});

test('recordMatchOutcome updates wins, draws, losses, streaks, and points accurately', () => {
  let stats = createInitialLocalStats();
  stats = recordMatchOutcome(stats, 'X', 'ai');
  assert.equal(stats.winsX, 1);
  assert.equal(stats.winsVsAi, 1);
  assert.equal(stats.currentStreak, 1);
  assert.equal(stats.bestStreak, 1);

  stats = recordMatchOutcome(stats, 'X', 'ai');
  assert.equal(stats.currentStreak, 2);
  assert.equal(stats.bestStreak, 2);

  stats = recordMatchOutcome(stats, 'O', 'ai');
  assert.equal(stats.lossesVsAi, 1);
  assert.equal(stats.currentStreak, 0);
  assert.equal(stats.bestStreak, 2);

  stats = recordMatchOutcome(stats, 'draw', 'local');
  assert.equal(stats.draws, 1);
  assert.equal(stats.gamesPlayed, 4);
});

test('sanitizeDisplayName trims and normalizes blank names', () => {
  assert.equal(sanitizeDisplayName('   '), 'Jugador Anónimo');
  assert.equal(sanitizeDisplayName('  Carlos   Pro  '), 'Carlos Pro');
});

test('buildShareText produces readable Spanish summary', () => {
  const txt = buildShareText({
    winner: 'X',
    mode: 'local',
    scoreX: 3,
    scoreO: 1,
    bestStreak: 3,
  });
  assert.match(txt, /Jugador X/);
  assert.match(txt, /3 - 1/);

  const onlineTxt = buildShareText({
    winner: 'O',
    mode: 'online',
    scoreX: 1,
    scoreO: 2,
    bestStreak: 2,
    playerXName: 'Ana',
    playerOName: 'Luis',
  });
  assert.match(onlineTxt, /online/i);
  assert.match(onlineTxt, /Luis/);
  assert.match(onlineTxt, /1 - 2/);
});
