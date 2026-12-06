const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
// Corrigé : ../middleware/auth (export nommé { authenticate }) et
// ../db (export nommé { pool }) ne correspondent au pattern d'AUCUN autre
// fichier de l'app. Partout ailleurs, on utilise le middleware partagé par
// défaut et le pool exporté directement — ce fichier utilisait un pattern
// différent qui provoque soit un crash au démarrage (module introuvable),
// soit un pool `undefined` à l'exécution.
const authenticateToken = require('../middleware/authMiddleware');
const pool = require('../db');
const { getProjectVisibility, projectVisibilityClause } = require('../utils/projectVisibility');

const router = express.Router();
const uploadDir = path.resolve(__dirname, '../uploads/documents');
const maxFileSize = 50 * 1024 * 1024;

const receiveUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxFileSize },
}).single('file');
const allowedCategories = ['Contract', 'Blueprint', 'Permit', 'Pictures', 'Report', 'Other'];

function categorizeDocument(fileName) {
  const extension = path.extname(fileName).toLowerCase();
  if (['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp', '.tif', '.tiff', '.svg'].includes(extension)) {
    return 'Pictures';
  }

  const normalizedName = fileName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[_-]+/g, ' ')
    .toLowerCase();

  if (/\b(picture|pictures|photo|photos|image|images)\b/.test(normalizedName)) return 'Pictures';
  if (/\b(contract|contrat|agreement|accord)\b/.test(normalizedName)) return 'Contract';
  if (/\b(blueprint|plan|drawing|design|architectural|schema)\b/.test(normalizedName)) return 'Blueprint';
  if (/\b(permit|permis|authorization|autorisation|license|licence)\b/.test(normalizedName)) return 'Permit';
  if (/\b(report|rapport|audit|inspection|progress)\b/.test(normalizedName)) return 'Report';
  return 'Other';
}

function handleUpload(req, res, next) {
  receiveUpload(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      return res.status(status).json({
        error: err.code === 'LIMIT_FILE_SIZE'
          ? 'The file exceeds the 50 MB upload limit'
          : err.message,
      });
    }
    if (err) return next(err);
    next();
  });
}

function getLegacyFilePath(filePath) {
  if (typeof filePath !== 'string' || !filePath) return null;

  const resolvedPath = path.resolve(filePath);
  const relativePath = path.relative(uploadDir, resolvedPath);
  if (
    !relativePath
    || relativePath === '..'
    || relativePath.startsWith(`..${path.sep}`)
    || path.isAbsolute(relativePath)
  ) {
    return null;
  }
  return resolvedPath;
}

// GET /api/documents/project/:projectId
router.get('/project/:projectId', authenticateToken, async (req, res) => {
  const { projectId } = req.params;
  try {
    const result = await pool.query(
      `SELECT d.id, d.project_id, d.name, d.category, d.file_path, d.file_size,
              d.created_at, d.updated_at, u.name as uploaded_by
       FROM documents d 
       LEFT JOIN users u ON d.uploaded_by = u.id 
       WHERE d.project_id = $1 
       ORDER BY d.created_at DESC`,
      [projectId]
    );
    res.json(result.rows.map(({ file_path, ...document }) => ({
      ...document,
      download_name: `${document.name}${path.extname(file_path || '')}`,
    })));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch documents' });
  }
});

// GET /api/documents/:id/download
router.get('/:id/download', authenticateToken, async (req, res) => {
  const documentId = Number(req.params.id);
  if (!Number.isInteger(documentId) || documentId < 1) {
    return res.status(400).json({ error: 'Invalid document ID' });
  }

  try {
    const { seesAll, userId } = await getProjectVisibility(req.user.id);
    const { rows } = await pool.query(
      `SELECT d.name, d.file_path, d.file_data
       FROM documents d
       JOIN projects p ON p.id = d.project_id
       WHERE d.id = $1 AND ${projectVisibilityClause(2, 3)}`,
      [documentId, seesAll, userId]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Document not found' });

    const document = rows[0];
    const extension = path.extname(document.file_path || '');
    const downloadName = path.basename(`${document.name}${extension}`);
    if (document.file_data !== null) {
      res.attachment(downloadName);
      return res.send(document.file_data);
    }

    const filePath = getLegacyFilePath(document.file_path);
    if (!filePath) {
      return res.status(404).json({ error: 'This document file is no longer available. Please upload it again.' });
    }

    res.download(filePath, downloadName, (err) => {
      if (err) {
        console.error('Failed to download document:', err);
        if (!res.headersSent) {
          const isMissing = err.code === 'ENOENT';
          res.status(isMissing ? 404 : 500).json({
            error: isMissing
              ? 'This document file is no longer available. Please upload it again.'
              : 'Failed to download document',
          });
        }
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to download document' });
  }
});

// POST /api/documents/upload
router.post('/upload', authenticateToken, handleUpload, async (req, res) => {
  const { project_id, name } = req.body;
  const file = req.file;
  if (!file) return res.status(400).json({ error: 'No file uploaded' });

  const projectId = Number(project_id);
  const documentName = typeof name === 'string' ? name.trim() : '';
  const category = req.body.category === undefined || req.body.category === ''
    ? categorizeDocument(file.originalname)
    : req.body.category;

  if (!Number.isInteger(projectId) || projectId < 1 || !documentName || !allowedCategories.includes(category)) {
    return res.status(400).json({ error: 'A valid project, document name, and category are required' });
  }

  try {
    const extension = path.extname(file.originalname);
    const storedFilename = `${Date.now()}-${crypto.randomBytes(12).toString('hex')}${extension}`;
    const result = await pool.query(
      `INSERT INTO documents (project_id, name, category, file_path, file_size, uploaded_by, file_data)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, project_id, name, category, file_size, uploaded_by, created_at`,
      [projectId, documentName, category, storedFilename, file.size, req.user.id, file.buffer]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to save document metadata' });
  }
});

// DELETE /api/documents/:id
router.delete('/:id', authenticateToken, async (req, res) => {
  const { id } = req.params;
  try {
    const { rows } = await pool.query(
      'SELECT file_path, file_data IS NULL AS is_legacy_file FROM documents WHERE id = $1',
      [id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Document not found' });
    await pool.query('DELETE FROM documents WHERE id = $1', [id]);
    if (rows[0].is_legacy_file) {
      const filePath = getLegacyFilePath(rows[0].file_path);
      if (filePath) fs.unlink(filePath, (err) => {
        if (err && err.code !== 'ENOENT') console.error('Failed to remove legacy document file:', err);
      });
    }
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete document' });
  }
});

module.exports = router;