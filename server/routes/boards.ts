import { Router } from "express";
import { BOARD_BACKGROUNDS } from "../../shared/types";
import { randomUUID } from "crypto";
import { adminEmail, isAdminEmail } from "../admin";
import { assertCanEditBoard, requireBoard, requireUser, requireWorkspace } from "../access";
import { assertAdmin, canViewCard } from "../guards";
import { asyncHandler, bodyOf, HttpError, param } from "../http";
import { BoardModel, CardModel, ListModel, MembershipModel, UserModel } from "../models";
import { notifyUsers } from "../notify";
import { emitBoard } from "../realtime";
import { boardJson, cardJson, emergencyLogsJson, listJson, membershipsForWorkspace } from "../serialize";
import { deletedDate } from "../trash";
import { assertBackground, assertBoardBackdrop, cleanName, optionalText, parseDueDate } from "../validate";

export const boardRouter = Router();

boardRouter.post(
  "/workspaces/:workspaceId/boards",
  asyncHandler(async (req, res) => {
    const user = await requireUser(req);
    assertAdmin(user);
    const workspaceId = param(req.params.workspaceId);
    await requireWorkspace(String(user._id), workspaceId);
    const body = bodyOf(req);
    const title = cleanName(body.title, "Board title", 120);
    const background = body.background === undefined ? BOARD_BACKGROUNDS[0].color : assertBackground(body.background);
    const backgroundImage = body.backgroundImage === undefined ? "" : assertBoardBackdrop(body.backgroundImage);
    const memberIds = await resolveBoardMembers(workspaceId, body.memberIds, String(user._id));
    const viewerIds = resolveBoardViewers(body.viewerIds, memberIds, String(user._id));
    const managerIds = resolveBoardManagers(body.managerIds, memberIds, viewerIds, String(user._id));
    const board = await BoardModel.create({
      workspaceId,
      title,
      background,
      backgroundImage,
      createdBy: user._id,
      memberIds,
      viewerIds,
      managerIds,
    });
    res.status(201).json(boardJson(board));
  }),
);

boardRouter.get(
  "/boards/:boardId",
  asyncHandler(async (req, res) => {
    const user = await requireUser(req);
    const { board, membership } = await requireBoard(String(user._id), param(req.params.boardId));
    const [lists, allCards, members] = await Promise.all([
      ListModel.find({ boardId: board._id, deletedAt: null }).sort({ position: 1 }),
      CardModel.find({ boardId: board._id, deletedAt: null }).sort({ position: 1 }),
      membershipsForWorkspace(String(board.workspaceId), false),
    ]);
    const cards = allCards.filter((card) => canViewCard(user, card, board));
    res.json({
      board: boardJson(board),
      role: membership.role,
      members,
      emergencyLogs: isAdminEmail(user.email) ? emergencyLogsJson(board) : [],
      lists: lists.map((list) =>
        listJson(
          list,
          cards.filter((card) => String(card.listId) === String(list._id)).map((card) => cardJson(card)),
        ),
      ),
    });
  }),
);

boardRouter.patch(
  "/boards/:boardId",
  asyncHandler(async (req, res) => {
    const user = await requireUser(req);
    assertAdmin(user);
    const { board } = await requireBoard(String(user._id), param(req.params.boardId));
    const body = bodyOf(req);
    if (body.title !== undefined) board.title = cleanName(body.title, "Board title", 120);
    if (body.background !== undefined) board.background = assertBackground(body.background);
    if (body.backgroundImage !== undefined) board.backgroundImage = assertBoardBackdrop(body.backgroundImage);
    if (body.description !== undefined) board.description = optionalText(body.description, 400) ?? "";
    if (body.closed !== undefined) {
      if (typeof body.closed !== "boolean") throw new HttpError(400, "Closed must be true or false.");
      board.closed = body.closed;
    }
    if (body.memberIds !== undefined) {
      board.set("memberIds", await resolveBoardMembers(String(board.workspaceId), body.memberIds, String(user._id)));
    }
    if (body.viewerIds !== undefined || body.memberIds !== undefined || body.managerIds !== undefined) {
      const memberIds = (board.memberIds || []).map((id) => String(id));
      const viewerIds = resolveBoardViewers(body.viewerIds ?? board.viewerIds, memberIds, String(user._id));
      board.set("viewerIds", viewerIds);
      board.set("managerIds", resolveBoardManagers(body.managerIds ?? board.managerIds, memberIds, viewerIds, String(user._id)));
    }
    if (
      body.title === undefined &&
      body.background === undefined &&
      body.backgroundImage === undefined &&
      body.description === undefined &&
      body.closed === undefined &&
      body.memberIds === undefined &&
      body.viewerIds === undefined &&
      body.managerIds === undefined
    ) {
      throw new HttpError(400, "Nothing to update.");
    }
    await board.save();
    const dto = boardJson(board);
    emitBoard(String(board._id), "board:updated", { board: dto });
    res.json(dto);
  }),
);

boardRouter.delete(
  "/boards/:boardId",
  asyncHandler(async (req, res) => {
    const user = await requireUser(req);
    assertAdmin(user);
    const { board } = await requireBoard(String(user._id), param(req.params.boardId));
    if (!board.closed) throw new HttpError(400, "Close the board in settings before deleting it.");
    board.set("deletedAt", new Date());
    await board.save();
    res.json({ ok: true });
  }),
);

