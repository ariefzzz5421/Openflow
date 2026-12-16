"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "motion/react";
export default function RouteProgressBar() {
  const pathname = usePathname();
  const [active, setActive] = useState(false);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    setActive(true);
    const t = setTimeout(() => setActive(false), 420);
    return () => clearTimeout(t);
  }, [pathname]);
  return (
    <AnimatePresence>
      {active && (
        <motion.div key="bar" className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[2px] origin-left bg-emerald-400"
          initial={{ scaleX: 0, opacity: 1 }} animate={{ scaleX: 0.85, opacity: 1 }} exit={{ scaleX: 1, opacity: 0 }}
          transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }} />
      )}
    </AnimatePresence>
  );
}
