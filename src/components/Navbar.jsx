import { BarChart3, Download, Footprints, Layers, Users } from 'lucide-react';
import { useCurrency } from '../context/useCurrency';
import AuthorLinks from './AuthorLinks';

const TABS = [
  { id: 'executive', label: 'Executive Overview', icon: BarChart3 },
  { id: 'customers', label: 'Customer & Retention', icon: Users },
  { id: 'footwear', label: 'Footwear Deep Dive', icon: Footprints },
];

export default function Navbar({ activeTab, onTabChange }) {
  const { currency, setCurrency } = useCurrency();

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <Layers size={19} />
          </div>
          <div>
            <h1 className="brand-title">Olist Marketplace Analytics</h1>
            <p className="brand-sub">Brazilian E-Commerce Portfolio · SQL &amp; Power BI Insights</p>
          </div>
        </div>

        <nav className="nav-tabs" aria-label="Dashboard sections">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            const isFootwear = tab.id === 'footwear';
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`nav-tab ${isActive ? 'active' : ''} ${isFootwear ? 'footwear-tab' : ''}`}
                aria-current={isActive ? 'page' : undefined}
              >
                <Icon size={16} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="topbar-actions">
          <AuthorLinks compact />

          <div className="currency-pill" role="group" aria-label="Display currency">
            <button
              type="button"
              className={`currency-pill-btn ${currency === 'INR' ? 'active' : ''}`}
              onClick={() => setCurrency('INR')}
              aria-pressed={currency === 'INR'}
            >
              ₹ INR
            </button>
            <button
              type="button"
              className={`currency-pill-btn ${currency === 'BRL' ? 'active' : ''}`}
              onClick={() => setCurrency('BRL')}
              aria-pressed={currency === 'BRL'}
            >
              R$ BRL
            </button>
          </div>

          <div className="pbix-group">
            <a
              href="/olist_dashboard.pbix"
              download="olist_dashboard.pbix"
              className="btn-pbix"
              title="Downloads contain original BRL data"
            >
              <Download size={16} />
              <span>Download .pbix</span>
            </a>
            <span className="pbix-helper">Downloads contain original BRL data</span>
          </div>
        </div>
      </div>
    </header>
  );
}
