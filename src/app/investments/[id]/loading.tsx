import { Bone, SkeletonCard, SkeletonPage } from "@/components/Skeleton";

export default function Loading() {
  return (
    <SkeletonPage className="max-w-4xl">
      <Bone className="h-5 w-28" />
      <SkeletonCard className="mt-5 space-y-4">
        <Bone className="h-9 w-2/3" />
        <Bone className="h-7 w-1/2" />
        <Bone className="h-14 w-3/4" />
      </SkeletonCard>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <SkeletonCard>
          <Bone className="h-16" />
        </SkeletonCard>
        <SkeletonCard>
          <Bone className="h-16" />
        </SkeletonCard>
      </div>
      <SkeletonCard className="mt-5 space-y-3">
        <Bone className="h-7 w-40" />
        {[0, 1, 2, 3].map((i) => (
          <Bone key={i} className="h-20" />
        ))}
      </SkeletonCard>
    </SkeletonPage>
  );
}
