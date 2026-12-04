import test from 'node:test';
import assert from 'node:assert/strict';
import { RoomManager, normalizeRoomCode } from './rooms';

test('createRoom and joinRoom enforce room codes, reconnection, and 2-player cap', () => {
  const manager = new RoomManager();
  const created = manager.createRoom('p1', 'Ana', 1000);
  assert.equal(created.symbol, 'X');
  assert.equal(created.room.code.length, 5);

  const code = created.room.code;
  assert.equal(normalizeRoomCode(`  ${code.toLowerCase()}  `), code);

  // Second player joins as O
  const joined = manager.joinRoom(code.toLowerCase(), 'p2', 'Luis', 1100);
  assert.ok('room' in joined);
  assert.equal(joined.symbol, 'O');
  assert.equal(joined.room.players.X?.name, 'Ana');
  assert.equal(joined.room.players.O?.name, 'Luis');

  // Third player rejected
  const third = manager.joinRoom(code, 'p3', 'Intruso', 1200);
  assert.ok('error' in third);

  // Reconnect existing player preserves seat
  manager.markDisconnected(code, 'p2', 1300);
  assert.equal(manager.getRoom(code)?.players.O?.connected, false);
  const reconnected = manager.joinRoom(code, 'p2', 'Luis', 1400);
  assert.ok('room' in reconnected);
  assert.equal(reconnected.symbol, 'O');
  assert.equal(reconnected.room.players.O?.connected, true);
});

test('server-authoritative makeMove validates turn order, win scoring, and rematch rotation', () => {
  const manager = new RoomManager();
  const { room } = manager.createRoom('p1', 'Ana', 1000);
  const code = room.code;

  // Cannot move before opponent joins
  const earlyMove = manager.makeMove(code, 'p1', 0, 1050);
  assert.ok('error' in earlyMove);

  manager.joinRoom(code, 'p2', 'Luis', 1100);

  // Player O cannot move on X turn
  const outOfTurn = manager.makeMove(code, 'p2', 0, 1150);
  assert.ok('error' in outOfTurn);

  // Full game where X wins top row
  assert.ok('room' in manager.makeMove(code, 'p1', 0, 1200));
  assert.ok('room' in manager.makeMove(code, 'p2', 3, 1210));
  assert.ok('room' in manager.makeMove(code, 'p1', 1, 1220));
  assert.ok('room' in manager.makeMove(code, 'p2', 4, 1230));
  const winStep = manager.makeMove(code, 'p1', 2, 1240);
  assert.ok('room' in winStep);
  assert.equal(winStep.room.winResult.winner, 'X');
  assert.equal(winStep.room.scoreX, 1);
  assert.equal(winStep.room.scoreO, 0);

  // Rematch requires both players and rotates startingTurn to O
  const v1 = manager.voteRematch(code, 'p1', 1300);
  assert.ok('room' in v1);
  assert.equal(v1.restarted, false);

  const v2 = manager.voteRematch(code, 'p2', 1310);
  assert.ok('room' in v2);
  assert.equal(v2.restarted, true);
  assert.equal(v2.room.currentTurn, 'O');
  assert.equal(v2.room.board.every((c) => c === null), true);
});
