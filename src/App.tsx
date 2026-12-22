import { Link, NavLink, Route, Routes } from 'react-router-dom'
import { MapPin, UserRound } from 'lucide-react'
import { useStored } from './services/logic'
import { useEffect, useState } from 'react'
import { getMcpStatus, type McpStatus } from './services/mcp'
import Landing from './pages/Landing'
import Celebrations from './pages/Celebrations'
import CampusBuddy from './pages/CampusBuddy'
import SplitBill from './pages/SplitBill'
import CampusAssistant from './components/CampusAssistant'

export default function App() {
  const [area, setArea] = useStored('sc-area', 'College Road')
  const [logged, setLogged] = useStored('sc-login', true)
  const [name, setName] = useStored('sc-name', 'Student')
  const [mcpStatus, setMcpStatus] = useState<McpStatus>({
    mode: 'demo',
    foodAuthenticated: false,
    dineoutAuthenticated: false,
  })
  useEffect(() => { getMcpStatus().then(setMcpStatus) }, [])
  return <div className="min-h-screen">
    <nav className="app-nav">
      <Link to="/" className="brand" aria-label="Swiggy Campus home">
        <span className="brand-mark">S</span><span><strong>Swiggy</strong> Campus</span>
      </Link>
      <div className="nav-links">
        <NavLink to="/">Home</NavLink>
        <NavLink to="/celebrations">Celebrations</NavLink>
        <NavLink to="/buddy">Campus Buddy</NavLink>
        <NavLink to="/split">Split Bill</NavLink>
      </div>
      <label className="location-picker"><MapPin size={16} /><select aria-label="Location" value={area} onChange={e => setArea(e.target.value)}>{['College Road', 'Dayalbagh', 'Civil Lines'].map(a => <option key={a}>{a}</option>)}</select></label>
      <details className="profile-menu">
        <summary><span className="avatar"><UserRound size={18} /></span><span>{logged ? name : 'Log in'}</span></summary>
        <div className="profile-popover">{logged ? <>
          <label className="text-sm">Display name<input className="field" value={name} onChange={e => setName(e.target.value)} /></label>
          <button className="btn-secondary w-full" onClick={() => setLogged(false)}>Log out</button>
        </> : <><p className="text-sm">Demo login, no password.</p><button className="btn-primary w-full" onClick={() => setLogged(true)}>Log in as {name}</button></>}</div>
      </details>
    </nav>
    <main className="app-main">
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/celebrations" element={<Celebrations area={area} />} />
        <Route path="/buddy" element={<CampusBuddy name={logged ? name : 'there'} />} />
        <Route path="/split" element={<SplitBill />} />
        <Route path="*" element={<Landing />} />
      </Routes>
    </main>
    <footer className="app-footer">
      <strong>Swiggy Campus</strong>
      <span>
        Concept prototype · {mcpStatus.error
          ? 'MCP status unavailable; demo catalogue remains active'
          : mcpStatus.mode === 'demo'
            ? 'Demo catalogue and mock availability'
            : `OAuth connected · Food ${mcpStatus.foodAuthenticated ? 'connected' : 'demo'} · Dineout ${mcpStatus.dineoutAuthenticated ? 'connected' : 'demo'}`} · No real payments
      </span>
    </footer>
    <CampusAssistant />
  </div>
}
