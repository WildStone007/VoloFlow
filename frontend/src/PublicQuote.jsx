import { useEffect, useState } from 'react'
import { CheckCircle, XCircle, FileText, Loader2 } from 'lucide-react'

const API = `${import.meta.env.VITE_API_URL || 'https://voloflow-api.onrender.com'}/api/quotes`

export default function PublicQuote({ token }) {
  const [quote, setQuote] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [responding, setResponding] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    async function loadQuote() {
      try {
        const res = await fetch(`${API}/public/${token}`)
        const data = await res.json()
        if (!res.ok) throw new Error(data.message || 'Quote not found')
        setQuote(data.quote)
      } catch (e) {
        setError(e.message)
      } finally {
        setLoading(false)
      }
    }
    loadQuote()
  }, [token])

  async function respond(status) {
    if (!confirm(`Are you sure you want to ${status.toLowerCase()} this quotation?`)) return

    setResponding(true)
    setMessage('')
    try {
      const res = await fetch(`${API}/public/${token}/respond`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.message || 'Response failed')
      setQuote(prev => ({ ...prev, status }))
      setMessage(`Quotation ${status.toLowerCase()} successfully.`)
    } catch (e) {
      setMessage(e.message)
    } finally {
      setResponding(false)
    }
  }

  const money = value => `₹${Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

  if (loading) return <div className="min-h-screen flex items-center justify-center text-gray-500"><Loader2 className="animate-spin mr-2"/> Loading quotation...</div>
  if (error || !quote) return <div className="min-h-screen flex items-center justify-center p-6"><div className="rounded-2xl bg-white p-8 shadow-sm text-center"><h1 className="text-xl font-bold">Quotation unavailable</h1><p className="mt-3 text-gray-500">{error || 'This quotation could not be found.'}</p></div></div>

  const canRespond = !['Accepted', 'Rejected', 'Expired'].includes(quote.status)

  return (
    <div className="min-h-screen bg-[#f7f8fc] px-4 py-10 text-[#172033]">
      <div className="mx-auto max-w-3xl">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600 text-white"><FileText size={22}/></div>
          <div><h1 className="text-xl font-bold">VoloFlow</h1><p className="text-sm text-gray-500">Quotation review</p></div>
        </div>

        <div className="overflow-hidden rounded-3xl border border-gray-100 bg-white shadow-sm">
          <div className="border-b border-gray-100 p-6 sm:p-8">
            <p className="text-sm text-gray-400">{quote.quote_number}</p>
            <h2 className="mt-2 text-2xl font-bold sm:text-3xl">{quote.title}</h2>
            <p className="mt-3 text-gray-500">Prepared for {quote.client_name || 'Client'}</p>
            <span className="mt-4 inline-block rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">{quote.status}</span>
          </div>

          <div className="p-6 sm:p-8">
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead><tr className="border-b border-gray-100 text-xs uppercase tracking-wider text-gray-400">
                  <th className="py-3 pr-4">Item</th><th className="py-3 px-2 text-right">Qty</th><th className="py-3 px-2 text-right">Rate</th><th className="py-3 pl-2 text-right">Amount</th>
                </tr></thead>
                <tbody>
                  {(quote.items || []).map((item, i) => <tr key={item.id || i} className="border-b border-gray-50">
                    <td className="py-4 pr-4 font-medium">{item.description}</td>
                    <td className="py-4 px-2 text-right">{item.quantity}</td>
                    <td className="py-4 px-2 text-right">{money(item.unit_price)}</td>
                    <td className="py-4 pl-2 text-right font-medium">{money(item.amount)}</td>
                  </tr>)}
                </tbody>
              </table>
            </div>

            <div className="ml-auto mt-6 max-w-sm space-y-3">
              <div className="flex justify-between text-sm text-gray-500"><span>Subtotal</span><span>{money(quote.subtotal)}</span></div>
              {Number(quote.discount) > 0 && <div className="flex justify-between text-sm text-gray-500"><span>Discount</span><span>-{money(quote.discount)}</span></div>}
              <div className="flex justify-between text-sm text-gray-500"><span>GST ({quote.tax_rate || 0}%)</span><span>{money(quote.tax_amount)}</span></div>
              <div className="flex justify-between border-t border-gray-100 pt-4 text-lg font-bold"><span>Total</span><span>{money(quote.total)}</span></div>
            </div>

            {quote.notes && <div className="mt-8 rounded-xl bg-gray-50 p-4"><h3 className="font-semibold">Notes</h3><p className="mt-2 whitespace-pre-wrap text-sm text-gray-600">{quote.notes}</p></div>}
            {quote.terms && <div className="mt-4 rounded-xl bg-gray-50 p-4"><h3 className="font-semibold">Terms & conditions</h3><p className="mt-2 whitespace-pre-wrap text-sm text-gray-600">{quote.terms}</p></div>}

            {message && <div className="mt-6 rounded-xl bg-indigo-50 p-4 text-sm text-indigo-700">{message}</div>}

            {canRespond && <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <button disabled={responding} onClick={() => respond('Accepted')} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3.5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"><CheckCircle size={18}/>Accept quotation</button>
              <button disabled={responding} onClick={() => respond('Rejected')} className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-red-200 px-5 py-3.5 font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"><XCircle size={18}/>Reject quotation</button>
            </div>}

            {!canRespond && <p className="mt-8 rounded-xl bg-gray-50 p-4 text-center text-sm text-gray-500">This quotation has already been {quote.status.toLowerCase()}.</p>}
            {responding && <p className="mt-3 text-center text-sm text-gray-400">Submitting response...</p>}
          </div>
        </div>
        <p className="mt-6 text-center text-xs text-gray-400">Powered by VoloFlow</p>
      </div>
    </div>
  )
}
