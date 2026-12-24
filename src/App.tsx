import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { MusicProvider } from './context/MusicContext';
import { Navbar } from './components/Navbar';
import { BottomNav } from './components/BottomNav';
import { HomePage } from './pages/HomePage';
import { Community } from './platform/Community';
import './platform/theme.css';

class PageBoundary extends React.Component<
  React.PropsWithChildren,
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <div className="campus workspace" role="alert">
        <h2>تعذّر فتح القسم</h2>
        <button className="primary" onClick={() => location.reload()}>
          إعادة التحميل
        </button>
      </div>
    ) : (
      this.props.children
    );
  }
}
const Footer = React.lazy(() =>
  import('./components/Footer').then((m) => ({ default: m.Footer })),
);
const ReceiptModal = React.lazy(() =>
  import('./components/ReceiptModal').then((m) => ({
    default: m.ReceiptModal,
  })),
);
const AudioPlayerBar = React.lazy(() =>
  import('./components/AudioPlayerBar').then((m) => ({
    default: m.AudioPlayerBar,
  })),
);
const EventsPage = React.lazy(() =>
  import('./pages/EventsPage').then((m) => ({ default: m.EventsPage })),
);
const ScrubNightPage = React.lazy(() =>
  import('./pages/ScrubNightPage').then((m) => ({ default: m.ScrubNightPage })),
);
const OfficialGraduationPage = React.lazy(() =>
  import('./pages/OfficialGraduationPage').then((m) => ({
    default: m.OfficialGraduationPage,
  })),
);
const Wallet = React.lazy(() =>
  import('./platform/Wallet').then((m) => ({ default: m.Wallet })),
);
const MusicLibraryPage = React.lazy(() =>
  import('./pages/MusicLibraryPage').then((m) => ({
    default: m.MusicLibraryPage,
  })),
);
const AuthPage = React.lazy(() =>
  import('./pages/AuthPage').then((m) => ({ default: m.AuthPage })),
);
const GraduateDashboard = React.lazy(() =>
  import('./pages/GraduateDashboard').then((m) => ({
    default: m.GraduateDashboard,
  })),
);
const AdminDashboard = React.lazy(() =>
  import('./pages/AdminDashboard').then((m) => ({ default: m.AdminDashboard })),
);
const GraduationStudio = React.lazy(() =>
  import('./components/GraduationStudio').then((m) => ({
    default: m.GraduationStudio,
  })),
);
const AiTrendsStudioPage = React.lazy(() =>
  import('./pages/AiTrendsStudioPage').then((m) => ({
    default: m.AiTrendsStudioPage,
  })),
);
const AnnouncementsSection = React.lazy(() =>
  import('./components/AnnouncementsSection').then((m) => ({
    default: m.AnnouncementsSection,
  })),
);
const GallerySection = React.lazy(() =>
  import('./components/GallerySection').then((m) => ({
    default: m.GallerySection,
  })),
);
const TeamSection = React.lazy(() =>
  import('./components/TeamSection').then((m) => ({ default: m.TeamSection })),
);
const Assistant = React.lazy(() =>
  import('./platform/Assistant').then((m) => ({ default: m.Assistant })),
);

const Study=React.lazy(()=>import('./study/Study'));
const MainContent: React.FC = () => {
  const {
    currentPage,
    firebaseUser,
    firebaseAuthLoading,
    isModerator,
    navigateTo,
  } = useApp();
  const locked = ['payments', 'graduate_dashboard', 'admin_dashboard'].includes(
    currentPage,
  );
  const gate =
    locked &&
    (!firebaseUser || (currentPage === 'admin_dashboard' && !isModerator));
  React.useEffect(() => {
    document.getElementById('content')?.focus({ preventScroll: true });
  }, [currentPage]);

  return (
    <div className="relative min-h-screen flex flex-col justify-between bg-[#050B16] text-[#F4F8FC] overflow-x-hidden">
      {/* Top Navbar */}
      <Navbar />

      {/* Main Content Area */}
      <main
        id="content"
        tabIndex={-1}
        data-page={currentPage}
        className="relative z-10 flex-1"
      >
        <PageBoundary key={currentPage + (firebaseUser?.uid || '')}>
          <React.Suspense
            fallback={
              <div className="campus workspace" role="status">
                جارٍ تحميل القسم…
              </div>
            }
          >
            {gate ? (
              <section className="campus workspace">
                {firebaseAuthLoading ? (
                  'جارٍ التحقق من الحساب…'
                ) : firebaseUser ? (
                  <p>هذا القسم للمشرفين المخوّلين.</p>
                ) : (
                  <>
                    <h1>سجّل الدخول أولاً</h1>
                    <p>نحتاج نتحقق من حسابك حتى نعرض سجلك الشخصي.</p>
                    <button
                      className="primary"
                      onClick={() => navigateTo('login')}
                    >
                      تسجيل الدخول
                    </button>
                  </>
                )}
              </section>
            ) : (
              <>
                {currentPage === 'community' && <Community />}
                {currentPage === 'assistant' && <Assistant />}
                {currentPage==='study' && <Study/>}
{currentPage === 'home' && <HomePage />}
                {currentPage === 'events' && <EventsPage />}
                {currentPage === 'scrub_night' && <ScrubNightPage />}
                {currentPage === 'official_grad' && <OfficialGraduationPage />}
                {currentPage === 'payments' && <Wallet />}
                {currentPage === 'music' && <MusicLibraryPage />}
                {currentPage === 'announcements' && (
                  <div className="py-6 sm:py-10">
                    <AnnouncementsSection />
                  </div>
                )}
                {currentPage === 'gallery' && (
                  <div className="py-6 sm:py-10">
                    <Community />
                    <GallerySection />
                  </div>
                )}
                {currentPage === 'team' && (
                  <div className="py-6 sm:py-10">
                    <TeamSection />
                  </div>
                )}
                {currentPage === 'login' && <AuthPage initialMode="otp" />}
                {currentPage === 'register' && (
                  <AuthPage initialMode="register" />
                )}
                {currentPage === 'graduate_dashboard' && <GraduateDashboard />}
                {currentPage === 'graduation_studio' && <GraduationStudio />}
                {currentPage === 'ai_trends_studio' && <AiTrendsStudioPage />}
                {currentPage === 'admin_dashboard' && <AdminDashboard />}
              </>
            )}
          </React.Suspense>
        </PageBoundary>
      </main>

      <React.Suspense fallback={null}>
        <div className="relative z-10">
          <Footer />
        </div>

        {/* Persistent Floating Liquid Glass Bottom Navigation (Mobile-first) */}
      </React.Suspense>
      <BottomNav />
      <React.Suspense fallback={null}>
        {/* Global Modals & Controls */}
        <ReceiptModal />
        <AudioPlayerBar />
      </React.Suspense>
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <MusicProvider>
        <MainContent />
      </MusicProvider>
    </AppProvider>
  );
}
