import { Link2 } from 'lucide-react'
import { getMcpAuthorizationUrl, type McpServer } from '../services/mcp'

interface McpConnectionPanelProps {
  server: McpServer
  authenticated: boolean
  error?: string
}

const SERVICE_NAMES: Record<McpServer, string> = {
  food: 'Swiggy Food',
  dineout: 'Swiggy Dineout',
}

export default function McpConnectionPanel({
  server,
  authenticated,
  error,
}: McpConnectionPanelProps) {
  const serviceName = SERVICE_NAMES[server]
  return (
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white px-4 py-3 shadow-card">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <strong className="text-sm font-extrabold text-ink">{serviceName}</strong>
          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
            authenticated
              ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border border-amber-200 bg-amber-50 text-amber-800'
          }`}>
            {authenticated ? 'OAuth connected' : 'Demo mode'}
          </span>
        </div>
        <p className="mt-1 text-xs text-ink-secondary">
          {authenticated
            ? 'Live data appears only after a successful Swiggy MCP tool call.'
            : 'Connect your Swiggy account to request live data. Demo features remain available.'}
        </p>
        {error && <p role="alert" className="mt-1 text-xs font-semibold text-red-700">{error}</p>}
      </div>
      <button
        type="button"
        className="btn-secondary !min-h-[38px] !px-4 !text-xs shrink-0"
        onClick={() => {
          window.location.assign(getMcpAuthorizationUrl(
            server,
            window.location.pathname,
            authenticated
          ))
        }}
      >
        <Link2 size={14} className="mr-1.5 inline" />
        {authenticated ? 'Re-authorize' : `Connect ${serviceName}`}
      </button>
    </section>
  )
}
