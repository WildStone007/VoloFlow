import express from 'express'
import pool from '../db/db.js'

const router = express.Router()

// List clients
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT c.*, COUNT(q.id)::int AS quote_count
      FROM clients c
      LEFT JOIN quotes q ON q.client_id = c.id
      GROUP BY c.id
      ORDER BY c.created_at DESC
    `)

    res.json({ success: true, clients: result.rows })
  } catch (error) {
    res.status(500).json({ success: false, message: error.message })
  }
})

// Create client
router.post('/', async (req, res) => {
  const { name, email, phone, company, notes } = req.body

  if (!name?.trim()) {
    return res.status(400).json({ success: false, message: 'Client name is required' })
  }

  try {
    const result = await pool.query(
      `INSERT INTO clients (name, email, phone, company, notes)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [name.trim(), email || null, phone || null, company || null, notes || null]
    )

    res.status(201).json({ success: true, client: result.rows[0] })
  } catch (error) {
    res.status(500).json({ success: false, message: error.message })
  }
})

// Update client
router.put('/:id', async (req, res) => {
  const { name, email, phone, company, notes } = req.body

  try {
    const result = await pool.query(
      `UPDATE clients
       SET name=$1, email=$2, phone=$3, company=$4, notes=$5
       WHERE id=$6 RETURNING *`,
      [name, email || null, phone || null, company || null, notes || null, req.params.id]
    )

    if (!result.rows.length) {
      return res.status(404).json({ success: false, message: 'Client not found' })
    }

    res.json({ success: true, client: result.rows[0] })
  } catch (error) {
    res.status(500).json({ success: false, message: error.message })
  }
})

export default router
