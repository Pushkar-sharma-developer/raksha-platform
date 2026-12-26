import express from 'express';
import { redactError } from '../config/env.js';
import { store } from '../db/store.js';
import { requireAuth } from '../middleware/auth.js';
import { isValidId, validateAssociateInput } from '../middleware/validators.js';

const router = express.Router();

router.get('/', async (_req, res) => {
  try {
    const list = await store.listAssociates();
    return res.json(list);
  } catch (err) {
    console.error('[List Associates Error]', redactError(err));
    return res.status(500).json({ error: 'Could not fetch associates.' });
  }
});

router.post('/', requireAuth('admin'), async (req, res) => {
  try {
    const validated = validateAssociateInput(req.body, false);
    if (validated.error) return res.status(400).json({ error: validated.error });

    const created = await store.createAssociate(validated.value);
    await store.createAuditLog({
      actorRole: 'admin',
      actorId: req.admin.username,
      actorName: req.admin.username,
      action: 'PARTNER_CREATED',
      targetType: 'associate',
      targetId: created._id,
      summary: `Added partner ${created.name} (${created.tier}).`
    });

    return res.status(201).json(created);
  } catch (err) {
    console.error('[Create Associate Error]', redactError(err));
    return res.status(500).json({ error: 'Could not add associate.' });
  }
});

router.patch('/:id', requireAuth('admin'), async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ error: 'Invalid associate ID.' });
    const validated = validateAssociateInput(req.body, true);
    if (validated.error) return res.status(400).json({ error: validated.error });

    const updated = await store.updateAssociate(req.params.id, validated.value);
    if (!updated) return res.status(404).json({ error: 'Associate not found.' });

    await store.createAuditLog({
      actorRole: 'admin',
      actorId: req.admin.username,
      actorName: req.admin.username,
      action: 'PARTNER_UPDATED',
      targetType: 'associate',
      targetId: updated._id,
      summary: `Updated partner ${updated.name}.`
    });

    return res.json(updated);
  } catch (err) {
    console.error('[Update Associate Error]', redactError(err));
    return res.status(500).json({ error: 'Could not update associate.' });
  }
});

router.delete('/:id', requireAuth('admin'), async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ error: 'Invalid associate ID.' });
    const existing = await store.findAssociateById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Associate not found.' });

    await store.deleteAssociate(req.params.id);
    await store.createAuditLog({
      actorRole: 'admin',
      actorId: req.admin.username,
      actorName: req.admin.username,
      action: 'PARTNER_DELETED',
      targetType: 'associate',
      targetId: req.params.id,
      summary: `Removed partner ${existing.name}.`
    });

    return res.json({ ok: true });
  } catch (err) {
    console.error('[Delete Associate Error]', redactError(err));
    return res.status(500).json({ error: 'Could not delete associate.' });
  }
});

export default router;
