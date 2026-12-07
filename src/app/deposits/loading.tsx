import { Bone, SkeletonCard, SkeletonPage } from "@/components/Skeleton";

export default function DepositsLoading() {
  return (
    <SkeletonPage className="max-w-4xl space-y-6">
      <div className="space-y-3">
        <Bone className="h-8 w-48" />
        <Bone className="h-4 w-80 max-w-full" />
      </div>
      <SkeletonCard className="space-y-4">
        <Bone className="h-6 w-36" />
        <div className="grid gap-4 sm:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <Bone key={i} className="h-11 rounded-2xl" />
          ))}
        </div>
        <Bone className="h-11 w-40 rounded-[14px]" />
      </SkeletonCard>
      <SkeletonCard className="space-y-4 p-4 sm:p-6">
        <Bone className="h-6 w-40" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-start justify-between gap-3 border-t border-border pt-4">
            <div className="space-y-2">
              <Bone className="h-4 w-28" />
              <Bone className="h-3 w-40" />
            </div>
            <Bone className="h-6 w-24" />
          </div>
        ))}
      </SkeletonCard>
    </SkeletonPage>
  );
}
