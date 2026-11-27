import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import morgan from 'morgan'
import pool from './db/db.js'
import quotesRouter from './routes/quotes.js'
import clientsRouter from './routes/clients.js'

const app = express()

app.use(helmet())
app.use(cors())
app.use(express.json())
app.use(morgan('dev'))

app.get('/', (req, res) => {
  res.json({ message: 'Welcome to VoloFlow API' })
})

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1')
    res.json({ success: true, message: 'VoloFlow API and database are running' })
  } catch (error) {
    res.status(500).json({ success: false, message: 'Database connection failed' })
  }
})

app.get('/api/dashboard', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        COUNT(*)::int AS total_quotes,
        COUNT(*) FILTER (WHERE status = 'Accepted')::int AS accepted_quotes,
        COUNT(*) FILTER (WHERE status IN ('Sent','Viewed'))::int AS pending_quotes,
        COALESCE(SUM(total) FILTER (WHERE status = 'Accepted'), 0) AS accepted_value,
        COALESCE(SUM(total), 0) AS total_pipeline
      FROM quotes
    `)

    res.json({ success: true, ...result.rows[0] })
  } catch (error) {
    res.status(500).json({ success: false, message: error.message })
  }
})

app.use('/api/quotes', quotesRouter)
app.use('/api/clients', clientsRouter)

const PORT = process.env.PORT || 5050

app.listen(PORT, () => {
  console.log(`🚀 VoloFlow API running on port ${PORT}`)
})
