import { Bone, SkeletonCard, SkeletonPage } from "@/components/Skeleton";

export default function NotificationsLoading() {
  return (
    <SkeletonPage className="max-w-3xl space-y-6">
      <Bone className="h-8 w-48" />
      <Bone className="h-4 w-16" />
      <SkeletonCard className="space-y-4 p-4 sm:p-5">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex min-h-12 items-start gap-3">
            <Bone className="mt-1 size-2.5 rounded-full" />
            <div className="flex-1 space-y-2">
              <Bone className="h-4 w-3/4" />
              <Bone className="h-3 w-24" />
            </div>
          </div>
        ))}
      </SkeletonCard>
    </SkeletonPage>
  );
}
