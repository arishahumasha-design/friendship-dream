import { Bone, SkeletonCard, SkeletonPage } from "@/components/Skeleton";

export default function ProfileLoading() {
  return (
    <SkeletonPage className="max-w-4xl space-y-6">
      <div className="space-y-3">
        <Bone className="h-8 w-52" />
        <Bone className="h-4 w-80 max-w-full" />
        <div className="flex gap-2">
          <Bone className="h-6 w-24 rounded-full" />
          <Bone className="h-6 w-20 rounded-full" />
        </div>
      </div>
      <SkeletonCard className="space-y-5">
        <Bone className="h-6 w-40" />
        <div className="grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="space-y-1.5">
              <Bone className="h-4 w-28" />
              <Bone className="h-11 rounded-2xl" />
            </div>
          ))}
        </div>
      </SkeletonCard>
      <SkeletonCard className="space-y-5">
        <Bone className="h-6 w-36" />
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {Array.from({ length: 5 }, (_, i) => (
            <Bone key={i} className="aspect-[4/3] rounded-2xl" />
          ))}
        </div>
      </SkeletonCard>
    </SkeletonPage>
  );
}
