import { useEffect, useRef } from 'react';
import type React from 'react';

/**
 * Provides Escape-key dismissal and safe backdrop outside-click dismissal
 * (ignores drags that start inside the dialog body and end on the backdrop).
 */
export function useModalDismiss(isOpen: boolean, onClose: () => void) {
  const backdropMouseDownRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const handleBackdropMouseDown = (e: React.MouseEvent<HTMLElement>) => {
    backdropMouseDownRef.current = e.target === e.currentTarget;
  };

  const handleBackdropClick = (e: React.MouseEvent<HTMLElement>) => {
    if (e.target === e.currentTarget && backdropMouseDownRef.current) {
      onCloseRef.current();
    }
    backdropMouseDownRef.current = false;
  };

  return {
    onMouseDown: handleBackdropMouseDown,
    onClick: handleBackdropClick,
  };
}
