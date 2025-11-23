import { Router } from 'express';
import { vulnerabilityRepository, commentRepository } from '../repositories';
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
import { TypedRequest, TypedResponse, VulnerabilityFilters, PaginatedResponse, SuccessResponse } from '../types/express';

const router = Router();

router.get(
  '/',
  validateQuery(vulnerabilityListSchema),
  asyncHandler(async (req: TypedRequest<any, VulnerabilityFilters>, res: TypedResponse<PaginatedResponse<any>>) => {
    const result = await vulnerabilityRepository.getVulnerabilities(req.query);
    res.json(result);
  })
);

router.get(
  '/:id',
  validateParams(idParamSchema),
  asyncHandler(async (req: TypedRequest<any, any, { id: string }>, res: TypedResponse) => {
    const vulnerability = await vulnerabilityRepository.getVulnerabilityById(parseInt(req.params.id));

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
  asyncHandler(async (req: TypedRequest<any, any, { id?: string; vulnerabilityId?: string; commentId?: string }>, res: TypedResponse<SuccessResponse>) => {
    const { status } = req.body;
    const success = await vulnerabilityRepository.updateVulnerabilityStatus(
      parseInt(req.params.id),
      status
    );

    if (!success) {
      throw new NotFoundError('Vulnerability not found or no instances to update');
    }

    res.json({ message: `Vulnerability status updated to ${status}` });
  })
);

router.get(
  '/:id/triage-info',
  validateParams(idParamSchema),
  asyncHandler(async (req: TypedRequest<any, any, { id?: string; vulnerabilityId?: string; commentId?: string }>, res: TypedResponse<SuccessResponse>) => {
    const triageInfo = await vulnerabilityRepository.getVulnerabilityTriageInfo(
      parseInt(req.params.id)
    );
    res.json(triageInfo || {});
  })
);

// Comment endpoints
router.get(
  '/:id/comments',
  validateParams(idParamSchema),
  asyncHandler(async (req: TypedRequest<any, any, { id?: string; vulnerabilityId?: string; commentId?: string }>, res: TypedResponse<SuccessResponse>) => {
    const comments = await commentRepository.getVulnerabilityComments(parseInt(req.params.id));
    res.json(comments);
  })
);

router.post(
  '/:id/comments',
  validateParams(idParamSchema),
  validateBody(commentSchema),
  asyncHandler(async (req: TypedRequest<any, any, { id?: string; vulnerabilityId?: string; commentId?: string }>, res: TypedResponse<SuccessResponse>) => {
    const comment = {
      vulnerability_id: parseInt(req.params.id),
      author: req.body.author,
      comment: req.body.comment,
      comment_type: req.body.comment_type,
    };

    const commentId = await commentRepository.addComment(comment);
    res.status(201).json({ id: commentId, message: 'Comment added successfully' });
  })
);

router.delete(
  '/:vulnerabilityId/comments/:commentId',
  validateParams(deleteCommentParamsSchema),
  asyncHandler(async (req: TypedRequest<any, any, { id?: string; vulnerabilityId?: string; commentId?: string }>, res: TypedResponse<SuccessResponse>) => {
    const success = await commentRepository.deleteComment(
      parseInt(req.params.commentId),
      parseInt(req.params.vulnerabilityId)
    );

    if (!success) {
      throw new NotFoundError('Comment not found');
    }

    res.json({ message: 'Comment deleted successfully' });
  })
);

// Auto-resolution endpoints
router.post(
  '/auto-resolve',
  asyncHandler(async (req: TypedRequest<any, any, { id?: string; vulnerabilityId?: string; commentId?: string }>, res: TypedResponse<SuccessResponse>) => {
    const { gracePeriodDays = 30, dryRun = false } = req.body;
    const result = await vulnerabilityRepository.autoResolveVulnerabilities(
      gracePeriodDays,
      dryRun
    );
    res.json(result);
  })
);

router.post(
  '/:id/reopen',
  validateParams(idParamSchema),
  asyncHandler(async (req: TypedRequest<any, any, { id?: string; vulnerabilityId?: string; commentId?: string }>, res: TypedResponse<SuccessResponse>) => {
    const success = await vulnerabilityRepository.reopenAutoResolvedVulnerability(
      parseInt(req.params.id)
    );

    if (!success) {
      throw new NotFoundError(
        'Vulnerability not found or not auto-resolved'
      );
    }

    res.json({ message: 'Vulnerability reopened successfully' });
  })
);

export default router;