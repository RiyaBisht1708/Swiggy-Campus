import { useState } from 'react'
import { Bot, ChevronDown, ChevronUp, MessageCircle, Send, Sparkles, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { buildAssistantReply, type RestaurantRecommendation } from '../services/recommendations'
import { useStored } from '../services/logic'
import { rupees } from '../services/logic'

interface Message {
  id: string
  from: 'assistant' | 'user'
  text: string
  results?: RestaurantRecommendation[]
  action?: { label: string; path: string }
}

const welcome: Message = {
  id: 'welcome',
  from: 'assistant',
  text: "Hey! I'm your Swiggy Campus assistant. I can help you find restaurants, plan celebrations, build affordable group menus and organise your weekly meals.",
}
const prompts = [
  'Find restaurants within ₹3,000 for five people',
  'Plan a birthday party for eight guests',
  'Suggest a budget-friendly North Indian menu',
  'Find a restaurant with decoration services',
  'Help me plan my weekly meals',
  'How can we split our group bill?',
]

export default function CampusAssistant() {
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useStored<Message[]>('sc-assistant-messages', [welcome])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [expanded, setExpanded] = useState<string | null>(null)
  const send = (text: string) => {
    const trimmed = text.trim()
    if (!trimmed || loading) return
    const id = `${Date.now()}`
    setMessages(all => [...all, { id, from: 'user', text: trimmed }])
    setInput('')
    setLoading(true)
    window.setTimeout(() => {
      const reply = buildAssistantReply(trimmed)
      setMessages(all => [...all, { id: `${id}-reply`, from: 'assistant', text: reply.text, results: reply.recommendations, action: reply.action }])
      setLoading(false)
    }, 350)
  }

  return <>
    {open && <section className="assistant-panel" aria-label="Swiggy Campus AI chat">
      <header className="assistant-header">
        <div className="assistant-brand"><span className="assistant-avatar"><Bot size={19}/></span><div><b>Swiggy Campus AI</b><small><span/> Demo assistant · catalogue-based</small></div></div>
        <div className="flex gap-1">
          <button className="assistant-icon-button" aria-label="Clear conversation" title="Clear conversation" onClick={() => setMessages([welcome])}><Sparkles size={16}/></button>
          <button className="assistant-icon-button" aria-label="Close assistant" onClick={() => setOpen(false)}><X size={18}/></button>
        </div>
      </header>
      <div className="assistant-messages" aria-live="polite">
        {messages.map(message => <div key={message.id} className={`assistant-message ${message.from}`}>
          {message.from === 'assistant' && <span className="assistant-mini-avatar"><Bot size={14}/></span>}
          <div className="assistant-bubble">
            <p>{message.text}</p>
            {message.action && <Link className="assistant-action" to={message.action.path} onClick={() => setOpen(false)}>{message.action.label} →</Link>}
            {message.results?.map((result, index) => <article key={result.restaurant.id} className="assistant-result">
              <img src={result.restaurant.image} alt="" onError={e => { e.currentTarget.src = '/images/photos/cafe.jpg' }}/>
              <div className="assistant-result-body">
                <div className="assistant-result-title"><b>{index + 1}. {result.restaurant.name}</b><span>★ {result.restaurant.rating}</span></div>
                <small>{result.restaurant.cuisine} · {result.distance} km · {result.restaurant.seats} seats</small>
                <div className="assistant-result-cost"><b>{rupees(result.foodTotal)}</b><span>{result.foodTotal <= 3000 ? 'Suggested menu' : 'Estimated menu'}</span></div>
                <button className="assistant-why" onClick={() => setExpanded(expanded === result.restaurant.id ? null : result.restaurant.id)}>{expanded === result.restaurant.id ? 'Hide details' : 'Why this match'} {expanded === result.restaurant.id ? <ChevronUp size={13}/> : <ChevronDown size={13}/>}</button>
                {expanded === result.restaurant.id && <div className="assistant-details"><p>{result.reasons.join(' ')}</p><p><b>Menu:</b> {Object.entries(result.menu).filter(([, qty]) => qty > 0).map(([name, qty]) => `${qty} × ${name}`).join(', ') || 'No menu fits this budget yet.'}</p>{result.alternatives.length > 0 && <p><b>Lower-cost alternatives:</b> {result.alternatives.join(', ')}</p>}</div>}
                <Link to="/celebrations" onClick={() => setOpen(false)}>Open celebration planner →</Link>
              </div>
            </article>)}
            {message.from === 'assistant' && message.id === 'welcome' && <div className="assistant-suggestions">{prompts.map(prompt => <button key={prompt} onClick={() => send(prompt)}>{prompt}</button>)}</div>}
          </div>
        </div>)}
        {loading && <div className="assistant-message assistant"><span className="assistant-mini-avatar"><Bot size={14}/></span><div className="assistant-bubble typing"><i/><i/><i/></div></div>}
      </div>
      <form className="assistant-input" onSubmit={e => { e.preventDefault(); send(input) }}>
        <input aria-label="Message Swiggy Campus AI" value={input} onChange={e => setInput(e.target.value)} placeholder="Ask about food, celebrations, budgets…" />
        <button aria-label="Send message" disabled={!input.trim() || loading}><Send size={17}/></button>
      </form>
      <small className="assistant-disclaimer">Prototype catalogue recommendations · This chat does not call Swiggy MCP tools; live discovery is available in Campus Buddy and café discovery.</small>
    </section>}
    <button className={`assistant-launcher ${open ? 'is-open' : ''}`} aria-label={open ? 'Close Swiggy Campus AI' : 'Open Swiggy Campus AI'} onClick={() => setOpen(value => !value)}>
      {open ? <X size={22}/> : <><MessageCircle size={22}/><span>Ask Campus AI</span></>}
    </button>
  </>
}
