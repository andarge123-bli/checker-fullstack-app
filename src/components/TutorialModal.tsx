import { ArrowLeft, ArrowRight, BookOpen, Bot, X } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import { createRulesEngine, type BoardState } from '../engine/index.ts';
import { CheckersBoard } from './CheckersBoard.tsx';

export const TutorialModal: React.FC<{
  onStartPractice?: () => void;
}> = ({ onStartPractice }) => {
  const { t, tutorialOpen, setTutorialOpen } = useApp();
  const [step, setStep] = useState(0);

  const engine = useMemo(() => createRulesEngine('RUSSIAN'), []);

  const demoBoard: BoardState = useMemo(() => {
    const base = engine.createInitialBoard();
    if (step === 0 || step === 1) return base;
    // Step 2: Capture showcase
    if (step === 2) {
      const grid: BoardState['grid'] = base.grid.map((row) => row.map(() => null));
      grid[5][2] = { color: 'WHITE', type: 'MAN' };
      grid[4][3] = { color: 'BLACK', type: 'MAN' };
      grid[2][5] = { color: 'BLACK', type: 'MAN' };
      return { size: 8, grid, movesWithoutProgress: 0 };
    }
    // Step 3: King promotion showcase
    if (step === 3) {
      const grid: BoardState['grid'] = base.grid.map((row) => row.map(() => null));
      grid[1][2] = { color: 'WHITE', type: 'MAN' };
      grid[3][4] = { color: 'WHITE', type: 'KING' };
      grid[5][6] = { color: 'BLACK', type: 'MAN' };
      return { size: 8, grid, movesWithoutProgress: 0 };
    }
    // Step 4: Winning endgame
    const grid: BoardState['grid'] = base.grid.map((row) => row.map(() => null));
    grid[3][4] = { color: 'WHITE', type: 'KING' };
    grid[4][5] = { color: 'BLACK', type: 'MAN' };
    return { size: 8, grid, movesWithoutProgress: 0 };
  }, [engine, step]);

  const demoMoves = useMemo(() => engine.getLegalMoves(demoBoard, 'WHITE'), [engine, demoBoard]);

  if (!tutorialOpen) return null;

  const steps = [
    { title: t.tutorial.step1Title, desc: t.tutorial.step1Desc },
    { title: t.tutorial.step2Title, desc: t.tutorial.step2Desc },
    { title: t.tutorial.step3Title, desc: t.tutorial.step3Desc },
    { title: t.tutorial.step4Title, desc: t.tutorial.step4Desc },
    { title: t.tutorial.step5Title, desc: t.tutorial.step5Desc },
  ];

  const current = steps[step];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-3xl rounded-2xl bg-white dark:bg-[#131924] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-emerald-500" />
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                {t.tutorial.title}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.tutorial.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setTutorialOpen(false)}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label={t.common.close}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-6 items-center">
          <div className="max-w-[280px] mx-auto w-full">
            <CheckersBoard
              board={demoBoard}
              legalMoves={demoMoves}
              interactive={true}
              playerColor="WHITE"
              onSelectMove={() => {}}
            />
          </div>

          <div className="space-y-4">
            <div className="flex items-center gap-1.5 text-xs font-mono text-slate-500 dark:text-slate-400">
              <span>{step + 1}</span>
              <span>/</span>
              <span>{steps.length}</span>
            </div>
            <h3 className="text-xl font-semibold text-slate-900 dark:text-white">
              {current.title}
            </h3>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {current.desc}
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={step === 0}
                onClick={() => setStep((s) => Math.max(0, s - 1))}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <ArrowLeft className="w-4 h-4" />
                {t.tutorial.prevBtn}
              </button>

              {step < steps.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.min(steps.length - 1, s + 1))}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium bg-emerald-600 text-white hover:bg-emerald-500 whitespace-nowrap"
                >
                  {t.tutorial.nextBtn}
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setTutorialOpen(false)}
                  className="px-4 py-2 rounded-lg text-sm font-medium bg-emerald-600 text-white hover:bg-emerald-500 whitespace-nowrap"
                >
                  {t.tutorial.doneBtn}
                </button>
              )}

              {onStartPractice && (
                <button
                  type="button"
                  onClick={() => {
                    setTutorialOpen(false);
                    onStartPractice();
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium border border-emerald-500/40 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 whitespace-nowrap"
                >
                  <Bot className="w-4 h-4" />
                  {t.tutorial.tryPracticeBtn}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
