import { Bone, SkeletonCard, SkeletonPage } from "@/components/Skeleton";

export default function MembersLoading() {
  return (
    <SkeletonPage className="max-w-6xl">
      <Bone className="h-8 w-48" />
      <Bone className="mt-3 h-4 w-72 max-w-full" />
      <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <li key={i}>
            <SkeletonCard className="space-y-4 p-5 sm:p-5">
              <div className="flex items-center gap-3">
                <Bone className="size-14 shrink-0 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Bone className="h-4 w-32" />
                  <Bone className="h-3 w-16" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Bone className="h-10" />
                <Bone className="h-10" />
              </div>
            </SkeletonCard>
          </li>
        ))}
      </ul>
    </SkeletonPage>
  );
}
