import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function BottomSheet({ open, onClose, title, children, footer }: BottomSheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#123B70]/35 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-[#123B70]/10 max-h-[88vh] flex flex-col animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1">
          <div className="w-10 h-1 rounded-full bg-[#CBD5E1]" />
        </div>

        {/* Sheet Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E6EDF5]">
          <h2 className="text-base font-semibold text-[#172B4D]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#718096] hover:text-[#172B4D] hover:bg-[#F5F8FC] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" strokeWidth={1.9} />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="px-5 py-4 overflow-y-auto flex-1">{children}</div>

        {/* Optional Fixed Footer */}
        {footer && (
          <div className="px-5 py-3.5 border-t border-[#E6EDF5] bg-[#FAFCFF] rounded-b-2xl pb-safe">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
