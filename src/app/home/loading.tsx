import { Bone, SkeletonCard, SkeletonPage } from "@/components/Skeleton";

export default function HomeLoading() {
  return (
    <SkeletonPage className="max-w-6xl space-y-5 py-6">
      <div className="flex items-center gap-3">
        <Bone className="size-12 rounded-full" />
        <div className="space-y-2">
          <Bone className="h-3.5 w-24" />
          <Bone className="h-6 w-48" />
        </div>
      </div>
      <SkeletonCard className="space-y-4">
        <Bone className="h-4 w-24" />
        <Bone className="h-10 w-56" />
        <div className="grid grid-cols-2 gap-3">
          <Bone className="h-20 rounded-2xl" />
          <Bone className="h-20 rounded-2xl" />
        </div>
      </SkeletonCard>
      <div className="grid gap-5 lg:grid-cols-2">
        <SkeletonCard className="space-y-4">
          <Bone className="h-6 w-44" />
          <div className="flex items-center gap-4">
            <Bone className="size-20 shrink-0 rounded-full" />
            <div className="flex-1 space-y-2">
              <Bone className="h-7 w-32" />
              <Bone className="h-4 w-40" />
            </div>
          </div>
          <Bone className="h-2.5 rounded-full" />
          <Bone className="h-11 rounded-2xl" />
        </SkeletonCard>
        <SkeletonCard className="space-y-4">
          <Bone className="h-6 w-36" />
          <div className="grid grid-cols-5 justify-items-center gap-3 sm:grid-cols-6">
            {Array.from({ length: 15 }, (_, i) => (
              <Bone key={i} className="size-12 rounded-full" />
            ))}
          </div>
        </SkeletonCard>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Bone className="h-24 rounded-3xl" />
        <Bone className="h-24 rounded-3xl" />
      </div>
    </SkeletonPage>
  );
}
