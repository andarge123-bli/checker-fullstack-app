import React, { useMemo, useState } from 'react';
import type { BoardState, Move, PlayerColor, Position } from '../engine/types.ts';

interface CheckersBoardProps {
  board: BoardState;
  legalMoves: Move[];
  interactive: boolean;
  playerColor: PlayerColor;
  orientation?: PlayerColor;
  lastMove?: { from: Position; to: Position } | null;
  onSelectMove: (move: Move) => void;
}

export const CheckersBoard: React.FC<CheckersBoardProps> = ({
  board,
  legalMoves,
  interactive,
  playerColor,
  orientation = 'WHITE',
  lastMove = null,
  onSelectMove,
}) => {
  const [selectedOrigin, setSelectedOrigin] = useState<Position | null>(null);

  const size = board.size || 8;
  const rowIndices = useMemo(
    () =>
      orientation === 'WHITE'
        ? Array.from({ length: size }, (_, i) => i)
        : Array.from({ length: size }, (_, i) => size - 1 - i),
    [orientation, size]
  );
  const colIndices = useMemo(
    () =>
      orientation === 'WHITE'
        ? Array.from({ length: size }, (_, i) => i)
        : Array.from({ length: size }, (_, i) => size - 1 - i),
    [orientation, size]
  );

  // Pieces that currently have at least one legal move
  const movableOrigins = useMemo(() => {
    const set = new Set<string>();
    for (const m of legalMoves) {
      set.add(`${m.from.row},${m.from.col}`);
    }
    return set;
  }, [legalMoves]);

  // Legal moves for the currently selected piece
  const movesForSelected = useMemo(() => {
    if (!selectedOrigin) return [];
    return legalMoves.filter(
      (m) => m.from.row === selectedOrigin.row && m.from.col === selectedOrigin.col
    );
  }, [legalMoves, selectedOrigin]);

  const targetMoveBySquare = useMemo(() => {
    const map = new Map<string, Move>();
    for (const m of movesForSelected) {
      map.set(`${m.to.row},${m.to.col}`, m);
    }
    return map;
  }, [movesForSelected]);

  const capturedHighlightSet = useMemo(() => {
    const set = new Set<string>();
    for (const m of movesForSelected) {
      for (const cap of m.captured) {
        set.add(`${cap.row},${cap.col}`);
      }
    }
    return set;
  }, [movesForSelected]);

  const handleSquareClick = (row: number, col: number) => {
    if (!interactive) return;

    const targetMove = targetMoveBySquare.get(`${row},${col}`);
    if (targetMove) {
      setSelectedOrigin(null);
      onSelectMove(targetMove);
      return;
    }

    const piece = board.grid[row]?.[col];
    if (piece && piece.color === playerColor && movableOrigins.has(`${row},${col}`)) {
      if (selectedOrigin && selectedOrigin.row === row && selectedOrigin.col === col) {
        setSelectedOrigin(null);
      } else {
        setSelectedOrigin({ row, col });
      }
      return;
    }

    setSelectedOrigin(null);
  };

  return (
    <div className="w-full max-w-[560px] mx-auto select-none">
      <div className="rounded-xl p-2.5 sm:p-3 bg-[#2B1B12] border border-amber-900/40 shadow-lg">
        <div
          className="grid gap-0 rounded-md overflow-hidden border border-black/30"
          style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}
        >
          {rowIndices.map((r) =>
            colIndices.map((c) => {
              const isDarkSquare = (r + c) % 2 === 1;
              const piece = board.grid[r]?.[c] ?? null;
              const key = `${r},${c}`;
              const isSelected = selectedOrigin?.row === r && selectedOrigin?.col === c;
              const isMovable = interactive && movableOrigins.has(key);
              const targetMove = targetMoveBySquare.get(key);
              const isCaptureTarget = capturedHighlightSet.has(key);
              const isLastMoveSquare =
                (lastMove?.from.row === r && lastMove?.from.col === c) ||
                (lastMove?.to.row === r && lastMove?.to.col === c);

              const fileLabel = r === rowIndices[rowIndices.length - 1] ? String.fromCharCode(97 + c) : null;
              const rankLabel = c === colIndices[0] ? String(size - r) : null;

              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleSquareClick(r, c)}
                  aria-label={`Square ${String.fromCharCode(97 + c)}${size - r}`}
                  className={`relative aspect-square flex items-center justify-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                    isDarkSquare
                      ? isLastMoveSquare
                        ? 'bg-[#6F4B2B]'
                        : 'bg-[#5A3921]'
                      : 'bg-[#EAD9C0]'
                  }`}
                >
                  {/* Coordinates */}
                  {rankLabel && (
                    <span
                      className={`absolute top-0.5 left-1 text-[10px] font-mono leading-none pointer-events-none ${
                        isDarkSquare ? 'text-amber-100/60' : 'text-amber-950/60'
                      }`}
                    >
                      {rankLabel}
                    </span>
                  )}
                  {fileLabel && (
                    <span
                      className={`absolute bottom-0.5 right-1 text-[10px] font-mono leading-none pointer-events-none ${
                        isDarkSquare ? 'text-amber-100/60' : 'text-amber-950/60'
                      }`}
                    >
                      {fileLabel}
                    </span>
                  )}

                  {/* Legal Move Target Indicator */}
                  {targetMove && (
                    <span
                      className={`absolute inset-1.5 rounded-full pointer-events-none border-2 ${
                        targetMove.captured.length > 0
                          ? 'border-amber-400 bg-amber-400/20'
                          : 'border-emerald-400 bg-emerald-400/25'
                      }`}
                    />
                  )}
                  {targetMove && !piece && (
                    <span
                      className={`w-3.5 h-3.5 rounded-full pointer-events-none ${
                        targetMove.captured.length > 0 ? 'bg-amber-400' : 'bg-emerald-400'
                      }`}
                    />
                  )}

                  {/* Checker Piece */}
                  {piece && (
                    <div
                      className={`relative w-[76%] h-[76%] rounded-full flex items-center justify-center transition-transform duration-150 ${
                        piece.color === 'WHITE'
                          ? 'bg-gradient-to-b from-[#FAF5EB] to-[#D6C7B2] border-2 border-[#A6947A] shadow-[0_3px_0_#8C7A62,0_5px_8px_rgba(0,0,0,0.4)]'
                          : 'bg-gradient-to-b from-[#2E3440] to-[#11151C] border-2 border-[#4C566A] shadow-[0_3px_0_#090C10,0_5px_8px_rgba(0,0,0,0.55)]'
                      } ${isSelected ? 'scale-108 ring-3 ring-emerald-400' : ''} ${
                        isMovable && !isSelected ? 'ring-2 ring-emerald-400/50 cursor-pointer hover:scale-105' : ''
                      } ${isCaptureTarget ? 'ring-2 ring-rose-500' : ''}`}
                    >
                      {/* Inner Machined Groove */}
                      <div
                        className={`w-[72%] h-[72%] rounded-full border flex items-center justify-center ${
                          piece.color === 'WHITE'
                            ? 'border-[#B8A68C]/70'
                            : 'border-[#5E6A82]/50'
                        }`}
                      >
                        {piece.type === 'KING' && (
                          <svg
                            viewBox="0 0 24 24"
                            className={`w-4 h-4 sm:w-5 sm:h-5 ${
                              piece.color === 'WHITE' ? 'text-amber-600' : 'text-amber-400'
                            }`}
                            fill="currentColor"
                            aria-label="King"
                          >
                            <path d="M5 16L3 5l5.5 5L12 4l3.5 6L21 5l-2 11H5zm14 3c0 .6-.4 1-1 1H6c-.6 0-1-.4-1-1v-1h14v1z" />
                          </svg>
                        )}
                      </div>
                    </div>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
