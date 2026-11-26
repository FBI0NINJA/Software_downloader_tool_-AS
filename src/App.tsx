import { Route, Routes, Navigate } from 'react-router-dom';
import Layout, { Logo } from './components/Layout';
import { useApp } from './lib/store';
import Home from './pages/Home';
import StorePage from './pages/Store';
import OfficePage from './pages/Office';
import Categories from './pages/Categories';
import Downloads from './pages/Downloads';
import Favorites from './pages/Favorites';
import Updates from './pages/Updates';
import Collections from './pages/Collections';
import Statistics from './pages/Statistics';
import Notifications from './pages/Notifications';
import Account from './pages/Account';
import Settings from './pages/Settings';
import { Help, Contact, About } from './pages/Info';
import Details from './pages/Details';
import Admin from './pages/Admin';

export default function App() {
  const { ready, user, t } = useApp();
  if (!ready) return <div className="flex h-full flex-col items-center justify-center gap-4"><Logo size={72} /><div className="skeleton h-1.5 w-40" /></div>;
  return <Routes>
    <Route element={<Layout />}>
      <Route index element={<Home />} /><Route path="store" element={<StorePage />} /><Route path="office" element={<OfficePage />} /><Route path="categories" element={<Categories />} />
      <Route path="downloads" element={<Downloads />} /><Route path="favorites" element={<Favorites />} /><Route path="updates" element={<Updates />} /><Route path="collections" element={<Collections />} />
      <Route path="statistics" element={<Statistics />} /><Route path="notifications" element={<Notifications />} /><Route path="account" element={<Account />} /><Route path="settings" element={<Settings />} />
      <Route path="help" element={<Help />} /><Route path="contact" element={<Contact />} /><Route path="about" element={<About />} /><Route path="software/:id" element={<Details />} />
      <Route path="admin" element={user?.role === 'admin' ? <Admin /> : <Navigate to="/" replace />} />
      <Route path="*" element={<div className="p-10 text-center">{t('noResults')}</div>} />
    </Route></Routes>;
}
