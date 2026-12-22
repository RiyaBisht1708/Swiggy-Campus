import { Link } from 'react-router-dom'
import {
  ArrowRight,
  CalendarDays,
  PartyPopper,
  Receipt,
  Sparkles,
  Star,
} from 'lucide-react'

export default function Landing() {
  return (
    <div className="landing animate-in-up">
      {/* 1 & 2. Hero Section */}
      <section className="hero">
        {/* Left Side */}
        <div className="hero-copy">
          <span className="eyebrow">
            <Sparkles size={15} /> Made for campus life
          </span>
          <h1>
            Your campus life,<br />
            <span>served better.</span>
          </h1>
          <p>
            Plan celebrations, discover great food and organise your entire meal week without losing track of your budget.
          </p>

          <div className="hero-actions">
            <Link className="btn-primary" to="/celebrations">
              Plan a celebration <ArrowRight size={17} />
            </Link>
            <Link className="btn-secondary" to="/buddy">
              Plan my meals
            </Link>
          </div>

          <p className="mt-4">Free hostel-gate drops · AI party combos · Instant UPI bill split</p>
        </div>

        {/* Right Side Tightened Collage */}
        <div className="hero-visual" aria-label="Campus food collage">
          {/* Main Circular Dish Photo */}
          <div className="hero-photo photo-main">
            <img
              src="/images/photos/north-indian.jpg"
              alt="North Indian campus meal"
            />
          </div>

          {/* Top-left pill badge overlapping edge */}
          <div className="floating-stat">
            <span>₹</span>
            <div>
              <b>From ₹69/meal</b>
              <small>Student-first pricing</small>
            </div>
          </div>

          {/* Bottom-left small thumbnail overlapping edge */}
          <div className="hero-photo photo-small">
            <img
              src="/images/photos/cafe.jpg"
              alt="Campus café outing"
            />
          </div>

          {/* Bottom-right rating pill overlapping edge */}
          <div className="floating-rating">
            <b>4.8</b>
            <Star size={14} fill="#ffb400" color="#ffb400" />
            <small>campus favourite</small>
          </div>
        </div>
      </section>

      {/* 3. Bottom Feature Cards */}
      <section className="module-grid">
        {/* Swiggy Celebrations Card */}
        <Link
          to="/celebrations"
          className="module-card celebrations-card"
        >
          <div className="module-copy">
            <div className="module-kicker">
              <span className="module-icon"><PartyPopper size={18} /></span>
              <span>SWIGGY CELEBRATIONS</span>
            </div>
            <h2>Turn an occasion into an event.</h2>
            <p>Order party packs or book celebration-ready cafés.</p>
            <strong>Explore Celebrations →</strong>
          </div>

          <img
            src="/images/photos/pizza.jpg"
            alt="Party pizza spread"
          />
        </Link>

        {/* Campus Buddy Card */}
        <Link
          to="/buddy"
          className="module-card buddy-card"
        >
          <div className="module-copy">
            <div className="module-kicker">
              <span className="module-icon"><CalendarDays size={18} /></span>
              <span>CAMPUS BUDDY</span>
            </div>
            <h2>A better meal week starts here.</h2>
            <p>Schedule weekly hostel drops and swap or skip anytime.</p>
            <strong>Open Campus Buddy →</strong>
          </div>

          <img
            src="/images/photos/dosa.jpg"
            alt="Student breakfast dosa"
          />
        </Link>
      </section>

      {/* Slim 3rd Quick-Link Strip for Split Bill */}
      <Link
        to="/split"
        className="group flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white px-6 py-4 shadow-card hover:-translate-y-0.5 hover:shadow-lg hover:border-orange-200 transition-all cursor-pointer"
      >
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
            <Receipt size={19} />
          </span>
          <div>
            <span className="text-[11px] font-black uppercase tracking-wider text-brand">
              SPLIT BILL
            </span>
            <p className="text-sm font-bold text-ink">
              Split any order or dinner bill in seconds via UPI
            </p>
          </div>
        </div>
        <span className="text-sm font-extrabold text-brand-dark group-hover:text-brand">
          Open Split Bill →
        </span>
      </Link>
    </div>
  )
}
