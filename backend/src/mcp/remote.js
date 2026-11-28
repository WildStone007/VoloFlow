import 'dotenv/config';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import pool from '../db/db.js';
import crypto from 'node:crypto';

const server = new McpServer({
  name: 'voloflow',
  version: '1.0.0',
});

// LIST CLIENTS
server.tool(
  'list_clients',
  'List all clients in VoloFlow',
  {},
  async () => {
    const result = await pool.query(
      'SELECT * FROM clients ORDER BY created_at DESC'
    );

    return {
      content: [{ type: 'text', text: JSON.stringify(result.rows, null, 2) }],
    };
  }
);

// CREATE CLIENT
server.tool(
  'create_client',
  'Create a new client in VoloFlow',
  {
    name: z.string().min(1),
    email: z.string().optional(),
    phone: z.string().optional(),
    company: z.string().optional(),
    notes: z.string().optional(),
  },
  async ({ name, email, phone, company, notes }) => {
    const result = await pool.query(
      `INSERT INTO clients (name, email, phone, company, notes)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [name, email || null, phone || null, company || null, notes || null]
    );

    return {
      content: [{ type: 'text', text: JSON.stringify(result.rows[0], null, 2) }],
    };
  }
);

// LIST QUOTES
server.tool(
  'list_quotes',
  'List all quotations in VoloFlow',
  {},
  async () => {
    const result = await pool.query(`
      SELECT q.*, c.name AS client_name
      FROM quotes q
      LEFT JOIN clients c ON c.id = q.client_id
      ORDER BY q.created_at DESC
    `);

    return {
      content: [{ type: 'text', text: JSON.stringify(result.rows, null, 2) }],
    };
  }
);

// GET QUOTE
server.tool(
  'get_quote',
  'Retrieve a quotation by its ID',
  {
    quote_id: z.string().uuid(),
  },
  async ({ quote_id }) => {
    const quote = await pool.query(
      `SELECT q.*, c.name AS client_name, c.email AS client_email
       FROM quotes q
       LEFT JOIN clients c ON c.id = q.client_id
       WHERE q.id = $1`,
      [quote_id]
    );

    if (!quote.rows.length) {
      return {
        content: [{ type: 'text', text: 'Quotation not found.' }],
      };
    }

    const items = await pool.query(
      'SELECT * FROM quote_items WHERE quote_id = $1',
      [quote_id]
    );

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          quote: quote.rows[0],
          items: items.rows,
        }, null, 2),
      }],
    };
  }
);

// CREATE QUOTE
server.tool(
  'create_quote',
  'Create a quotation with line items in VoloFlow',
  {
    client_id: z.string().uuid(),
    title: z.string().min(1),
    items: z.array(
      z.object({
        description: z.string().min(1),
        quantity: z.number().positive(),
        unit_price: z.number().nonnegative(),
      })
    ).min(1),
    discount: z.number().nonnegative().optional(),
    tax_rate: z.number().nonnegative().optional(),
    currency: z.string().optional(),
    notes: z.string().optional(),
    terms: z.string().optional(),
  },
  async ({
    client_id,
    title,
    items,
    discount = 0,
    tax_rate = 0,
    currency = 'INR',
    notes,
    terms,
  }) => {
    const clientCheck = await pool.query(
      'SELECT id FROM clients WHERE id = $1',
      [client_id]
    );

    if (!clientCheck.rows.length) {
      return {
        content: [{ type: 'text', text: 'Client not found.' }],
      };
    }

    const subtotal = items.reduce(
      (sum, item) => sum + item.quantity * item.unit_price,
      0
    );

    const discountedSubtotal = Math.max(0, subtotal - discount);
    const tax_amount = discountedSubtotal * tax_rate / 100;
    const total = discountedSubtotal + tax_amount;

    const quote_number = `VF-${Date.now()}`;

    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const quoteResult = await client.query(
        `INSERT INTO quotes
         (quote_number, client_id, title, status, currency,
          subtotal, discount, tax_rate, tax_amount, total, notes, terms)
         VALUES ($1, $2, $3, 'Draft', $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING *`,
        [
          quote_number,
          client_id,
          title,
          currency,
          subtotal,
          discount,
          tax_rate,
          tax_amount,
          total,
          notes || null,
          terms || null,
        ]
      );

      const quote = quoteResult.rows[0];

      for (const item of items) {
        await client.query(
          `INSERT INTO quote_items
           (quote_id, description, quantity, unit_price, amount)
           VALUES ($1, $2, $3, $4, $5)`,
          [
            quote.id,
            item.description,
            item.quantity,
            item.unit_price,
            item.quantity * item.unit_price,
          ]
        );
      }

      await client.query('COMMIT');

      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            quote,
            items,
            message: 'Quotation successfully created.',
          }, null, 2),
        }],
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
);

// UPDATE QUOTE STATUS
server.tool(
  'update_quote_status',
  'Update the status of a quotation',
  {
    quote_id: z.string().uuid(),
    status: z.enum([
      'Draft',
      'Sent',
      'Viewed',
      'Accepted',
      'Rejected',
      'Expired',
    ]),
  },
  async ({ quote_id, status }) => {
    const result = await pool.query(
      `UPDATE quotes
       SET status = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [status, quote_id]
    );

    if (!result.rows.length) {
      return {
        content: [{ type: 'text', text: 'Quotation not found.' }],
      };
    }

    return {
      content: [{ type: 'text', text: JSON.stringify(result.rows[0], null, 2) }],
    };
  }
);

// DELETE QUOTE
server.tool(
  'delete_quote',
  'Delete a quotation by ID',
  {
    quote_id: z.string().uuid(),
  },
  async ({ quote_id }) => {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      await client.query(
        'DELETE FROM quote_items WHERE quote_id = $1',
        [quote_id]
      );

      await client.query(
        'DELETE FROM follow_ups WHERE quote_id = $1',
        [quote_id]
      );

      const result = await client.query(
        'DELETE FROM quotes WHERE id = $1 RETURNING id',
        [quote_id]
      );

      await client.query('COMMIT');

      return {
        content: [{
          type: 'text',
          text: result.rows.length
            ? 'Quotation deleted successfully.'
            : 'Quotation not found.',
        }],
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
);

// BUSINESS SUMMARY
server.tool(
  'get_quote_summary',
  'Get quotation business metrics including pipeline and accepted revenue',
  {},
  async () => {
    const result = await pool.query(`
      SELECT
        COUNT(*) AS total_quotes,
        COUNT(*) FILTER (WHERE status = 'Accepted') AS accepted_quotes,
        COUNT(*) FILTER (
          WHERE status IN ('Draft', 'Sent', 'Viewed')
        ) AS pending_quotes,
        COALESCE(
          SUM(total) FILTER (WHERE status = 'Accepted'), 0
        ) AS accepted_value,
        COALESCE(
          SUM(total) FILTER (
            WHERE status IN ('Draft', 'Sent', 'Viewed')
          ), 0
        ) AS total_pipeline
      FROM quotes
    `);

    return {
      content: [{
        type: 'text',
        text: JSON.stringify(result.rows[0], null, 2),
      }],
    };
  }
);


// UPDATE QUOTE DETAILS
server.tool(
  'update_quote',
  'Update quotation title, discount, tax rate, notes or terms',
  {
    quote_id: z.string().uuid(),
    title: z.string().optional(),
    discount: z.number().nonnegative().optional(),
    tax_rate: z.number().nonnegative().optional(),
    notes: z.string().optional(),
    terms: z.string().optional(),
  },
  async ({ quote_id, title, discount, tax_rate, notes, terms }) => {
    const existing = await pool.query(
      'SELECT * FROM quotes WHERE id = $1',
      [quote_id]
    );

    if (!existing.rows.length) {
      return { content: [{ type: 'text', text: 'Quotation not found.' }] };
    }

    const q = existing.rows[0];

    const newTitle = title ?? q.title;
    const newDiscount = discount ?? Number(q.discount || 0);
    const newTaxRate = tax_rate ?? Number(q.tax_rate || 0);
    const newNotes = notes ?? q.notes;
    const newTerms = terms ?? q.terms;

    const subtotalResult = await pool.query(
      'SELECT COALESCE(SUM(amount), 0) AS subtotal FROM quote_items WHERE quote_id = $1',
      [quote_id]
    );

    const subtotal = Number(subtotalResult.rows[0].subtotal);
    const taxableAmount = Math.max(0, subtotal - newDiscount);
    const taxAmount = taxableAmount * newTaxRate / 100;
    const total = taxableAmount + taxAmount;

    const result = await pool.query(
      `UPDATE quotes
       SET title = $1, discount = $2, tax_rate = $3,
           tax_amount = $4, total = $5, notes = $6, terms = $7,
           updated_at = NOW()
       WHERE id = $8
       RETURNING *`,
      [
        newTitle, newDiscount, newTaxRate,
        taxAmount, total, newNotes, newTerms, quote_id
      ]
    );

    return {
      content: [{
        type: 'text',
        text: JSON.stringify(result.rows[0], null, 2)
      }]
    };
  }
);

// RECALCULATE QUOTE TOTALS
async function recalculateQuote(quote_id, client = pool) {
  const quoteResult = await client.query(
    'SELECT discount, tax_rate FROM quotes WHERE id = $1',
    [quote_id]
  );

  if (!quoteResult.rows.length) throw new Error('Quotation not found.');

  const quote = quoteResult.rows[0];

  const subtotalResult = await client.query(
    'SELECT COALESCE(SUM(amount), 0) AS subtotal FROM quote_items WHERE quote_id = $1',
    [quote_id]
  );

  const subtotal = Number(subtotalResult.rows[0].subtotal);
  const discount = Number(quote.discount || 0);
  const taxRate = Number(quote.tax_rate || 0);
  const taxableAmount = Math.max(0, subtotal - discount);
  const taxAmount = taxableAmount * taxRate / 100;
  const total = taxableAmount + taxAmount;

  await client.query(
    `UPDATE quotes
     SET subtotal = $1, tax_amount = $2, total = $3, updated_at = NOW()
     WHERE id = $4`,
    [subtotal, taxAmount, total, quote_id]
  );
}

// ADD QUOTE ITEM
server.tool(
  'add_quote_item',
  'Add a line item to an existing quotation',
  {
    quote_id: z.string().uuid(),
    description: z.string().min(1),
    quantity: z.number().positive(),
    unit_price: z.number().nonnegative(),
  },
  async ({ quote_id, description, quantity, unit_price }) => {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const check = await client.query(
        'SELECT id FROM quotes WHERE id = $1',
        [quote_id]
      );

      if (!check.rows.length) throw new Error('Quotation not found.');

      await client.query(
        `INSERT INTO quote_items
         (quote_id, description, quantity, unit_price, amount)
         VALUES ($1, $2, $3, $4, $5)`,
        [quote_id, description, quantity, unit_price, quantity * unit_price]
      );

      await recalculateQuote(quote_id, client);
      await client.query('COMMIT');

      const result = await pool.query(
        'SELECT * FROM quotes WHERE id = $1',
        [quote_id]
      );

      return {
        content: [{
          type: 'text',
          text: JSON.stringify(result.rows[0], null, 2)
        }]
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
);

// UPDATE QUOTE ITEM
server.tool(
  'update_quote_item',
  'Update a line item description, quantity or price',
  {
    item_id: z.string().uuid(),
    description: z.string().optional(),
    quantity: z.number().positive().optional(),
    unit_price: z.number().nonnegative().optional(),
  },
  async ({ item_id, description, quantity, unit_price }) => {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const itemResult = await client.query(
        'SELECT * FROM quote_items WHERE id = $1',
        [item_id]
      );

      if (!itemResult.rows.length) throw new Error('Line item not found.');

      const item = itemResult.rows[0];
      const newDescription = description ?? item.description;
      const newQuantity = quantity ?? Number(item.quantity);
      const newPrice = unit_price ?? Number(item.unit_price);
      const amount = newQuantity * newPrice;

      await client.query(
        `UPDATE quote_items
         SET description = $1, quantity = $2, unit_price = $3, amount = $4
         WHERE id = $5`,
        [newDescription, newQuantity, newPrice, amount, item_id]
      );

      await recalculateQuote(item.quote_id, client);
      await client.query('COMMIT');

      const quote = await pool.query(
        'SELECT * FROM quotes WHERE id = $1',
        [item.quote_id]
      );

      return {
        content: [{
          type: 'text',
          text: JSON.stringify(quote.rows[0], null, 2)
        }]
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
);

// REMOVE QUOTE ITEM
server.tool(
  'remove_quote_item',
  'Remove a line item from an existing quotation',
  {
    item_id: z.string().uuid(),
  },
  async ({ item_id }) => {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const itemResult = await client.query(
        'SELECT * FROM quote_items WHERE id = $1',
        [item_id]
      );

      if (!itemResult.rows.length) throw new Error('Line item not found.');

      const quote_id = itemResult.rows[0].quote_id;

      await client.query(
        'DELETE FROM quote_items WHERE id = $1',
        [item_id]
      );

      await recalculateQuote(quote_id, client);
      await client.query('COMMIT');

      const quote = await pool.query(
        'SELECT * FROM quotes WHERE id = $1',
        [quote_id]
      );

      return {
        content: [{
          type: 'text',
          text: JSON.stringify(quote.rows[0], null, 2)
        }]
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
);


export const transport = new StreamableHTTPServerTransport({
  sessionIdGenerator: () => crypto.randomUUID(),
});

await server.connect(transport);
