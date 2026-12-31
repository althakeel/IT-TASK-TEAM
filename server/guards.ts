import { isAdminEmail } from "./admin";
import { isBoardViewer } from "./access";
import { HttpError } from "./http";
import { BoardModel, type BoardDoc, type UserDoc } from "./models";

export function assertAdmin(user: { email: string }): void {
  if (!isAdminEmail(user.email)) throw new HttpError(403, "Only the admin can do that.");
}

export function canSeeEveryCard(user: { email: string }): boolean {
  return isAdminEmail(user.email);
}

export function isAssigned(assigneeIds: Iterable<unknown>, userId: string): boolean {
  for (const id of assigneeIds) {
    if (String(id) === userId) return true;
  }
  return false;
}

export function canViewCard(
  user: { _id: unknown; email: string },
  card: {
    assigneeIds?: Iterable<unknown> | null;
    createdBy?: unknown;
    approval?: string | null;
    handoff?: { fromUserId?: unknown } | null;
  },
  board?: { viewerIds?: unknown[] | null } | null,
): boolean {
  if (canSeeEveryCard(user)) return true;
  if (board && isBoardViewer(user, board)) return true;
  const userId = String(user._id);
  if (isAssigned(card.assigneeIds || [], userId)) return true;
  if (card.handoff && String(card.handoff.fromUserId || "") === userId) return true;
  const approval = card.approval || null;
  if (approval === "pending" || approval === "rejected") return String(card.createdBy || "") === userId;
  return false;
}

export function assertCanViewCard(
  user: UserDoc,
  card: {
    assigneeIds?: Iterable<unknown> | null;
    createdBy?: unknown;
    approval?: string | null;
    handoff?: { fromUserId?: unknown } | null;
  },
  board?: { viewerIds?: unknown[] | null } | null,
): void {
  if (!canViewCard(user, card, board)) throw new HttpError(404, "Card not found.");
}

export async function assertBoardOpen(boardId: string): Promise<BoardDoc> {
  const board = await BoardModel.findById(boardId);
  if (!board) throw new HttpError(404, "Board not found.");
  if (board.closed) throw new HttpError(403, "This board is closed.");
  return board;
}