async function resolveBoardMembers(workspaceId: string, raw: unknown, creatorId: string) {
  if (!Array.isArray(raw) || raw.length === 0) throw new HttpError(400, "Choose at least one person who can open this board.");
  const ids = [...new Set(raw.map((value) => String(value)))];
  if (!ids.includes(creatorId)) ids.push(creatorId);
  const memberships = await MembershipModel.find({ workspaceId, status: "active", userId: { $in: ids } }).select("userId");
  const allowed = new Set(memberships.map((row) => String(row.userId)));
  const admin = await UserModel.findOne({ email: (process.env.ADMIN_EMAIL || "althakeel.com@gmail.com").trim().toLowerCase() }).select("_id");
  if (admin) allowed.add(String(admin._id));
  const memberIds = ids.filter((id) => allowed.has(id));
  if (memberIds.length === 0) throw new HttpError(400, "Choose at least one person who can open this board.");
  return memberIds;
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function addMinutesToDue(due: string, minutes: number): string {
  const [year, month, day] = due.slice(0, 10).split("-").map(Number);
  const hh = due.length > 10 ? Number(due.slice(11, 13)) : 23;
  const mm = due.length > 10 ? Number(due.slice(14, 16)) : 59;
  const date = new Date(year, month - 1, day, hh || 0, mm || 0, 0, 0);
  date.setMinutes(date.getMinutes() + minutes);
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

function isOpenAssignedTask(card: { approval?: string | null; handoff?: { status?: string } | null }): boolean {
  if (card.approval === "finalized") return false;
  if (card.handoff?.status === "approved") return false;
  return true;
}

boardRouter.post(
  "/boards/:boardId/emergency",
  asyncHandler(async (req, res) => {
    const user = await requireUser(req);
    const { board } = await requireBoard(String(user._id), param(req.params.boardId));
    if (board.closed) throw new HttpError(403, "This board is closed.");
    assertCanEditBoard(user, board);
    if (isAdminEmail(user.email)) throw new HttpError(403, "Members send emergency work from this form.");
    const body = bodyOf(req);
    const fromWhom = typeof body.fromWhom === "string" ? body.fromWhom.trim().slice(0, 120) : "";
    const note = typeof body.note === "string" ? body.note.trim().slice(0, 2000) : "";
    const startedAt = parseDueDate(body.startedAt);
    const minutes = typeof body.minutes === "number" ? Math.round(body.minutes) : Number(body.minutes);
    if (!fromWhom) throw new HttpError(400, "Write who gave you this work.");
    if (!note) throw new HttpError(400, "Write what the emergency work was.");
    if (!startedAt || startedAt.length < 16) throw new HttpError(400, "Choose the date and time.");
    if (!Number.isFinite(minutes) || minutes < 1 || minutes > 24 * 60) {
      throw new HttpError(400, "Enter how many minutes this took.");
    }

    const cards = await CardModel.find({
      boardId: board._id,
      deletedAt: null,
      assigneeIds: user._id,
    });
    const shifted: { cardId: string; title: string; fromDue: string; toDue: string }[] = [];
    const updatedCards = [];
    for (const card of cards) {
      if (deletedDate(card) || !isOpenAssignedTask(card) || !card.dueDate) continue;
      const fromDue = String(card.dueDate);
      const toDue = addMinutesToDue(fromDue, minutes);
      card.dueDate = toDue;
      card.history.push({
        id: randomUUID(),
        action: "Emergency time added",
        actorId: user._id,
        actorName: user.name || user.email,
        detail: `Timeline moved by ${minutes} min, from ${fromDue} to ${toDue}.`,
        createdAt: new Date().toISOString(),
      });
      await card.save();
      const dto = cardJson(card);
      updatedCards.push(dto);
      emitBoard(dto.boardId, "card:updated", { card: dto });
      shifted.push({ cardId: dto.id, title: dto.title, fromDue, toDue });
    }

    const log = {
      id: randomUUID(),
      userId: user._id,
      userName: user.name || user.email,
      fromWhom,
      note,
      startedAt,
      minutes,
      createdAt: new Date().toISOString(),
      shifted,
    };
    const logs = [...(board.emergencyLogs || [])];
    logs.push(log as (typeof logs)[number]);
    board.set("emergencyLogs", logs);
    await board.save();

    const admin = await UserModel.findOne({ email: adminEmail() }).select("_id");
    if (admin) {
      const shiftText =
        shifted.length > 0
          ? ` Existing task time moved by ${minutes} min.`
          : " No open timed task was moved.";
      await notifyUsers({
        recipientIds: [String(admin._id)],
        actorId: String(user._id),
        title: "Emergency work",
        body: `${user.name || user.email} logged ${minutes} min emergency from ${fromWhom}: ${note}.${shiftText}`,
        boardId: String(board._id),
        cardId: shifted[0]?.cardId || null,
      });
    }

    res.json({ shifted, cards: updatedCards });
  }),
);

function resolveBoardViewers(raw: unknown, memberIds: string[], creatorId: string) {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) throw new HttpError(400, "View-only people are invalid.");
  const allowed = new Set(memberIds);
  return [...new Set(raw.map((value) => String(value)))].filter((id) => allowed.has(id) && id !== creatorId);
}

function resolveBoardManagers(raw: unknown, memberIds: string[], viewerIds: string[], creatorId: string) {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) throw new HttpError(400, "Managers are invalid.");
  const allowed = new Set(memberIds);
  const viewers = new Set(viewerIds);
  return [...new Set(raw.map((value) => String(value)))].filter((id) => allowed.has(id) && !viewers.has(id) && id !== creatorId);
}
