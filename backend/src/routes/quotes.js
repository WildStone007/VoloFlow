import crypto from 'crypto'
import express from 'express'
import pool from '../db/db.js'

const router = express.Router()

// Generate public quotation link
router.post('/:id/share', async (req, res) => {
  try {
    const token = crypto.randomBytes(24).toString('hex')

    const result = await pool.query(
      `UPDATE quotes
       SET share_token = COALESCE(share_token, $1),
           updated_at = NOW()
       WHERE id = $2
       RETURNING share_token`,
      [token, req.params.id]
    )

    if (!result.rows.length) {
      return res.status(404).json({ success: false, message: 'Quote not found' })
    }

    res.json({
      success: true,
      share_token: result.rows[0].share_token,
      share_url: `http://localhost:5173/quote/${result.rows[0].share_token}`
    })
  } catch (error) {
    res.status(500).json({ success: false, message: error.message })
  }
})

// Public quote retrieval
router.get('/public/:token', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT q.*, c.name AS client_name,
       COALESCE(
         (SELECT json_agg(qi ORDER BY qi.id)
          FROM quote_items qi WHERE qi.quote_id = q.id),
         '[]'::json
       ) AS items
       FROM quotes q
       LEFT JOIN clients c ON c.id = q.client_id
       WHERE q.share_token = $1`,
      [req.params.token]
    )

    if (!result.rows.length) {
      return res.status(404).json({ success: false, message: 'Quote not found' })
    }

    res.json({ success: true, quote: result.rows[0] })
  } catch (error) {
    res.status(500).json({ success: false, message: error.message })
  }
})

// Public client response: Accept or Reject
router.patch('/public/:token/respond', async (req, res) => {
  const { status } = req.body

  if (!['Accepted', 'Rejected'].includes(status)) {
    return res.status(400).json({ success: false, message: 'Invalid response' })
  }

  try {
    const result = await pool.query(
      `UPDATE quotes
       SET status = $1, updated_at = NOW()
       WHERE share_token = $2
       AND status NOT IN ('Accepted', 'Rejected', 'Expired')
       RETURNING id, status`,
      [status, req.params.token]
    )

    if (!result.rows.length) {
      return res.status(404).json({
        success: false,
        message: 'Quote not found or no longer available for response'
      })
    }

    res.json({ success: true, message: `Quote ${status}`, quote: result.rows[0] })
  } catch (error) {
    res.status(500).json({ success: false, message: error.message })
  }
})

// List quotations
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT q.*, c.name AS client_name,
      COALESCE(
        (SELECT json_agg(qi ORDER BY qi.id)
         FROM quote_items qi WHERE qi.quote_id = q.id),
        '[]'::json
      ) AS items
      FROM quotes q
      LEFT JOIN clients c ON c.id = q.client_id
      ORDER BY q.created_at DESC
    `)

    res.json({ success: true, quotes: result.rows })
  } catch (error) {
    res.status(500).json({ success: false, message: error.message })
  }
})

// Create quotation
router.post('/', async (req, res) => {
  const client_id = req.body.client_id || null
  const title = req.body.title
  const items = req.body.items || []
  const discount = Number(req.body.discount || 0)
  const tax_rate = Number(req.body.tax_rate || 0)

  if (!title || !title.trim()) {
    return res.status(400).json({ success: false, message: 'Quote title is required' })
  }

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ success: false, message: 'At least one item is required' })
  }

  const subtotal = items.reduce(
    (sum, item) => sum + Number(item.quantity || 0) * Number(item.unit_price || 0), 0
  )
  const taxable = Math.max(0, subtotal - discount)
  const tax_amount = taxable * tax_rate / 100
  const total = taxable + tax_amount

  const client = await pool.connect()

  try {
    await client.query('BEGIN')

    const settingsResult = await client.query(
      'SELECT quote_prefix FROM workspace_settings WHERE id = 1'
    )
    const prefix = settingsResult.rows[0]?.quote_prefix || 'VF'

    const countResult = await client.query('SELECT COUNT(*) FROM quotes')
    const quote_number = `${prefix}-${String(Number(countResult.rows[0].count) + 1).padStart(4, '0')}`

    const quoteResult = await client.query(
      `INSERT INTO quotes
       (quote_number, client_id, title, discount, tax_rate, subtotal, tax_amount, total, notes, terms, expires_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       RETURNING *`,
      [
        quote_number,
        client_id,
        title.trim(),
        discount,
        tax_rate,
        subtotal,
        tax_amount,
        total,
        req.body.notes || null,
        req.body.terms || null,
        req.body.expires_at || null
      ]
    )

    const quote = quoteResult.rows[0]

    for (const item of items) {
      const quantity = Number(item.quantity || 1)
      const unit_price = Number(item.unit_price || 0)
      const amount = quantity * unit_price

      await client.query(
        `INSERT INTO quote_items (quote_id, description, quantity, unit_price, amount)
         VALUES ($1,$2,$3,$4,$5)`,
        [quote.id, item.description, quantity, unit_price, amount]
      )
    }

    await client.query('COMMIT')
    res.status(201).json({ success: true, quote })
  } catch (error) {
    await client.query('ROLLBACK')
    res.status(500).json({ success: false, message: error.message })
  } finally {
    client.release()
  }
})

// Update quotation status
router.patch('/:id/status', async (req, res) => {
  const allowed = ['Draft', 'Sent', 'Viewed', 'Accepted', 'Rejected', 'Expired']

  if (!allowed.includes(req.body.status)) {
    return res.status(400).json({ success: false, message: 'Invalid status' })
  }

  try {
    const result = await pool.query(
      `UPDATE quotes SET status = $1, updated_at = NOW()
       WHERE id = $2 RETURNING *`,
      [req.body.status, req.params.id]
    )

    if (!result.rows.length) {
      return res.status(404).json({ success: false, message: 'Quote not found' })
    }

    res.json({ success: true, quote: result.rows[0] })
  } catch (error) {
    res.status(500).json({ success: false, message: error.message })
  }
})

// Delete quotation
router.delete('/:id', async (req, res) => {
  try {
    const result = await pool.query(
      'DELETE FROM quotes WHERE id = $1 RETURNING id',
      [req.params.id]
    )

    if (!result.rows.length) {
      return res.status(404).json({ success: false, message: 'Quote not found' })
    }

    res.json({ success: true, message: 'Quotation deleted' })
  } catch (error) {
    res.status(500).json({ success: false, message: error.message })
  }
})

export default router
