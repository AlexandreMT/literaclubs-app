import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { LibraryChangeDTO, LibraryUndoValue } from '@literaclubs/library';
import type { ActionResult } from '../../data/library.actions';
import ptBR from '../../../../../messages/pt-BR.json';
import { showUndoToast } from '../../components/undo-toast';

type ToastAction = {
  label: string;
  onClick: () => void;
};

type ToastOptions = {
  action?: ToastAction;
};

const { toast, toastError, undoAction } = vi.hoisted(() => {
  const error = vi.fn<(message: string) => void>();
  const fn = Object.assign(vi.fn<(message: string, options?: ToastOptions) => void>(), { error });
  return {
    toast: fn,
    toastError: error,
    undoAction: vi.fn<(bookId: string, undo: LibraryUndoValue) => Promise<ActionResult<LibraryChangeDTO>>>(),
  };
});

vi.mock('sonner', () => ({ toast }));
vi.mock('@/modules/library/data/library.actions', () => ({ undoAction }));

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
  toast.mockReset();
  toastError.mockReset();
  undoAction.mockReset();
});

afterEach(() => {
  document.documentElement.lang = '';
});

const restoreShelfUndo: LibraryUndoValue = {
  kind: 'restore_shelf',
  shelf: 'to_read',
} as LibraryUndoValue;

describe('showUndoToast', () => {
  test('shows toast without action when undo is null', () => {
    showUndoToast({
      message: 'Torto Arado foi para Lidos.',
      undoLabel: 'Desfazer',
      bookId: 'book-1',
      undo: null,
    });

    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith('Torto Arado foi para Lidos.');
  });

  test('posts the undo payload once even on double click and invokes onUndone on success', async () => {
    let resolveUndo!: (value: ActionResult<LibraryChangeDTO>) => void;
    undoAction.mockReturnValue(
      new Promise((resolve) => {
        resolveUndo = resolve;
      }),
    );
    const onUndone = vi.fn<() => void>();

    showUndoToast({
      message: 'Torto Arado foi para Em pausa.',
      undoLabel: 'Desfazer',
      bookId: 'book-1',
      undo: restoreShelfUndo,
      onUndone,
    });

    const action = toast.mock.calls[0]?.[1]?.action;
    expect(action?.label).toBe('Desfazer');

    // Double click while in flight must only invoke undoAction once.
    action!.onClick();
    action!.onClick();
    expect(undoAction).toHaveBeenCalledTimes(1);
    expect(undoAction).toHaveBeenCalledWith('book-1', restoreShelfUndo);

    resolveUndo({
      ok: true,
      data: { bookId: 'book-1', displayedShelf: 'to_read' as LibraryChangeDTO['displayedShelf'], undo: null },
    });

    await vi.waitFor(() => {
      expect(onUndone).toHaveBeenCalledTimes(1);
    });

    // Clicking again after undo succeeded must remain a no-op.
    action!.onClick();
    expect(undoAction).toHaveBeenCalledTimes(1);
    expect(toastError).not.toHaveBeenCalled();
  });

  test('shows translated error toast and skips onUndone when undoAction fails', async () => {
    undoAction.mockResolvedValueOnce({ ok: false, errors: ['UNDO_INVALID'] });
    const onUndone = vi.fn<() => void>();

    showUndoToast({
      message: 'Torto Arado foi para Lidos.',
      undoLabel: 'Desfazer',
      bookId: 'book-1',
      undo: restoreShelfUndo,
      onUndone,
    });

    const action = toast.mock.calls[0]?.[1]?.action;
    action!.onClick();

    await vi.waitFor(() => {
      expect(toastError).toHaveBeenCalledWith(ptBR.errors.UNDO_INVALID);
    });
    expect(onUndone).not.toHaveBeenCalled();
  });

  test('shows DEFAULT_API_ERROR when undoAction rejects', async () => {
    undoAction.mockRejectedValueOnce(new Error('network error'));
    const onUndone = vi.fn<() => void>();

    showUndoToast({
      message: 'Torto Arado foi para Lidos.',
      undoLabel: 'Desfazer',
      bookId: 'book-1',
      undo: restoreShelfUndo,
      onUndone,
    });

    toast.mock.calls[0]?.[1]?.action?.onClick();

    await vi.waitFor(() => {
      expect(toastError).toHaveBeenCalledWith(ptBR.errors.DEFAULT_API_ERROR);
    });
    expect(onUndone).not.toHaveBeenCalled();
  });
});
