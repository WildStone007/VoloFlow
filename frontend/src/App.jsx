import { useEffect, useState } from 'react'
import {
  LayoutDashboard, FileText, Users, Settings, Plus, Search,
  Bell, ArrowUpRight, Clock3, CircleDollarSign, Menu,
  X, Zap, Trash2, RefreshCw
} from 'lucide-react'
import { api, shareQuote } from './api/api'
import PublicQuote from './PublicQuote'

const statusStyles = {
  Accepted: 'bg-emerald-50 text-emerald-700',
  Sent: 'bg-blue-50 text-blue-700',
  Draft: 'bg-gray-100 text-gray-600',
  Viewed: 'bg-amber-50 text-amber-700',
  Rejected: 'bg-red-50 text-red-600',
  Expired: 'bg-gray-100 text-gray-500',
}

function DashboardApp() {
  const handleShareQuote = async (id) => {
    try {
      const data = await shareQuote(id)
      await navigator.clipboard.writeText(data.share_url)
      alert(`Share link copied!\n${data.share_url}`)
    } catch (error) {
      alert(error.message || 'Failed to share quote')
    }
  }
  const [page, setPage] = useState('Overview')
  const [dashboard, setDashboard] = useState({})
  const [quotes, setQuotes] = useState([])
  const [clients, setClients] = useState([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [mobileMenu, setMobileMenu] = useState(false)

  async function refresh() {
    setLoading(true)
    setError('')
    try {
      const [d, q, c] = await Promise.all([
        api.dashboard(), api.quotes(), api.clients()
      ])
      setDashboard(d)
      setQuotes(q.quotes || [])
      setClients(c.clients || [])
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { refresh() }, [])

  async function createClient() {
    const name = prompt('Client name:')
    if (!name?.trim()) return
    const company = prompt('Company name (optional):') || ''
    const email = prompt('Email (optional):') || ''
    try {
      await api.createClient({ name, company, email })
      await refresh()
      setPage('Clients')
    } catch (e) {
      alert(e.message)
    }
  }

  async function createQuote() {
    let clientId = null
    let clientName = ''

    if (clients.length > 0) {
      const choice = prompt(
        'Enter an existing client name, or type NEW to create a client:\n\n' +
        clients.map(c => c.name).join('\n')
      )
      if (!choice) return

      if (choice.toLowerCase() === 'new') {
        const name = prompt('New client name:')
        if (!name?.trim()) return
        const company = prompt('Company (optional):') || ''
        const email = prompt('Email (optional):') || ''
        const result = await api.createClient({ name, company, email })
        clientId = result.client.id
        clientName = result.client.name
      } else {
        const existing = clients.find(c => c.name.toLowerCase() === choice.toLowerCase())
        if (!existing) {
          alert('Client name not found. Please try again.')
          return
        }
        clientId = existing.id
        clientName = existing.name
      }
    } else {
      const name = prompt('Client name:')
      if (!name?.trim()) return
      const company = prompt('Company (optional):') || ''
      const email = prompt('Email (optional):') || ''
      const result = await api.createClient({ name, company, email })
      clientId = result.client.id
      clientName = result.client.name
    }

    const title = prompt('Quotation title:')
    if (!title?.trim()) return

    const description = prompt('Item/service description:')
    if (!description?.trim()) return

    const quantity = Number(prompt('Quantity:', '1'))
    const unit_price = Number(prompt('Unit price (INR):', '1000'))

    if (!quantity || quantity <= 0 || unit_price < 0 || !Number.isFinite(unit_price)) {
      alert('Enter a valid quantity and price.')
      return
    }

    const discount = Number(prompt('Discount amount (INR):', '0') || 0)
    const tax_rate = Number(prompt('Tax percentage:', '0') || 0)

    try {
      await api.createQuote({
        client_id: clientId,
        title,
        discount,
        tax_rate,
        items: [{ description, quantity, unit_price }]
      })
      await refresh()
      setPage('Quotes')
      alert(`Quotation created for ${clientName}!`)
    } catch (e) {
      alert(e.message)
    }
  }

  async function changeStatus(quote) {
    const status = prompt(
      'Enter status: Draft, Sent, Viewed, Accepted, Rejected, Expired',
      quote.status
    )
    if (!status) return
    const valid = ['Draft','Sent','Viewed','Accepted','Rejected','Expired']
    if (!valid.includes(status)) {
      alert('Invalid status')
      return
    }
    try {
      await api.updateQuoteStatus(quote.id, status)
      await refresh()
    } catch (e) {
      alert(e.message)
    }
  }

  async function removeQuote(quote) {
    if (!confirm(`Delete ${quote.quote_number}?`)) return
    try {
      await api.deleteQuote(quote.id)
      await refresh()
    } catch (e) {
      alert(e.message)
    }
  }

  const filtered = quotes.filter(q =>
    `${q.quote_number} ${q.title} ${q.client_name || ''}`
      .toLowerCase().includes(search.toLowerCase())
  )

  const nav = [
    { label: 'Overview', icon: LayoutDashboard },
    { label: 'Quotes', icon: FileText },
    { label: 'Clients', icon: Users },
  ]

  return (
    <div className="min-h-screen bg-[#f7f8fc] text-[#172033]">
      {mobileMenu && (
        <div className="fixed inset-0 z-50 flex">
          <div className="w-72 bg-white p-5 shadow-xl">
            <div className="mb-8 flex items-center justify-between"><Logo/><button onClick={()=>setMobileMenu(false)}><X/></button></div>
            {nav.map(({label,icon:Icon})=><button key={label} onClick={()=>{setPage(label);setMobileMenu(false)}} className="mb-2 flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm"><Icon size={18}/>{label}</button>)}
          </div>
          <button className="flex-1 bg-black/30" onClick={()=>setMobileMenu(false)}/>
        </div>
      )}

      <aside className="fixed hidden h-screen w-64 border-r border-gray-100 bg-white p-6 md:block">
        <Logo/>
        <p className="mb-3 mt-10 px-3 text-xs font-semibold uppercase tracking-widest text-gray-400">Workspace</p>
        {nav.map(({label,icon:Icon})=><button key={label} onClick={()=>setPage(label)} className={`mb-1 flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm ${page===label?'bg-indigo-50 font-semibold text-indigo-700':'text-gray-500 hover:bg-gray-50'}`}><Icon size={18}/>{label}{label==='Quotes'&&<span className="ml-auto rounded-lg bg-gray-100 px-2 py-0.5 text-xs">{quotes.length}</span>}</button>)}
        <button onClick={()=>setPage('Settings')} className="mt-5 flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm text-gray-500"><Settings size={18}/>Settings</button>
        <div className="absolute bottom-6 left-6 right-6">
          <div className="rounded-2xl bg-[#171b36] p-4 text-white"><div className="flex items-center gap-2 text-sm font-semibold"><Zap size={16} className="text-amber-300"/>VoloFlow MCP</div><p className="mt-2 text-xs leading-5 text-gray-300">Manage quotations through Claude.</p><div className="mt-3 rounded-lg bg-white/10 px-3 py-2 text-xs text-emerald-300">● Backend connected</div></div>
          <div className="mt-4 flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-100 font-bold text-indigo-700">V</div><div><p className="text-sm font-semibold">Workspace</p><p className="text-xs text-gray-400">VoloFlow</p></div></div>
        </div>
      </aside>

      <main className="md:ml-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-gray-100 bg-white/90 px-5 backdrop-blur md:px-10">
          <div className="flex items-center gap-3"><button className="md:hidden" onClick={()=>setMobileMenu(true)}><Menu size={21}/></button><span className="text-sm text-gray-400">Workspace /</span><span className="text-sm font-semibold">{page}</span></div>
          <div className="flex items-center gap-4"><button onClick={refresh} title="Refresh"><RefreshCw size={17} className="text-gray-500"/></button><Bell size={19} className="text-gray-500"/></div>
        </header>

        <div className="mx-auto max-w-7xl p-5 md:p-10">
          {error && <div className="mb-5 rounded-xl bg-red-50 p-4 text-sm text-red-600">{error}</div>}
          {loading && <div className="mb-5 text-sm text-gray-400">Loading workspace data...</div>}

          {(page==='Overview'||page==='Quotes') && <>
            <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div><h1 className="text-2xl font-bold tracking-tight md:text-3xl">{page==='Overview'?'Good evening 👋':'Quotations'}</h1><p className="mt-2 text-sm text-gray-500">{page==='Overview'?"Here's what's happening with your business.":'Create, manage and track proposals.'}</p></div>
              <button onClick={createQuote} className="flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-200 hover:bg-indigo-700"><Plus size={18}/>Create quotation</button>
            </div>

            {page==='Overview'&&<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Stat title="Total quotations" value={dashboard.total_quotes??0} icon={FileText}/>
              <Stat title="Accepted value" value={`₹${Number(dashboard.accepted_value||0).toLocaleString('en-IN')}`} icon={CircleDollarSign}/>
              <Stat title="Awaiting response" value={dashboard.pending_quotes??0} icon={Clock3}/>
              <Stat title="Total pipeline" value={`₹${Number(dashboard.total_pipeline||0).toLocaleString('en-IN')}`} icon={ArrowUpRight}/>
            </div>}

            {page==='Overview'&&<div className="mt-8 rounded-2xl bg-[#171b36] p-6 text-white"><div className="text-sm text-gray-300">Accepted revenue</div><p className="mt-4 text-3xl font-bold">₹{Number(dashboard.accepted_value||0).toLocaleString('en-IN')}</p><p className="mt-2 text-sm text-gray-400">From accepted quotations</p></div>}

            <div className="mt-8 overflow-hidden rounded-2xl border border-gray-100 bg-white">
              <div className="flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-center"><div><h2 className="font-semibold">Quotations</h2><p className="mt-1 text-sm text-gray-400">Your database-backed proposals.</p></div><div className="flex items-center gap-2 rounded-xl border border-gray-200 px-3 py-2"><Search size={16} className="text-gray-400"/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search..." className="w-40 text-sm outline-none"/></div></div>
              <div className="overflow-x-auto"><table className="w-full min-w-[750px] text-left"><thead><tr className="border-y border-gray-100 bg-gray-50/70 text-xs text-gray-400"><th className="px-6 py-4">Quotation</th><th className="px-6 py-4">Client</th><th className="px-6 py-4">Amount</th><th className="px-6 py-4">Status</th><th className="px-6 py-4">Date</th><th className="px-6 py-4">Actions</th></tr></thead><tbody>
  {filtered.map(q => (
    <tr key={q.id} className="border-b border-gray-50 hover:bg-gray-50/60">
      <td className="px-6 py-4">
        <div className="font-medium">{q.title}</div>
        <div className="mt-1 text-xs text-gray-400">{q.quote_number}</div>
      </td>

      <td className="px-6 py-4 text-sm">
        {q.client_name || 'Unassigned'}
      </td>

      <td className="px-6 py-4 text-sm font-semibold">
        ₹{Number(q.total || 0).toLocaleString('en-IN')}
      </td>

      <td className="px-6 py-4">
        <button
          onClick={() => changeStatus(q)}
          className={`rounded-full px-3 py-1.5 text-xs font-medium ${statusStyles[q.status] || statusStyles.Draft}`}
        >
          {q.status}
        </button>
      </td>

      <td className="px-6 py-4 text-sm text-gray-500">
        {new Date(q.created_at).toLocaleDateString('en-IN')}
      </td>

      <td className="px-6 py-4">
        <div className="flex items-center gap-3">
          <button
            title="Share quote"
            onClick={() => handleShareQuote(q.id)}
            className="text-indigo-600 hover:text-indigo-800"
          >
            <span className="text-xs font-semibold">Share</span>
          </button>

          <button
            title="Delete quote"
            onClick={() => removeQuote(q)}
            className="text-gray-400 hover:text-red-500"
          >
            <Trash2 size={16} />
          </button>
        </div>
      </td>
    </tr>
  ))}

  {!filtered.length && (
    <tr>
      <td colSpan="6" className="px-6 py-12 text-center text-sm text-gray-400">
        No quotations yet. Create your first quotation!
      </td>
    </tr>
  )}
</tbody></table></div>
            </div>
          </>}

          {page==='Clients'&&<><div className="mb-8 flex items-center justify-between"><div><h1 className="text-2xl font-bold">Clients</h1><p className="mt-2 text-sm text-gray-500">Your client database.</p></div><button onClick={createClient} className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white"><Plus size={18}/>Add client</button></div><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{clients.map(c=><div key={c.id} className="rounded-2xl border border-gray-100 bg-white p-5"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 font-bold text-indigo-600">{c.name?.charAt(0)}</div><h3 className="mt-3 font-semibold">{c.name}</h3><p className="mt-1 text-sm text-gray-400">{c.company||'Individual client'}</p><p className="mt-3 text-xs text-gray-500">{c.quote_count||0} quotation(s)</p></div>)}{!clients.length&&<div className="rounded-2xl border border-gray-100 bg-white p-8 text-gray-400">No clients yet.</div>}</div></>}

          {page==='Settings'&&
  <div className="rounded-2xl border border-gray-100 bg-white p-8">
    <h1 className="text-2xl font-bold">Settings</h1>
    <p className="mt-2 text-gray-500">Workspace settings and integrations.</p>

    <div className="mt-6 rounded-2xl border border-gray-100 p-5">
      <div className="flex items-center gap-2">
        <Zap size={18} className="text-indigo-600"/>
        <h3 className="font-semibold">VoloFlow MCP Integration</h3>
      </div>

      <p className="mt-2 text-sm text-gray-500">
        Connect VoloFlow to AI assistants using the Model Context Protocol (MCP).
      </p>

      <div className="mt-4 rounded-xl bg-emerald-50 p-4">
        <p className="text-sm font-semibold text-emerald-700">
          MCP server available
        </p>
        <p className="mt-1 text-xs leading-5 text-emerald-600">
          VoloFlow MCP tools are implemented and tested with Claude Desktop.
          Your AI assistant can retrieve clients, read quotations, create,
          update and delete quotations, and retrieve business summaries.
        </p>
      </div>

      <div className="mt-4 rounded-xl bg-gray-50 p-4">
        <p className="text-sm font-medium text-gray-700">
          Connection type: Local MCP
        </p>
        <p className="mt-1 text-xs leading-5 text-gray-500">
          The MCP server currently runs locally through Claude Desktop
          configuration. This website does not monitor individual AI
          assistant connection status.
        </p>
      </div>
    </div>
  </div>
}
        </div>
      </main>
    </div>
  )
}

function Logo(){return <div className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white"><Zap size={21} fill="currentColor"/></div><div><p className="text-lg font-bold tracking-tight">VoloFlow</p><p className="text-[10px] uppercase tracking-[2px] text-gray-400">Business workspace</p></div></div>}
function Stat({title,value,icon:Icon}){return <div className="rounded-2xl border border-gray-100 bg-white p-5"><div className="flex items-center justify-between"><p className="text-sm text-gray-500">{title}</p><div className="rounded-xl bg-indigo-50 p-2.5 text-indigo-600"><Icon size={19}/></div></div><h3 className="mt-4 text-2xl font-bold tracking-tight">{value}</h3></div>}

function App() {
  const path = window.location.pathname
  const match = path.match(/^\/quote\/([^/]+)$/)

  if (match) {
    return <PublicQuote token={match[1]} />
  }

  return <DashboardApp />
}

export default App
