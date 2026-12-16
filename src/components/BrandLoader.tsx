"use client";
import { motion } from "motion/react";
/** Brand Matrix Loader: 3x3 pixel-matrix diagonal pulse, emerald/cyan. */
export function MatrixLoader({ className = "" }: { className?: string }) {
  return (
    <span className={`grid h-6 w-6 grid-cols-3 gap-[3px] ${className}`} aria-hidden="true">
      {Array.from({ length: 9 }).map((_, i) => {
        const step = (i % 3) + Math.floor(i / 3);
        return <motion.span key={i} className={`rounded-[2px] ${i === 4 ? "bg-cyan-400" : "bg-emerald-400"}`}
          animate={{ opacity: [0.2, 1, 0.2], scale: [0.88, 1, 0.88] }}
          transition={{ duration: 0.99, delay: step * 0.11, repeat: Infinity, ease: "easeInOut" }} />;
      })}
    </span>
  );
}
export default function BrandLoader({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`flex items-center justify-center ${compact ? "py-6" : "py-16"}`} role="status" aria-label="Loading">
      <span className="flex flex-col items-center gap-3"><MatrixLoader />
        <svg viewBox="0 0 64 20" className="h-4 w-12" aria-hidden="true">
          <motion.path d="M4 16c8-1 11-12 20-13 7-.8 9 7 16 5 5-1.4 7-5 9-8" fill="none" stroke="#34d399" strokeWidth="4" strokeLinecap="round"
            initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1], repeat: Infinity, repeatType: "reverse", repeatDelay: 0.3 }} />
        </svg></span>
    </div>
  );
}
export function SyncIndicator({ active = true, label = "syncing" }: { active?: boolean; label?: string }) {
  if (!active) return null;
  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-zinc-500" role="status">
      <motion.span className="h-1.5 w-1.5 rounded-full bg-emerald-400"
        animate={{ opacity: [0.25, 1, 0.25], scale: [0.85, 1.15, 0.85] }}
        transition={{ duration: 1.1, repeat: Infinity, ease: "easeInOut" }} />{label}
    </span>
  );
}
