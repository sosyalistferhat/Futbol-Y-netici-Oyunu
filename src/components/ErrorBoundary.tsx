import React from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';
import {
  ONLINE_SAVE_STORAGE_KEY,
  SAVE_STORAGE_KEY,
} from '../utils/engine';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Beklenmedik bir ekran hatası oluştu.',
    };
  }

  componentDidCatch(error: Error) {
    // Attempt non-destructive cleanup of oversized replay cache only
    try {
      [SAVE_STORAGE_KEY, ONLINE_SAVE_STORAGE_KEY].forEach((key) => {
        const raw = localStorage.getItem(key);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          if (parsed.lastOnlineReplay && Array.isArray(parsed.lastOnlineReplay.events)) {
            parsed.lastOnlineReplay.events = parsed.lastOnlineReplay.events.slice(-20);
          }
          localStorage.setItem(key, JSON.stringify(parsed));
        }
      });
    } catch {
      // Keep original saved data intact if parsing fails
    }
    console.error('[Menajerlik Kulübü] ErrorBoundary yakaladı:', error);
  }

  handleSafeReload = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-[#0B111A] text-slate-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-[#121A26] border border-amber-500/45 rounded-2xl p-6 text-center space-y-4 shadow-2xl">
          <div className="w-12 h-12 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6 text-amber-400" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-display text-xl font-extrabold text-white">
              Veriler onarılıyor...
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Beklenmedik bir veri sorunu yakalandı. Kayıtlı kariyeriniz korunuyor; güvenli yenileme ile kaldığınız yerden devam edebilirsiniz.
            </p>
          </div>
          <button
            type="button"
            onClick={this.handleSafeReload}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0B111A] font-bold text-sm cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            Güvenli Şekilde Yenile ve Devam Et
          </button>
        </div>
      </div>
    );
  }
}
