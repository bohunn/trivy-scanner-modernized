import { Router } from 'express';
import { scanRepository } from '../repositories';
import { idParamSchema, validateParams } from '../middleware/validation';
import { asyncHandler, NotFoundError } from '../middleware/errorHandler';

const router = Router();

router.get(
  '/',
  asyncHandler(async (req: any, res: any) => {
    const limit = req.query.limit ? parseInt(req.query.limit as string) : 20;
    const scans = await scanRepository.getScans(limit);
    res.json(scans);
  })
);

router.get(
  '/:id',
  validateParams(idParamSchema),
  asyncHandler(async (req: any, res: any) => {
    const scan = await scanRepository.getScanById(parseInt(req.params.id));

    if (!scan) {
      throw new NotFoundError('Scan not found');
    }

    res.json(scan);
  })
);

export default router;