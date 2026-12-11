import { Suspense } from "react";
import { BoardScreen } from "@/components/BoardScreen";

export default function BoardPage({ params }: { params: Promise<{ boardId: string }> }) {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center text-sm text-[#5e6c84]">Loading...</div>}>
      <BoardRoute params={params} />
    </Suspense>
  );
}

async function BoardRoute({ params }: { params: Promise<{ boardId: string }> }) {
  const { boardId } = await params;
  return <BoardScreen boardId={boardId} />;
}
