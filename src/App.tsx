import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { OnlineRoomModal } from './components/OnlineRoomModal';
import { PauseModal } from './components/PauseModal';
import { ResultModal } from './components/ResultModal';
import { TitleOverlay } from './components/TitleOverlay';
import {
  applyMove,
  chooseAiMove,
  createEmptyBoard,
  createInitialLocalStats,
  evaluateBoard,
  recordMatchOutcome,
  type AiDifficulty,
  type BoardState,
  type GameMode,
  type GamePhase,
  type LocalStats,
  type PlayerSymbol,
  type WinResult,
} from './game/rules';
import { normalizeRoomCode, type PublicRoomSnapshot } from './server/rooms';
import { audioEngine } from './services/audio';
import { multiplayerClient } from './services/multiplayer';
import { BoardCanvas } from './three/BoardCanvas';

const LOCAL_STATS_KEY = 'nexo3d_stats_v1';

function loadLocalStats(): LocalStats {
  try {
    const raw = window.localStorage.getItem(LOCAL_STATS_KEY);
    if (!raw) return createInitialLocalStats();
    const parsed = JSON.parse(raw) as Partial<LocalStats>;
    return { ...createInitialLocalStats(), ...parsed };
  } catch {
    return createInitialLocalStats();
  }
}

function saveLocalStats(stats: LocalStats): void {
  try {
    window.localStorage.setItem(LOCAL_STATS_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota errors
  }
}

function readInitialRoomCode(): string {
  if (typeof window === 'undefined') return '';
  const raw = new URLSearchParams(window.location.search).get('sala') ?? '';
  return normalizeRoomCode(raw);
}

function clearRoomQueryParam(): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  if (url.searchParams.has('sala')) {
    url.searchParams.delete('sala');
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
  }
}

