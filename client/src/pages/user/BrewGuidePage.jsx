import { Link } from 'react-router-dom'
import Navbar from '../../components/common/Navbar.jsx'
import Footer from '../../components/common/Footer.jsx'

const WATER_STEPS = [
  {
    step: 'STEP 01',
    icon: '💧',
    title: 'Fresh Mountain Water',
    text: 'Bring freshly drawn filtered water to a rolling boil (95°C – 100°C for CTC/Rose tea, or let cool briefly to 80°C – 85°C for Green Tea).',
  },
  {
    step: 'STEP 02',
    icon: '🥄',
    title: 'The Golden Measure',
    text: 'Add 1 generous teaspoon (approx. 2.5g) of Nethaji Tea per 180ml cup into your warmed teapot or infuser mug.',
  },
  {
    step: 'STEP 03',
    icon: '⏳',
    title: 'Cover & Steep',
    text: 'Cover with a lid and steep gently for 3 to 4 minutes (2 minutes for Green Tea) so delicate Upper Assam aromatics stay trapped in the liquor.',
  },
  {
    step: 'STEP 04',
    icon: '🍵',
    title: 'Strain & Savour',
    text: 'Strain cleanly into your cup. Enjoy the bright amber infusion black as-is, or finish with warm honey and a drop of fresh lemon.',
  },
]

const MILK_STEPS = [
  {
    step: 'STEP 01',
    icon: '🔥',
    title: 'Simmer Water Base',
    text: 'Bring 1/2 cup (90ml) filtered water to a brisk boil in a heavy saucepan. If using crushed ginger or cardamom with plain CTC, simmer it first for 1 minute.',
  },
  {
    step: 'STEP 02',
    icon: '🍃',
    title: 'Bloom the Decoction',
    text: 'Add 1.5 to 2 teaspoons (approx. 4g) of Nethaji Varam, Subash, Masala, or Top Rose Tea. Boil gently for 60 seconds to release deep coppery strength.',
  },
  {
    step: 'STEP 03',
    icon: '🥛',
    title: 'Add Milk & Sweeten',
    text: 'Pour in 1/2 cup (90ml) fresh milk plus sugar or jaggery to taste. Lower to a medium simmer for 2 to 3 minutes, swirling occasionally until caramel-gold.',
  },
  {
    step: 'STEP 04',
    icon: '☕',
    title: 'Aerate & Pour Hot',
    text: 'Pour through a fine strainer from a slight height to create classic tea-stall froth without over-boiling. Serve piping hot immediately.',
  },
]

const BLEND_TIPS = [
  {
    name: 'Varam & Subash CTC',
    recommended: 'Milk Chai or Black Tea',
    ratio: '1.5 tsp with milk • 1 tsp black',
    note: 'Rich Upper Assam malt builds brisk body that cuts effortlessly through creamy milk.',
  },
  {
    name: 'Top Rose Tea',
    recommended: 'Fragrant Milk Chai or Black',
    ratio: '1.5 tsp • 2.5 min simmer',
    note: 'Avoid over-boiling with high heat so natural rose aromatics stay bright in your cup.',
  },
  {
    name: 'Spiced Masala Tea',
    recommended: 'Classic Milk Chai',
    ratio: '2 tsp • 3 min simmer',
    note: 'Already balanced with warming spices—simmering with milk brings out creamy sweetness.',
  },
  {
    name: '100% Whole Leaf Green Tea',
    recommended: 'Water Alone Only',
    ratio: '1 tsp • 80°C • 2 min steep',
    note: 'Never boil Green Tea leaves or add milk—gentle hot water keeps liquor crisp and smooth.',
  },
]

