export function Sk({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-lg bg-zinc-200/70 dark:bg-zinc-800/60 ${className}`} />;
}
export function PageSkeleton({ variant = "list" }: { variant?: "list" | "detail" | "table" }) {
  return (
    <div className="mx-auto w-full max-w-6xl min-w-0 px-3 py-4 sm:px-4" aria-busy="true">
      <Sk className="h-9 w-56" />
      {variant === "detail" ? (
        <>
          <Sk className="mt-4 aspect-[16/7] w-full" />
          <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">{[0,1,2,3].map(i=><Sk key={i} className="h-20" />)}</div>
          <Sk className="mt-3 h-56 w-full" />
        </>
      ) : variant === "table" ? (
        <div className="mt-4 space-y-2">{Array.from({length:10}).map((_,i)=><Sk key={i} className="h-11 w-full" />)}</div>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">{[0,1,2].map(i=><Sk key={i} className="h-32" />)}</div>
          <div className="mt-3 space-y-2">{Array.from({length:6}).map((_,i)=><Sk key={i} className="h-12 w-full" />)}</div>
        </>
      )}
    </div>
  );
}
