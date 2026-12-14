import { useCallback, useEffect, useState } from 'react';
import { Info } from 'lucide-react';
import AuthorLinks from './components/AuthorLinks';
import BusinessContextBanner from './components/BusinessContextBanner';
import Navbar from './components/Navbar';
import SqlArchitectureModal from './components/SqlArchitectureModal';
import StrategicRecommendations from './components/StrategicRecommendations';
import { CurrencyProvider } from './context/CurrencyContext';
import { useCurrency } from './context/useCurrency';
import CustomerRetention from './pages/CustomerRetention';
import ExecutiveOverview from './pages/ExecutiveOverview';
import FootwearDeepDive from './pages/FootwearDeepDive';
import { loadAllDashboardData } from './utils/dataLoader';

const VALID_TABS = new Set(['executive', 'customers', 'footwear']);

function readTabFromUrl() {
  if (typeof window === 'undefined') return 'executive';
  const params = new URLSearchParams(window.location.search);
  const qTab = params.get('tab');
  if (qTab && VALID_TABS.has(qTab)) return qTab;
  const hashTab = window.location.hash.replace('#', '');
  if (hashTab && VALID_TABS.has(hashTab)) return hashTab;
  return 'executive';
}

function DashboardShell() {
  const [activeTab, setActiveTab] = useState(readTabFromUrl);
  const [sqlModalOpen, setSqlModalOpen] = useState(false);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const { currency, rate } = useCurrency();

  const handleTabChange = useCallback((nextTab) => {
    const safeTab = VALID_TABS.has(nextTab) ? nextTab : 'executive';
    setActiveTab(safeTab);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', safeTab);
      window.history.replaceState(null, '', url.toString());
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setActiveTab(readTabFromUrl());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    let cancelled = false;

    loadAllDashboardData()
      .then((dataset) => {
        if (!cancelled) {
          setData(dataset);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err?.message || 'Unable to load dashboard datasets.');
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <>
      <Navbar
        activeTab={activeTab}
        onTabChange={handleTabChange}
        onOpenSqlModal={() => setSqlModalOpen(true)}
      />

      <div className="disclosure-bar" role="note" aria-label="Currency methodology disclosure">
        <div className="disclosure-inner">
          <span className="disclosure-note">
            <Info size={14} style={{ color: 'var(--emerald)', flexShrink: 0 }} />
            <span>
              {currency === 'INR'
                ? 'Olist is a Brazilian e-commerce marketplace; INR (₹) values are shown for intuitive reading.'
                : 'Olist is a Brazilian e-commerce marketplace; currently showing original BRL (R$) dataset values.'}
            </span>
          </span>
          <span className="disclosure-rate">
            1 R$ = ₹{rate} (as of Dec 2026) · Active: {currency}
          </span>
        </div>
      </div>

      <main className="main-container">
        <BusinessContextBanner />

        {loading ? (
          <div className="state-screen" role="status" aria-live="polite">
            <div className="spinner" aria-hidden="true" />
            <p style={{ margin: 0, color: 'var(--cream)', fontWeight: 500 }}>
              Loading Olist aggregated datasets…
            </p>
            <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              Parsing 23 pre-aggregated SQL &amp; Power BI exports
            </p>
          </div>
        ) : error ? (
          <div className="state-screen" role="alert">
            <p style={{ margin: 0, color: '#fdba74', fontWeight: 600 }}>
              Failed to load dashboard data
            </p>
            <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              {error}
            </p>
          </div>
        ) : (
          <>
            {activeTab === 'executive' ? <ExecutiveOverview data={data} /> : null}
            {activeTab === 'customers' ? <CustomerRetention data={data} /> : null}
            {activeTab === 'footwear' ? <FootwearDeepDive data={data} /> : null}
            <StrategicRecommendations data={data} />
          </>
        )}
      </main>

      <footer className="footer">
        <div className="footer-inner">
          <div className="footer-copy">
            <div>
              Converted at 1 R$ = ₹{rate} (as of Dec 2026). Original dataset values are in BRL.
            </div>
            <div style={{ marginTop: '0.2rem' }}>
              Olist Marketplace Analytics · Powered by aggregated SQL exports &amp; Power BI star
              schema
            </div>
          </div>
          <AuthorLinks />
        </div>
      </footer>

      <SqlArchitectureModal open={sqlModalOpen} onClose={() => setSqlModalOpen(false)} />
    </>
  );
}

export default function App() {
  return (
    <CurrencyProvider>
      <DashboardShell />
    </CurrencyProvider>
  );
}
