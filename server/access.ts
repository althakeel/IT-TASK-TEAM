import type { Request } from "express";
import mongoose from "mongoose";
import type { Role } from "../shared/types";
import { HttpError } from "./http";
import { mongoReady } from "./db";
import { verifyFirebaseToken } from "./firebase";
import { isAdminEmail } from "./admin";
import { BoardModel, type BoardDoc, MembershipModel, type MembershipDoc, UserModel, type UserDoc, WorkspaceModel, type WorkspaceDoc } from "./models";
import { deletedDate } from "./trash";

export function canAccessBoard(
  user: { _id: unknown; email: string },
  board: { memberIds?: unknown[] | null; createdBy?: unknown },
): boolean {
  if (isAdminEmail(user.email)) return true;
  const userId = String(user._id);
  if ((board.memberIds || []).some((id) => String(id) === userId)) return true;
  return Boolean(board.createdBy) && String(board.createdBy) === userId;
}

export function isBoardViewer(user: { _id: unknown; email: string }, board: { viewerIds?: unknown[] | null }): boolean {
  if (isAdminEmail(user.email)) return false;
  const userId = String(user._id);
  return (board.viewerIds || []).some((id) => String(id) === userId);
}

export function assertCanEditBoard(user: { _id: unknown; email: string }, board: { viewerIds?: unknown[] | null }): void {
  if (isBoardViewer(user, board)) throw new HttpError(403, "You can view this board, but you cannot change it.");
}

const rank: Record<Role, number> = { member: 1, manager: 2, admin: 3, owner: 4 };

export function isBoardManager(
  user: { _id: unknown; email: string },
  board: { managerIds?: unknown[] | null; viewerIds?: unknown[] | null },
): boolean {
  if (isAdminEmail(user.email)) return true;
  if (isBoardViewer(user, board)) return false;
  const userId = String(user._id);
  return (board.managerIds || []).some((id) => String(id) === userId);
}

export function canManageBoard(
  user: { _id: unknown; email: string },
  role: Role | string | undefined,
  board: { managerIds?: unknown[] | null; viewerIds?: unknown[] | null },
): boolean {
  if (isAdminEmail(user.email)) return true;
  if (isBoardViewer(user, board)) return false;
  if (isBoardManager(user, board)) return true;
  return role === "manager" || role === "admin" || role === "owner";
}

export function canGiveTasks(
  user: { _id?: unknown; email: string },
  role: Role | string | undefined,
  board?: { managerIds?: unknown[] | null; viewerIds?: unknown[] | null },
): boolean {
  if (isAdminEmail(user.email)) return true;
  if (board && user._id && isBoardViewer(user as { _id: unknown; email: string }, board)) return false;
  if (board && user._id && isBoardManager(user as { _id: unknown; email: string }, board)) return true;
  return role === "manager" || role === "admin" || role === "owner";
}

export function roleAtLeast(role: Role, min: Role): boolean {
  return rank[role] >= rank[min];
}

export async function requireUser(req: Request): Promise<UserDoc> {
  if (!mongoReady()) {
    throw new HttpError(503, "Database is not connected. Set MONGODB_URI in .env.local and restart the API.");
  }
  const header = req.header("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice("Bearer ".length).trim() : "";
  if (!token) throw new HttpError(401, "Sign in required.");
  const decoded = await verifyFirebaseToken(token);
  const user = await UserModel.findOne({ firebaseUid: decoded.uid });
  if (!user) throw new HttpError(401, "Account is not ready yet. Refresh the page and try again.");
  return user;
}

export async function requireWorkspace(userId: string, workspaceId: string, min: Role = "member") {
  if (!mongoose.isValidObjectId(workspaceId)) throw new HttpError(400, "Invalid workspace.");
  const workspace = await WorkspaceModel.findById(workspaceId);
  if (!workspace || deletedDate(workspace)) throw new HttpError(404, "Workspace not found.");
  const membership = await MembershipModel.findOne({ workspaceId, userId, status: "active" });
  if (!membership) throw new HttpError(403, "You are not a member of this workspace.");
  if (!roleAtLeast(membership.role as Role, min)) {
    throw new HttpError(403, "You do not have permission to do that.");
  }
  return { workspace: workspace as WorkspaceDoc, membership: membership as MembershipDoc };
}

export async function requireBoard(userId: string, boardId: string, min: Role = "member") {
  if (!mongoose.isValidObjectId(boardId)) throw new HttpError(400, "Invalid board.");
  const board = await BoardModel.findById(boardId);
  if (!board || deletedDate(board)) throw new HttpError(404, "Board not found.");
  const access = await requireWorkspace(userId, String(board.workspaceId), min);
  const user = await UserModel.findById(userId);
  if (!user || !canAccessBoard(user, board)) throw new HttpError(403, "You do not have access to this board.");
  return { board: board as BoardDoc, ...access };
}

export async function grantBoardAccess(userId: string, boardIds: unknown[]): Promise<void> {
  for (const boardId of boardIds) {
    const board = await BoardModel.findById(boardId);
    if (!board) continue;
    const ids = (board.memberIds || []).map((id) => String(id));
    const creatorId = board.createdBy ? String(board.createdBy) : "";
    if (creatorId && !ids.includes(creatorId)) ids.push(creatorId);
    if (!ids.includes(userId)) ids.push(userId);
    board.set(
      "memberIds",
      ids.map((id) => new mongoose.Types.ObjectId(id)),
    );
    await board.save();
  }
}
