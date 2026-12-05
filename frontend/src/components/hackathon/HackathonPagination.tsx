
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { HackathonPaginationProps } from "@/types/hackathon";

export function HackathonPagination({
  currentPage,
  totalPages,
  onPageChange,
}: HackathonPaginationProps) {
  const isFirstPage = currentPage <= 1;
  const isLastPage = currentPage >= totalPages;

  return (
    <Pagination>
      <PaginationContent>
        <PaginationItem>
          <PaginationPrevious
            onClick={() => {
              if (!isFirstPage) {
                onPageChange(currentPage - 1);
              }
            }}
            className={
              isFirstPage
                ? "pointer-events-none opacity-40"
                : "cursor-pointer"
            }
          />
        </PaginationItem>

        <PaginationItem>
          <span className="text-sm font-medium">
            {currentPage}
          </span>
        </PaginationItem>

        <PaginationItem>
          <PaginationNext
            onClick={() => {
              if (!isLastPage) {
                onPageChange(currentPage + 1);
              }
            }}
            className={
              isLastPage
                ? "pointer-events-none opacity-40"
                : "cursor-pointer"
            }
          />
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  );
}
