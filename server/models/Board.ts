import mongoose, { Schema, type HydratedDocument, type InferSchemaType } from "mongoose";

const boardSchema = new Schema(
  {
    workspaceId: { type: Schema.Types.ObjectId, ref: "Workspace", required: true, index: true },
    title: { type: String, required: true, trim: true },
    background: { type: String, required: true },
    backgroundImage: { type: String, default: "" },
    description: { type: String, default: "" },
    closed: { type: Boolean, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    memberIds: { type: [{ type: Schema.Types.ObjectId, ref: "User" }], default: [] },
    viewerIds: { type: [{ type: Schema.Types.ObjectId, ref: "User" }], default: [] },
    managerIds: { type: [{ type: Schema.Types.ObjectId, ref: "User" }], default: [] },
    emergencyLogs: {
      type: [
        {
          id: { type: String, required: true },
          userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
          userName: { type: String, default: "" },
          fromWhom: { type: String, default: "" },
          note: { type: String, default: "" },
          startedAt: { type: String, default: "" },
          minutes: { type: Number, required: true },
          createdAt: { type: String, required: true },
          shifted: {
            type: [
              {
                cardId: { type: String, required: true },
                title: { type: String, default: "" },
                fromDue: { type: String, default: "" },
                toDue: { type: String, default: "" },
              },
            ],
            default: [],
          },
        },
      ],
      default: [],
    },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
);

export type BoardDoc = HydratedDocument<InferSchemaType<typeof boardSchema>>;
export const BoardModel =
  (mongoose.models.Board as mongoose.Model<InferSchemaType<typeof boardSchema>>) ||
  mongoose.model("Board", boardSchema);
