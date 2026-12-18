import express from "express";
import taskDiscussionController from "../controller/taskdiscussion.controller.js";
import { verifyToken } from "../../../middleware/auth.js";
import { uploadDocument } from "../../../middleware/uploadDocument.js";

const router = express.Router();

// Allow all authenticated users (employees/admins) to discuss
router.post(
    "/:task_id",
    verifyToken(),
    ...uploadDocument("document"),
    taskDiscussionController.addDiscussion
);

router.get(
    "/:task_id",
    verifyToken(),
    taskDiscussionController.getDiscussions
);

router.delete(
    "/:id",
    verifyToken(["Admin", "Super Admin"]), // Only allow admins to delete for now
    taskDiscussionController.deleteDiscussion
);

export default router;
