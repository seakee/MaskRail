import type { HistoryState } from './types.js'

export const DEFAULT_HISTORY_LIMIT = 100

export function createHistory<T>(initialPresent: T): HistoryState<T> {
  return {
    past: [],
    present: initialPresent,
    future: [],
  }
}

export function canUndo<T>(history: HistoryState<T>): boolean {
  return history.past.length > 0
}

export function canRedo<T>(history: HistoryState<T>): boolean {
  return history.future.length > 0
}

export function pushHistory<T>(
  history: HistoryState<T>,
  nextPresent: T,
  limit = DEFAULT_HISTORY_LIMIT,
): HistoryState<T> {
  const nextPast = [...history.past, history.present]
  const trimmedPast = limit > 0 && nextPast.length > limit ? nextPast.slice(nextPast.length - limit) : nextPast
  return {
    past: trimmedPast,
    present: nextPresent,
    future: [],
  }
}

export function undoHistory<T>(history: HistoryState<T>): HistoryState<T> {
  if (history.past.length === 0) {
    return history
  }
  const previous = history.past[history.past.length - 1]
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
  }
}

export function redoHistory<T>(history: HistoryState<T>): HistoryState<T> {
  if (history.future.length === 0) {
    return history
  }
  const next = history.future[0]
  return {
    past: [...history.past, history.present],
    present: next,
    future: history.future.slice(1),
  }
}

export function resetHistory<T>(present: T): HistoryState<T> {
  return createHistory(present)
}
