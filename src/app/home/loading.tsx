import { Bone, SkeletonCard, SkeletonPage } from "@/components/Skeleton";

export default function HomeLoading() {
  return (
    <SkeletonPage className="max-w-6xl space-y-6">
      <div className="space-y-2">
        <Bone className="h-4 w-28" />
        <Bone className="h-8 w-64" />
      </div>
      <SkeletonCard className="space-y-5">
        <Bone className="h-6 w-40" />
        <div className="grid gap-4 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-2 rounded-2xl border border-border p-4">
              <Bone className="h-4 w-24" />
              <Bone className="h-8 w-36" />
            </div>
          ))}
        </div>
      </SkeletonCard>
      <div className="grid gap-6 lg:grid-cols-2">
        <SkeletonCard className="flex flex-col items-center gap-4">
          <Bone className="h-6 w-32 self-start" />
          <Bone className="aspect-square w-[min(86vw,21rem)] rounded-full" />
        </SkeletonCard>
        <SkeletonCard className="space-y-4">
          <Bone className="h-6 w-44" />
          <div className="grid grid-cols-2 gap-4">
            <Bone className="h-12" />
            <Bone className="h-12" />
          </div>
          <Bone className="h-3 rounded-full" />
          <Bone className="h-12 rounded-2xl" />
        </SkeletonCard>
      </div>
    </SkeletonPage>
  );
}
