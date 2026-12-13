import { BarChart3, Download, Footprints, Layers, Users } from 'lucide-react';

const TABS = [
  { id: 'executive', label: 'Executive Overview', icon: BarChart3 },
  { id: 'customers', label: 'Customer & Retention', icon: Users },
  { id: 'footwear', label: 'Footwear Deep Dive', icon: Footprints },
];

export default function Navbar({ activeTab, onTabChange }) {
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

        <a
          href="/olist_dashboard.pbix"
          download="olist_dashboard.pbix"
          className="btn-pbix"
          title="Download Power BI Desktop workbook (.pbix)"
        >
          <Download size={16} />
          <span>Download .pbix</span>
        </a>
      </div>
    </header>
  );
}
