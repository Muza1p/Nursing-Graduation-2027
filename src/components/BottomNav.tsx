import { BookOpen, Home, Wallet, UserRound, Images, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext';
export function BottomNav() {
  const { currentPage, navigateTo, firebaseUser } = useApp();
  const tabs = [
    ['home', 'الرئيسية', Home],
    ['payments', 'دفعاتي', Wallet],
    ['assistant', 'المساعد', Sparkles],
    ['study','الدراسة',BookOpen],
    [firebaseUser ? 'graduate_dashboard' : 'login', 'حسابي', UserRound],
  ] as const;
  return (
    <nav className="dock no-print" aria-label="الأقسام الرئيسية">
      {tabs.map(([r, t, I]) => (
        <button
          key={r}
          aria-current={r === currentPage ? 'page' : undefined}
          onClick={() => navigateTo(r)}
        >
          <I size={21} />
          {t}
        </button>
      ))}
    </nav>
  );
}
