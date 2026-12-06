const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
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

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, '../uploads/documents');
    if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, unique + '-' + file.originalname);
  }
});
const upload = multer({ storage });

// GET /api/documents/project/:projectId
router.get('/project/:projectId', authenticateToken, async (req, res) => {
  const { projectId } = req.params;
  try {
    const result = await pool.query(
      `SELECT d.*, u.name as uploaded_by 
       FROM documents d 
       LEFT JOIN users u ON d.uploaded_by = u.id 
       WHERE d.project_id = $1 
       ORDER BY d.created_at DESC`,
      [projectId]
    );
    res.json(result.rows.map(({ file_path, ...document }) => ({
      ...document,
      download_name: `${document.name}${path.extname(file_path)}`,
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
      `SELECT d.name, d.file_path
       FROM documents d
       JOIN projects p ON p.id = d.project_id
       WHERE d.id = $1 AND ${projectVisibilityClause(2, 3)}`,
      [documentId, seesAll, userId]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Document not found' });

    const document = rows[0];
    const uploadDir = path.resolve(__dirname, '../uploads/documents');
    const filePath = path.resolve(document.file_path);
    const relativePath = path.relative(uploadDir, filePath);
    if (
      !relativePath
      || relativePath === '..'
      || relativePath.startsWith(`..${path.sep}`)
      || path.isAbsolute(relativePath)
    ) {
      return res.status(404).json({ error: 'Document file not found' });
    }

    const extension = path.extname(filePath);
    const downloadName = path.basename(`${document.name}${extension}`);
    res.download(filePath, downloadName, (err) => {
      if (err) {
        console.error('Failed to download document:', err);
        if (!res.headersSent) {
          res.status(err.code === 'ENOENT' ? 404 : 500).json({ error: 'Failed to download document' });
        }
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to download document' });
  }
});

// POST /api/documents/upload
router.post('/upload', authenticateToken, upload.single('file'), async (req, res) => {
  const { project_id, name, category } = req.body;
  const file = req.file;
  if (!file) return res.status(400).json({ error: 'No file uploaded' });

  const projectId = Number(project_id);
  const documentName = typeof name === 'string' ? name.trim() : '';
  const allowedCategories = ['Contract', 'Blueprint', 'Permit', 'Report', 'Other'];

  if (!Number.isInteger(projectId) || projectId < 1 || !documentName || !allowedCategories.includes(category)) {
    fs.unlink(file.path, (err) => {
      if (err) console.error('Failed to remove invalid document upload:', err);
    });
    return res.status(400).json({ error: 'A valid project, document name, and category are required' });
  }

  try {
    const result = await pool.query(
      `INSERT INTO documents (project_id, name, category, file_path, file_size, uploaded_by)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [projectId, documentName, category, file.path, file.size, req.user.id]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error(err);
    fs.unlink(file.path, (unlinkErr) => {
      if (unlinkErr) console.error('Failed to remove document after metadata save failed:', unlinkErr);
    });
    res.status(500).json({ error: 'Failed to save document metadata' });
  }
});

// DELETE /api/documents/:id
router.delete('/:id', authenticateToken, async (req, res) => {
  const { id } = req.params;
  try {
    // First get file path to delete from disk
    const { rows } = await pool.query('SELECT file_path FROM documents WHERE id = $1', [id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Document not found' });
    const filePath = rows[0].file_path;
    await pool.query('DELETE FROM documents WHERE id = $1', [id]);
    fs.unlink(filePath, () => {}); // ignore errors
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete document' });
  }
});

module.exports = router;