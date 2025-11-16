import { Router } from 'express';
import { ApiDatabase } from '../models/database';
import {
  commentSchema,
  deleteCommentParamsSchema,
  idParamSchema,
  updateStatusSchema,
  validateBody,
  validateParams,
  validateQuery,
  vulnerabilityListSchema,
} from '../middleware/validation';
import { asyncHandler, NotFoundError } from '../middleware/errorHandler';

const router = Router();
const db = new ApiDatabase();

router.get(
  '/',
  validateQuery(vulnerabilityListSchema),
  asyncHandler(async (req: any, res: any) => {
    const result = await db.getVulnerabilities(req.query);
    res.json(result);
  })
);

router.get(
  '/:id',
  validateParams(idParamSchema),
  asyncHandler(async (req: any, res: any) => {
    const vulnerability = await db.getVulnerabilityById(parseInt(req.params.id));

    if (!vulnerability) {
      throw new NotFoundError('Vulnerability not found');
    }

    res.json(vulnerability);
  })
);

router.patch(
  '/:id/status',
  validateParams(idParamSchema),
  validateBody(updateStatusSchema),
  asyncHandler(async (req: any, res: any) => {
    const { status } = req.body;
    const success = await db.updateVulnerabilityStatus(parseInt(req.params.id), status);

    if (!success) {
      throw new NotFoundError('Vulnerability not found or no instances to update');
    }

    res.json({ message: 'Status updated successfully' });
  })
);

router.get(
  '/:id/comments',
  validateParams(idParamSchema),
  asyncHandler(async (req: any, res: any) => {
    const comments = await db.getVulnerabilityComments(parseInt(req.params.id));
    res.json(comments);
  })
);

router.post(
  '/:id/comments',
  validateParams(idParamSchema),
  validateBody(commentSchema),
  asyncHandler(async (req: any, res: any) => {
    const commentData = {
      vulnerability_id: parseInt(req.params.id),
      author: req.body.author,
      comment: req.body.comment,
      comment_type: req.body.comment_type,
    };

    const commentId = await db.addComment(commentData);
    res.status(201).json({ id: commentId, message: 'Comment added successfully' });
  })
);

router.delete(
  '/:id/comments/:commentId',
  validateParams(deleteCommentParamsSchema),
  asyncHandler(async (req: any, res: any) => {
    const vulnerabilityId = parseInt(req.params.id);
    const commentId = parseInt(req.params.commentId);

    const success = await db.deleteComment(commentId, vulnerabilityId);

    if (!success) {
      throw new NotFoundError('Comment not found');
    }

    res.json({ message: 'Comment deleted successfully' });
  })
);

router.get(
  '/:id/triage-info',
  validateParams(idParamSchema),
  asyncHandler(async (req: any, res: any) => {
    const triageInfo = await db.getVulnerabilityTriageInfo(parseInt(req.params.id));
    res.json(triageInfo || {});
  })
);

export default router;