export default function BrewGuidePage() {
  return (
    <>
      <Navbar />
      <main className="page-wrapper" style={{ background: 'var(--cream)' }}>
        {/* Header */}
        <section className="brew-page-hero">
          <div className="container">
            <div className="luxury-page-header" style={{ marginBottom: '1.75rem' }}>
              <div className="section-eyebrow">Nethaji Master Blender Ritual</div>
              <h1 className="luxury-page-title">Brew Craft</h1>
              <p className="luxury-page-subtitle">
                Every great cup begins with timing — master both our pure water infusion and rich traditional milk chai on one page
              </p>
              <div className="luxury-gold-divider" />
            </div>

            <div className="brew-quick-nav">
              <a href="#water-method" className="brew-jump-pill">
                <span>💧</span> With Water Alone
              </a>
              <a href="#milk-method" className="brew-jump-pill">
                <span>🥛</span> With Milk (Chai)
              </a>
              <a href="#blend-guide" className="brew-jump-pill">
                <span>🍃</span> Ratios by Blend
              </a>
              <Link to="/#products" className="brew-jump-pill brew-jump-cta">
                Shop Fresh Teas →
              </Link>
            </div>
          </div>
        </section>

        {/* Method 1: Water Alone */}
        <section id="water-method" className="brewing-section">
          <div className="container">
            <div className="brew-method-header">
              <div>
                <span className="brew-method-badge">Method 01 · Pure Infusion (No Milk)</span>
                <h2 className="section-title" style={{ marginTop: '0.5rem', marginBottom: '0.35rem' }}>
                  With Water Alone
                </h2>
                <p className="section-subtitle" style={{ margin: 0, textAlign: 'left', maxWidth: 'none' }}>
                  Clean, aromatic extraction ideal for Green Tea, delicate black CTC liquor, or floral Top Rose Tea without milk.
                </p>
              </div>
              <div className="brew-ratio-chips">
                <span>🥄 2.5g / cup</span>
                <span>💧 180ml water</span>
                <span>🌡️ 80°C – 100°C</span>
                <span>⏳ 3 – 4 mins</span>
              </div>
            </div>

            <div className="brewing-grid">
              {WATER_STEPS.map((item) => (
                <div key={item.step} className="brew-card">
                  <span className="brew-step-number">{item.step}</span>
                  <div className="brew-icon">{item.icon}</div>
                  <h3 className="brew-title">{item.title}</h3>
                  <p className="brew-text">{item.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Method 2: With Milk */}
        <section id="milk-method" className="brewing-section brew-section-tinted">
          <div className="container">
            <div className="brew-method-header">
              <div>
                <span className="brew-method-badge brew-method-badge-gold">Method 02 · Classic Kadak Chai</span>
                <h2 className="section-title" style={{ marginTop: '0.5rem', marginBottom: '0.35rem' }}>
                  With Milk (South Indian &amp; Assam Chai)
                </h2>
                <p className="section-subtitle" style={{ margin: 0, textAlign: 'left', maxWidth: 'none' }}>
                  Velvety, full-bodied chai brewed for Nethaji Varam, Subash CTC, Spiced Masala, and Top Rose Tea.
                </p>
              </div>
              <div className="brew-ratio-chips">
                <span>🥄 4g / cup</span>
                <span>🥛 50% Milk : 50% Water</span>
                <span>🔥 Medium Simmer</span>
                <span>⏳ 3 – 4 mins</span>
              </div>
            </div>

            <div className="brewing-grid">
              {MILK_STEPS.map((item) => (
                <div key={item.step} className="brew-card">
                  <span className="brew-step-number">{item.step}</span>
                  <div className="brew-icon">{item.icon}</div>
                  <h3 className="brew-title">{item.title}</h3>
                  <p className="brew-text">{item.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Blend Cheat Sheet & Care */}
        <section id="blend-guide" className="brewing-section">
          <div className="container">
            <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
              <div className="section-eyebrow">Quick Reference</div>
              <h2 className="section-title">Master Blender Notes by Tea Variety</h2>
            </div>

            <div className="brew-tips-grid">
              {BLEND_TIPS.map((tip) => (
                <div key={tip.name} className="brew-tip-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
                    <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '1.05rem', color: 'var(--tea-deep)', margin: 0 }}>
                      {tip.name}
                    </h3>
                    <span className="badge badge-green">{tip.recommended}</span>
                  </div>
                  <div style={{ fontSize: '0.8125rem', fontWeight: 700, color: 'var(--gold-dark)', marginBottom: '0.4rem' }}>
                    {tip.ratio}
                  </div>
                  <p style={{ fontSize: '0.875rem', color: 'var(--gray-600)', margin: 0, lineHeight: 1.55 }}>
                    {tip.note}
                  </p>
                </div>
              ))}
            </div>

            <div style={{ textAlign: 'center', marginTop: '2.5rem' }}>
              <Link to="/#products" id="brew-shop-cta" className="btn btn-primary">
                Browse Fresh Tea Blends →
              </Link>
            </div>
          </div>
        </section>

        <Footer />
      </main>
    </>
  )
}
