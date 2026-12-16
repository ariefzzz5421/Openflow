import BrandLoader from "@/components/BrandLoader";
import { PageSkeleton } from "@/components/Skeleton";
export default function Loading() {
  return (<div className="min-h-screen bg-[var(--of-bg)]"><BrandLoader /><PageSkeleton variant="detail" /></div>);
}
