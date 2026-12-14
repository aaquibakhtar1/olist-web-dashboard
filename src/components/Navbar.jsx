import { useState } from 'react';
import { BarChart3, Code2, Download, Footprints, Layers, Menu, Users, X } from 'lucide-react';
import { useCurrency } from '../context/useCurrency';
import AuthorLinks from './AuthorLinks';

const TABS = [
  { id: 'executive', label: 'Executive Overview', icon: BarChart3 },
  { id: 'customers', label: 'Customer & Retention', icon: Users },
  { id: 'footwear', label: 'Footwear Deep Dive', icon: Footprints },
];

export default function Navbar({ activeTab, onTabChange, onOpenSqlModal }) {
  const { currency, setCurrency } = useCurrency();
  const [mobileOpen, setMobileOpen] = useState(false);

  function handleSelectTab(id) {
    onTabChange(id);
    setMobileOpen(false);
  }

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <Layers size={19} />
          </div>
          <div>
            <h1 className="brand-title">Olist Marketplace Analytics | Aaquib Akhtar</h1>
            <p className="brand-sub">Brazilian E-Commerce Portfolio · SQL &amp; Power BI Insights</p>
          </div>
        </div>

        <button
          type="button"
          className="mobile-menu-btn"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
        >
          {mobileOpen ? <X size={16} /> : <Menu size={16} />}
          <span>{mobileOpen ? 'Close' : 'Menu'}</span>
        </button>

        <div className={`topbar-collapsible ${mobileOpen ? 'open' : ''}`}>
          <nav className="nav-tabs" aria-label="Dashboard sections">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              const isFootwear = tab.id === 'footwear';
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleSelectTab(tab.id)}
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

            <button
              type="button"
              className="btn-sql-docs"
              onClick={() => {
                setMobileOpen(false);
                onOpenSqlModal();
              }}
              title="Inspect SQL queries, Star Schema, DAX measures & data pipeline"
            >
              <Code2 size={16} />
              <span>View SQL &amp; Docs</span>
            </button>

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
      </div>
    </header>
  );
}
