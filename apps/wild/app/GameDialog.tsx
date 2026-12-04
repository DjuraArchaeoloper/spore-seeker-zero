"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Icon } from "./Icons";

export function GameDialog({ title, variant, dismiss, children }: {
  title: string;
  variant: "chart" | "discovery";
  dismiss: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    element?.querySelector<HTMLElement>("[data-dialog-primary]")?.focus({ preventScroll: true });
    return () => { element?.close(); };
  }, []);

  return <dialog ref={dialog} className={`game-dialog ${variant}-dialog`} aria-labelledby={title}
    onCancel={(event) => { event.preventDefault(); dismiss(); }}
    onClick={(event) => { if (event.target === event.currentTarget) dismiss(); }}>
    <div className="dialog-content">
      <button className="dialog-close icon-button" aria-label={variant === "chart" ? "Close habitat map" : "Close discovery"} onClick={dismiss}>
        <Icon name="close" size={20} />
      </button>
      {children}
    </div>
  </dialog>;
}
