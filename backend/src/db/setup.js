import 'dotenv/config'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pool from './db.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

async function setup() {
  try {
    const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8')
    await pool.query(schema)
    console.log('✅ VoloFlow database schema created successfully!')
  } catch (error) {
    console.error('❌ Schema setup failed:', error.message)
    process.exitCode = 1
  } finally {
    await pool.end()
  }
}

await setup()
