'use client';

import { useEffect, useRef } from 'react';

/**
 * ネイティブ <dialog> の開閉制御と light dismiss（背景クリックで閉じる）をまとめたフック。
 * - closedBy 属性をサポートするブラウザではネイティブの挙動に任せ、
 *   未サポートのブラウザのみイベントターゲット＆座標判定でフォールバックする。
 * - 背景スクロールのロックは CSS `body:has(dialog[open])` に委ね、
 *   複数ダイアログやアンマウント時のスタイル残留を防ぐ。
 */
export function useModalDialog(isOpen: boolean) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    const needsBodyOverflowFallback =
      typeof CSS === 'undefined' || !CSS.supports('selector(:has(*))');

    if (isOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
      if (needsBodyOverflowFallback) {
        document.body.style.overflow = 'hidden';
      }
    } else {
      if (dialog.open) {
        dialog.close();
      }
      if (needsBodyOverflowFallback) {
        document.body.style.overflow = '';
      }
    }

    return () => {
      if (needsBodyOverflowFallback && isOpen) {
        document.body.style.overflow = '';
      }
    };
  }, [isOpen]);

  const handleLightDismiss = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype) {
      return;
    }
    const dialog = ref.current;
    if (!dialog || e.target !== dialog) return;

    const rect = dialog.getBoundingClientRect();
    const isInDialog =
      rect.top <= e.clientY &&
      e.clientY <= rect.top + rect.height &&
      rect.left <= e.clientX &&
      e.clientX <= rect.left + rect.width;

    if (!isInDialog && dialog.open) {
      dialog.close();
    }
  };

  return { ref, handleLightDismiss };
}