export default function App() {
  const initialRoomCode = readInitialRoomCode();
  const hasInviteCode = initialRoomCode.length >= 4;
  const autostart =
    !hasInviteCode &&
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const [phase, setPhase] = useState<GamePhase>(autostart ? 'playing' : 'title');
  const [mode, setMode] = useState<GameMode>(hasInviteCode ? 'online' : 'local');
  const [aiDifficulty, setAiDifficulty] = useState<AiDifficulty>('medium');
  const [board, setBoard] = useState<BoardState>(createEmptyBoard);
  const [currentTurn, setCurrentTurn] = useState<PlayerSymbol>('X');
  const [winResult, setWinResult] = useState<WinResult>({ winner: null, line: null });
  const [scoreX, setScoreX] = useState(0);
  const [scoreO, setScoreO] = useState(0);
  const [sessionDraws, setSessionDraws] = useState(0);
  const [aiThinking, setAiThinking] = useState(false);

  const [onlineRoom, setOnlineRoom] = useState<PublicRoomSnapshot | null>(null);
  const [mySymbol, setMySymbol] = useState<PlayerSymbol | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [onlineModalOpen, setOnlineModalOpen] = useState(hasInviteCode);
  const [onlineError, setOnlineError] = useState<string | null>(null);

  const [muted, setMuted] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [cameraResetTrigger, setCameraResetTrigger] = useState(0);

  const [localStats, setLocalStats] = useState<LocalStats>(loadLocalStats);

  const aiTimerRef = useRef<number | null>(null);
  const resultTimerRef = useRef<number | null>(null);

  const modeRef = useRef<GameMode>(mode);
  modeRef.current = mode;
  const onlineModalOpenRef = useRef<boolean>(onlineModalOpen);
  onlineModalOpenRef.current = onlineModalOpen;
  const prevOnlineBoardRef = useRef<BoardState>(createEmptyBoard());
  const recordedOnlineRoundRef = useRef<boolean>(false);

  // Sync document.body.dataset.state with active game phase
  useEffect(() => {
    document.body.dataset.state = phase;
  }, [phase]);

  const clearPendingTimers = useCallback(() => {
    if (aiTimerRef.current !== null) {
      clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    if (resultTimerRef.current !== null) {
      clearTimeout(resultTimerRef.current);
      resultTimerRef.current = null;
    }
  }, []);

  const persistOutcomeToStats = useCallback(
    (winner: PlayerSymbol | 'draw', activeMode: GameMode) => {
      setLocalStats((prev) => {
        const updated = recordMatchOutcome(prev, winner, activeMode);
        saveLocalStats(updated);
        return updated;
      });
    },
    [],
  );

  // Initialize WebSocket multiplayer client handlers & optional ?sala= auto-join
  useEffect(() => {
    const syncRoomIntoState = (room: PublicRoomSnapshot, playMovedPieceAudio: boolean) => {
      if (playMovedPieceAudio) {
        const prev = prevOnlineBoardRef.current;
        for (let i = 0; i < 9; i++) {
          const piece = room.board[i];
          if (piece !== null && prev[i] === null) {
            audioEngine.playPlace(piece);
            break;
          }
        }
      }
      prevOnlineBoardRef.current = room.board;

      setOnlineRoom(room);
      setBoard(room.board);
      setCurrentTurn(room.currentTurn);
      setScoreX(room.scoreX);
      setScoreO(room.scoreO);
      setSessionDraws(room.draws);
      setWinResult(room.winResult);

      const bothReady = Boolean(room.players.X && room.players.O);
      if (bothReady && onlineModalOpenRef.current) {
        setOnlineModalOpen(false);
        setPhase(room.winResult.winner ? 'gameover' : 'playing');
      }

      if (room.winResult.winner !== null && !recordedOnlineRoundRef.current) {
        recordedOnlineRoundRef.current = true;
        if (room.winResult.winner === 'draw') {
          audioEngine.playDraw();
        } else {
          audioEngine.playWin();
        }
        persistOutcomeToStats(room.winResult.winner, 'online');
        if (resultTimerRef.current !== null) {
          clearTimeout(resultTimerRef.current);
        }
        resultTimerRef.current = window.setTimeout(() => {
          setPhase('gameover');
        }, 850);
      } else if (room.winResult.winner === null && recordedOnlineRoundRef.current) {
        recordedOnlineRoundRef.current = false;
        if (resultTimerRef.current !== null) {
          clearTimeout(resultTimerRef.current);
          resultTimerRef.current = null;
        }
        setPhase('playing');
      }
    };

    multiplayerClient.setHandlers({
      onJoined: (symbol, room) => {
        setOnlineError(null);
        setMode('online');
        setMySymbol(symbol);
        recordedOnlineRoundRef.current = room.winResult.winner !== null;
        syncRoomIntoState(room, false);
        if (room.players.X && room.players.O) {
          setOnlineModalOpen(false);
          setPhase(room.winResult.winner ? 'gameover' : 'playing');
        }
      },
      onState: (room) => {
        if (modeRef.current !== 'online') return;
        setOnlineError(null);
        syncRoomIntoState(room, true);
      },
      onError: (message) => {
        setOnlineError(message);
      },
      onStatus: (connected) => {
        setWsConnected(connected);
      },
    });

    if (hasInviteCode) {
      multiplayerClient.joinRoom(initialRoomCode, loadLocalStats().playerName);
    }

    return () => {
      multiplayerClient.disconnect();
    };
  }, [hasInviteCode, initialRoomCode, persistOutcomeToStats]);

  useEffect(() => {
    return () => {
      clearPendingTimers();
      audioEngine.dispose();
    };
  }, [clearPendingTimers]);

  const finishMatch = useCallback(
    (result: WinResult, activeMode: GameMode) => {
      if (!result.winner) return;
      const winner = result.winner;

      if (winner === 'X') {
        setScoreX((s) => s + 1);
        audioEngine.playWin();
      } else if (winner === 'O') {
        setScoreO((s) => s + 1);
        audioEngine.playWin();
      } else {
        setSessionDraws((d) => d + 1);
        audioEngine.playDraw();
      }

      persistOutcomeToStats(winner, activeMode);

      resultTimerRef.current = window.setTimeout(() => {
        setPhase('gameover');
      }, 850);
    },
    [persistOutcomeToStats],
  );

  const handlePlacePiece = useCallback(
    (index: number) => {
      if (phase !== 'playing' || aiThinking || winResult.winner !== null || onlineModalOpen) {
        return;
      }

      if (mode === 'online') {
        if (!onlineRoom || !mySymbol) return;
        if (!onlineRoom.players.X || !onlineRoom.players.O) return;
        if (currentTurn !== mySymbol) return;
        if (board[index] !== null) return;
        audioEngine.unlock();
        multiplayerClient.sendMove(onlineRoom.code, index);
        return;
      }

      if (mode === 'ai' && currentTurn === 'O') return;

      const nextBoard = applyMove(board, index, currentTurn);
      if (!nextBoard) return;

      audioEngine.playPlace(currentTurn);
      setBoard(nextBoard);

      const evaluated = evaluateBoard(nextBoard);
      if (evaluated.winner) {
        setWinResult(evaluated);
        finishMatch(evaluated, mode);
        return;
      }

      const nextTurn: PlayerSymbol = currentTurn === 'X' ? 'O' : 'X';
      setCurrentTurn(nextTurn);

      if (mode === 'ai' && nextTurn === 'O') {
        setAiThinking(true);
        aiTimerRef.current = window.setTimeout(() => {
          const aiIdx = chooseAiMove(nextBoard, 'O', aiDifficulty);
          if (aiIdx !== -1) {
            const afterAi = applyMove(nextBoard, aiIdx, 'O');
            if (afterAi) {
              audioEngine.playPlace('O');
              setBoard(afterAi);
              const aiEval = evaluateBoard(afterAi);
              if (aiEval.winner) {
                setWinResult(aiEval);
                setAiThinking(false);
                finishMatch(aiEval, 'ai');
                return;
              }
            }
          }
          setCurrentTurn('X');
          setAiThinking(false);
        }, 440);
      }
    },
    [
      phase,
      aiThinking,
      winResult.winner,
      onlineModalOpen,
      mode,
      onlineRoom,
      mySymbol,
      currentTurn,
      board,
      aiDifficulty,
      finishMatch,
    ],
  );

  const resetBoardForNewRound = useCallback(() => {
    clearPendingTimers();
    setBoard(createEmptyBoard());
    setWinResult({ winner: null, line: null });
    setCurrentTurn('X');
    setAiThinking(false);
    prevOnlineBoardRef.current = createEmptyBoard();
    recordedOnlineRoundRef.current = false;
  }, [clearPendingTimers]);

  const leaveActiveOnlineRoom = useCallback(
    (returnToTitle: boolean) => {
      if (onlineRoom) {
        multiplayerClient.leaveRoom(onlineRoom.code);
      }
      setOnlineRoom(null);
      setMySymbol(null);
      setOnlineError(null);
      setScoreX(0);
      setScoreO(0);
      setSessionDraws(0);
      clearRoomQueryParam();
      resetBoardForNewRound();
      if (returnToTitle) {
        setOnlineModalOpen(false);
        setPhase('title');
      }
    },
    [onlineRoom, resetBoardForNewRound],
  );

  const handleStartGame = useCallback(() => {
    audioEngine.unlock();
    audioEngine.playUiClick();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    if (mode === 'online') {
      if (onlineRoom && onlineRoom.players.X && onlineRoom.players.O) {
        setOnlineModalOpen(false);
        setPhase('playing');
      } else {
        setOnlineError(null);
        setOnlineModalOpen(true);
      }
      return;
    }
    resetBoardForNewRound();
    setPhase('playing');
  }, [mode, onlineRoom, resetBoardForNewRound]);

  const handleRematch = useCallback(() => {
    audioEngine.unlock();
    audioEngine.playUiClick();
    resetBoardForNewRound();
    setPhase('playing');
  }, [resetBoardForNewRound]);

  const handleOnlineRematch = useCallback(() => {
    if (!onlineRoom) return;
    audioEngine.unlock();
    audioEngine.playUiClick();
    multiplayerClient.voteRematch(onlineRoom.code);
  }, [onlineRoom]);

  const handleModeChange = useCallback(
    (nextMode: GameMode) => {
      audioEngine.playUiClick();
      if (nextMode === mode) {
        if (nextMode === 'online' && !onlineRoom) {
          setOnlineModalOpen(true);
        }
        return;
      }
      if (mode === 'online' && onlineRoom) {
        multiplayerClient.leaveRoom(onlineRoom.code);
        setOnlineRoom(null);
        setMySymbol(null);
        setOnlineError(null);
        clearRoomQueryParam();
      }
      setMode(nextMode);
      setScoreX(0);
      setScoreO(0);
      setSessionDraws(0);
      resetBoardForNewRound();
      if (nextMode === 'online') {
        setOnlineError(null);
        setOnlineModalOpen(true);
      }
    },
    [mode, onlineRoom, resetBoardForNewRound],
  );

  const handleToggleMute = useCallback(() => {
    audioEngine.unlock();
    const nextMuted = !muted;
    audioEngine.setMuted(nextMuted);
    setMuted(nextMuted);
  }, [muted]);

  const handleBackToTitle = useCallback(() => {
    audioEngine.playUiClick();
    if (mode === 'online' && onlineRoom) {
      leaveActiveOnlineRoom(true);
      return;
    }
    resetBoardForNewRound();
    setPhase('title');
  }, [mode, onlineRoom, leaveActiveOnlineRoom, resetBoardForNewRound]);

  const handleHoverCell = useCallback((idx: number | null) => {
    if (idx !== null) {
      audioEngine.playHover();
    }
  }, []);

  const handleUpdateName = useCallback((name: string) => {
    setLocalStats((prev) => {
      const next = { ...prev, playerName: name };
      saveLocalStats(next);
      return next;
    });
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }

      if (e.key === 'Escape' || e.key.toLowerCase() === 'p') {
        if (onlineModalOpen) {
          setOnlineModalOpen(false);
          return;
        }
        if (phase === 'playing') {
          setPhase('paused');
          return;
        }
        if (phase === 'paused') {
          setPhase('playing');
          return;
        }
      }

      if (phase === 'title' && !onlineModalOpen) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleStartGame();
          return;
        }
      }

      if (phase === 'playing' && !onlineModalOpen) {
        if (e.key >= '1' && e.key <= '9') {
          const idx = Number(e.key) - 1;
          handlePlacePiece(idx);
          return;
        }
        const k = e.key.toLowerCase();
        if (k === 'm') handleToggleMute();
        else if (k === 'r' && mode !== 'online') resetBoardForNewRound();
        else if (k === 'c') setCameraResetTrigger((v) => v + 1);
        else if (k === 'h') setDockCollapsed((v) => !v);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    phase,
    mode,
    onlineModalOpen,
    handleStartGame,
    handlePlacePiece,
    handleToggleMute,
    resetBoardForNewRound,
  ]);

  const onlineCanInteract =
    mode !== 'online' ||
    (Boolean(onlineRoom?.players.X && onlineRoom?.players.O) &&
      mySymbol !== null &&
      currentTurn === mySymbol);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#090d16]">
      <BoardCanvas
        board={board}
        currentTurn={currentTurn}
        winResult={winResult}
        phase={phase}
        interactive={
          phase === 'playing' &&
          !onlineModalOpen &&
          !aiThinking &&
          winResult.winner === null &&
          onlineCanInteract
        }
        cameraResetTrigger={cameraResetTrigger}
        onCellSelect={handlePlacePiece}
        onCellHover={handleHoverCell}
      />

      {phase === 'title' && (
        <TitleOverlay
          mode={mode}
          aiDifficulty={aiDifficulty}
          muted={muted}
          onModeChange={handleModeChange}
          onDifficultyChange={(diff) => {
            audioEngine.playUiClick();
            setAiDifficulty(diff);
          }}
          onStart={handleStartGame}
          onToggleMute={handleToggleMute}
        />
      )}

      {phase === 'playing' && (
        <GameHud
          board={board}
          currentTurn={currentTurn}
          scoreX={scoreX}
          scoreO={scoreO}
          draws={sessionDraws}
          mode={mode}
          aiDifficulty={aiDifficulty}
          aiThinking={aiThinking}
          muted={muted}
          dockCollapsed={dockCollapsed}
          onlineRoom={onlineRoom}
          mySymbol={mySymbol}
          onToggleDock={() => setDockCollapsed((v) => !v)}
          onToggleMute={handleToggleMute}
          onPause={() => setPhase('paused')}
          onRestartRound={() => {
            audioEngine.playUiClick();
            resetBoardForNewRound();
          }}
          onResetCamera={() => {
            audioEngine.playUiClick();
            setCameraResetTrigger((v) => v + 1);
          }}
          onModeChange={handleModeChange}
          onDifficultyChange={(diff) => {
            audioEngine.playUiClick();
            setAiDifficulty(diff);
          }}
          onOpenRoomLobby={() => {
            audioEngine.playUiClick();
            setOnlineError(null);
            setOnlineModalOpen(true);
          }}
          onLeaveOnlineRoom={() => {
            audioEngine.playUiClick();
            leaveActiveOnlineRoom(true);
          }}
          onSelectCell={handlePlacePiece}
        />
      )}

      {phase === 'paused' && (
        <PauseModal
          isOnline={mode === 'online'}
          onResume={() => {
            audioEngine.playUiClick();
            setPhase('playing');
          }}
          onRestart={() => {
            audioEngine.playUiClick();
            resetBoardForNewRound();
            setPhase('playing');
          }}
          onBackToTitle={handleBackToTitle}
        />
      )}

      {phase === 'gameover' && winResult.winner && (
        <ResultModal
          winner={winResult.winner}
          mode={mode}
          scoreX={scoreX}
          scoreO={scoreO}
          bestStreak={localStats.bestStreak}
          gamesPlayed={localStats.gamesPlayed}
          onlineRoom={onlineRoom}
          mySymbol={mySymbol}
          onRematch={handleRematch}
          onOnlineRematch={handleOnlineRematch}
          onBackToTitle={handleBackToTitle}
        />
      )}

      {onlineModalOpen && (
        <OnlineRoomModal
          playerName={localStats.playerName}
          wsConnected={wsConnected}
          room={onlineRoom}
          mySymbol={mySymbol}
          error={onlineError}
          initialCode={initialRoomCode}
          onCreateRoom={(name) => {
            audioEngine.unlock();
            audioEngine.playUiClick();
            setOnlineError(null);
            const clean = name.trim() || localStats.playerName;
            if (clean !== localStats.playerName) {
              handleUpdateName(clean);
            }
            multiplayerClient.createRoom(clean);
          }}
          onJoinRoom={(code, name) => {
            audioEngine.unlock();
            audioEngine.playUiClick();
            setOnlineError(null);
            const clean = name.trim() || localStats.playerName;
            if (clean !== localStats.playerName) {
              handleUpdateName(clean);
            }
            multiplayerClient.joinRoom(code, clean);
          }}
          onLeaveRoom={() => {
            audioEngine.playUiClick();
            leaveActiveOnlineRoom(false);
          }}
          onEnterGame={() => {
            audioEngine.unlock();
            audioEngine.playUiClick();
            setOnlineModalOpen(false);
            setPhase('playing');
          }}
          onClose={() => {
            audioEngine.playUiClick();
            setOnlineModalOpen(false);
          }}
        />
      )}
    </main>
  );
}
