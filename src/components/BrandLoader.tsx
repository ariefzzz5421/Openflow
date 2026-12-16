"use client";
import { motion } from "motion/react";
/** Brand-derived loader: OpenFlow wave path + dot, staggered draw. */
export default function BrandLoader() {
  return (
    <div className="flex items-center justify-center py-16" role="status" aria-label="Loading">
      <svg viewBox="0 0 64 64" className="h-14 w-14" aria-hidden="true">
        <motion.rect width="64" height="64" rx="14" fill="#09090b"
          initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.24 }} style={{ transformOrigin: "32px 32px" }} />
        <motion.path d="M14 44c7-1 9-16 16-17 6-.9 7 8 13 6 4-1.3 5-6 7-9" fill="none" stroke="#34d399" strokeWidth="5" strokeLinecap="round"
          initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }} transition={{ duration: 0.55, delay: 0.08, ease: [0.22, 1, 0.36, 1], repeat: Infinity, repeatType: "reverse", repeatDelay: 0.25 }} />
        <motion.circle cx="50" cy="24" r="4" fill="#38bdf8"
          initial={{ opacity: 0, scale: 0 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.24, delay: 0.3, repeat: Infinity, repeatType: "reverse", repeatDelay: 0.55 }} style={{ transformOrigin: "50px 24px" }} />
      </svg>
    </div>
  );
}
