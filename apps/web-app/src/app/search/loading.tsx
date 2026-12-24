import { TableSkeleton } from "@/components/ui/table-skeleton";

export default function SearchLoading() {
  return <TableSkeleton flush toolbar rows={8} columns={4} />;
}
