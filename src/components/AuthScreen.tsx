import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  RotateCcw,
  ShieldCheck,
  Trophy,
  User as UserIcon,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  registerWithEmailPassword,
  signInWithEmailPassword,
  signInWithGoogle,
} from '../firebase';
import { GameState } from '../types';

interface AuthScreenProps {
  hasSavedCareer: boolean;
  savedClubName?: string;
  savedWeek?: number;
  savedSeason?: number;
  authUser: User | null;
  whatsappHref?: string;
  onResumeSaved: () => void;
  onAuthenticated: (info: {
    name: string;
    email: string;
    phone?: string;
    authMethod: 'google' | 'email' | 'phone' | 'local';
    uid?: string;
    alreadyExists?: boolean;
    existingCareer?: GameState | null;
  }) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  hasSavedCareer,
  savedClubName,
  savedWeek,
  savedSeason,
  authUser,
  whatsappHref = 'https://wa.me/905550000000?text=Merhaba%20Menajerlik%20Kul%C3%BCb%C3%BC%20Destek!',
  onResumeSaved,
  onAuthenticated,
}) => {
  const [mode, setMode] = useState<'main' | 'email_login' | 'email_register'>('main');
  const [nameInput, setNameInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      const res = await signInWithGoogle();
      onAuthenticated({
        name: res.user.displayName || 'Teknik Direktör',
        email: res.user.email || '',
        authMethod: 'google',
        uid: res.user.uid,
        alreadyExists: res.alreadyExists,
        existingCareer: res.existingCareer,
      });
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user') {
        setErrorMsg('Google giriş penceresi kapatıldı.');
      } else if (code === 'auth/popup-blocked') {
        setErrorMsg('Açılır pencere engellendi. Lütfen izin verip tekrar deneyin.');
      } else {
        setErrorMsg('Google ile giriş yapılamadı. E-posta/Şifre ile devam edebilir veya tekrar deneyebilirsiniz.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    const cleanEmail = emailInput.trim().toLowerCase();
    if (!cleanEmail.includes('@') || passwordInput.length < 6) {
      setErrorMsg('Lütfen geçerli bir e-posta ve en az 6 karakterli şifre girin.');
      return;
    }
    setBusy(true);
    try {
      const res = await signInWithEmailPassword(cleanEmail, passwordInput);
      onAuthenticated({
        name: res.user.displayName || cleanEmail.split('@')[0] || 'Teknik Direktör',
        email: res.user.email || cleanEmail,
        authMethod: 'email',
        uid: res.user.uid,
        alreadyExists: res.alreadyExists,
        existingCareer: res.existingCareer,
      });
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
        setErrorMsg('E-posta adresi veya şifre hatalı. Hesabınız yoksa "Kayıt Ol" sekmesini kullanın.');
      } else if (code === 'auth/invalid-email') {
        setErrorMsg('Geçersiz e-posta adresi formatı.');
      } else if (code === 'auth/operation-not-allowed') {
        setErrorMsg('E-posta girişi şu an kullanılamıyor. Lütfen Google ile giriş yapın.');
      } else {
        setErrorMsg('Giriş yapılamadı. Lütfen bilgilerinizi kontrol edip tekrar deneyin.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleEmailRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    const cleanEmail = emailInput.trim().toLowerCase();
    const cleanName = nameInput.trim();
    if (!cleanEmail.includes('@')) {
      setErrorMsg('Lütfen geçerli bir e-posta adresi girin.');
      return;
    }
    if (passwordInput.length < 6) {
      setErrorMsg('Şifre en az 6 karakter olmalıdır.');
      return;
    }
    setBusy(true);
    try {
      const res = await registerWithEmailPassword(cleanEmail, passwordInput, cleanName);
      onAuthenticated({
        name: res.user.displayName || cleanName || cleanEmail.split('@')[0] || 'Teknik Direktör',
        email: res.user.email || cleanEmail,
        authMethod: 'email',
        uid: res.user.uid,
        alreadyExists: res.alreadyExists,
        existingCareer: res.existingCareer,
      });
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/email-already-in-use') {
        setErrorMsg('Bu hesapla zaten kayıtlı bir menajer profiliniz bulunuyor. Lütfen "Giriş Yap" sekmesinden mevcut kariyerinize bağlanın.');
        setMode('email_login');
      } else if (code === 'auth/weak-password') {
        setErrorMsg('Şifre çok zayıf. En az 6 karakter kullanın.');
      } else if (code === 'auth/invalid-email') {
        setErrorMsg('Geçersiz e-posta adresi formatı.');
      } else if (code === 'auth/operation-not-allowed') {
        setErrorMsg('E-posta kaydı şu an kullanılamıyor. Lütfen Google ile giriş yapın.');
      } else {
        setErrorMsg('Kayıt işlemi tamamlanamadı. Google ile hızlı giriş yapabilirsiniz.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#0B111A] text-slate-100 flex flex-col justify-center relative overflow-hidden">
      <img
        src="/src/assets/images/stadium_hero_night_1797328992901.jpg"
        alt="Menajerlik Kulübü gece stadyum atmosferi"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover opacity-30"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#0B111A]/80 via-[#0B111A]/85 to-[#0B111A]" />

      <div className="relative z-10 w-full max-w-md mx-auto px-4 py-8">
        {/* Prominent Top Resume Button when saved career exists */}
        {hasSavedCareer && (
          <button
            onClick={onResumeSaved}
            className="w-full mb-5 flex items-center justify-between gap-3 px-5 py-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#0B111A] font-bold shadow-lg shadow-emerald-950/50 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-[#0B111A]/15 flex items-center justify-center shrink-0">
                <RotateCcw className="w-5 h-5" />
              </div>
              <div className="text-left min-w-0">
                <div className="text-sm sm:text-base leading-tight">Kayıtlı Kariyere Devam Et</div>
                <div className="text-xs font-medium opacity-80 truncate">
                  {savedClubName ?? 'Kulüp'} · Sezon {savedSeason ?? 1}, Hafta {savedWeek ?? 1}
                </div>
              </div>
            </div>
            <ArrowRight className="w-5 h-5 shrink-0" />
          </button>
        )}

        {/* Main Auth Card */}
        <div className="bg-[#121A26]/95 border border-[#243247] rounded-2xl p-6 sm:p-7 shadow-2xl backdrop-blur">
          <div className="text-center mb-6">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 mb-3">
              <Trophy className="w-6 h-6" />
            </div>
            <h1 className="font-display text-3xl font-extrabold text-white tracking-tight">
              Menajerlik <span className="text-emerald-400">Kulübü</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1.5 leading-relaxed">
              Kulübünü kur, takımını yönet ve her cihazdan devam et.
            </p>
          </div>

          {authUser && (
            <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-emerald-500/12 border border-emerald-500/35 flex items-center gap-2 text-xs text-emerald-200">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="truncate">
                Oturum açık: <strong>{authUser.displayName || authUser.email}</strong>
              </span>
            </div>
          )}

          {errorMsg && (
            <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-rose-500/12 border border-rose-500/40 flex items-start gap-2 text-xs text-rose-200 leading-relaxed">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-emerald-500/12 border border-emerald-500/40 flex items-start gap-2 text-xs text-emerald-200 leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>{infoMsg}</span>
            </div>
          )}

          {mode === 'main' ? (
            <div className="space-y-3">
              <button
                onClick={handleGoogleLogin}
                disabled={busy}
                className="w-full flex items-center justify-center gap-2.5 py-3 px-4 rounded-xl bg-white hover:bg-slate-100 disabled:opacity-60 text-slate-900 font-semibold text-sm transition-colors cursor-pointer"
              >
                {busy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z" />
                    <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z" />
                    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z" />
                  </svg>
                )}
                Google ile Giriş Yap
              </button>

              <button
                onClick={() => {
                  setErrorMsg(null);
                  setInfoMsg(null);
                  setMode('email_login');
                }}
                disabled={busy}
                className="w-full flex items-center justify-center gap-2.5 py-3 px-4 rounded-xl bg-[#182232] hover:bg-[#223047] border border-[#2D3E57] text-white font-semibold text-sm transition-colors cursor-pointer"
              >
                <Mail className="w-4 h-4 text-emerald-400" />
                E-posta & Şifre ile Giriş / Kayıt Ol
              </button>

              <div className="relative py-1">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-[#243247]" />
                </div>
                <div className="relative flex justify-center">
                  <span className="bg-[#121A26] px-3 text-[11px] text-slate-500">veya</span>
                </div>
              </div>

              <button
                onClick={() =>
                  onAuthenticated({
                    name: authUser?.displayName || 'Teknik Direktör',
                    email: authUser?.email || '',
                    authMethod: authUser ? 'google' : 'local',
                  })
                }
                className="w-full py-2.5 px-4 rounded-xl bg-transparent hover:bg-[#182232] border border-[#243247] text-slate-300 text-xs sm:text-sm font-medium transition-colors cursor-pointer"
              >
                {authUser ? 'Kulüp Seçimine Devam Et' : 'Misafir Olarak Başla'}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Segmented Giriş Yap / Kayıt Ol Switch */}
              <div className="grid grid-cols-2 gap-1 bg-[#0B111A] border border-[#243247] rounded-xl p-1">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setInfoMsg(null);
                    setMode('email_login');
                  }}
                  className={`py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    mode === 'email_login' ? 'bg-emerald-500 text-[#0B111A]' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Giriş Yap
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setInfoMsg(null);
                    setMode('email_register');
                  }}
                  className={`py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    mode === 'email_register' ? 'bg-emerald-500 text-[#0B111A]' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Kayıt Ol
                </button>
              </div>

              <form
                onSubmit={mode === 'email_login' ? handleEmailLogin : handleEmailRegister}
                className="space-y-3"
              >
                {mode === 'email_register' && (
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Menajer Adı</label>
                    <div className="relative">
                      <UserIcon className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={nameInput}
                        onChange={(e) => setNameInput(e.target.value)}
                        placeholder="Ör: Kaan Yılmaz"
                        maxLength={40}
                        className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-[#0B111A] border border-[#243247] text-white text-sm"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs text-slate-300 mb-1">E-posta Adresi</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="ornek@eposta.com"
                      className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-[#0B111A] border border-[#243247] text-white text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-slate-300 mb-1">Şifre</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="En az 6 karakter"
                      className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-[#0B111A] border border-[#243247] text-white text-sm"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-[#0B111A] font-semibold text-sm cursor-pointer"
                >
                  {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                  {mode === 'email_login' ? 'Giriş Yap' : 'Ücretsiz Hesap Oluştur'}
                </button>
              </form>

              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setInfoMsg(null);
                  setMode('main');
                }}
                className="w-full py-2 text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Geri Dön
              </button>
            </div>
          )}

          <div className="mt-4 pt-4 border-t border-[#243247]">
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#16A34A]/15 hover:bg-[#16A34A] border border-[#16A34A]/50 text-[#4ADE80] hover:text-white font-semibold text-xs sm:text-sm transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              <span>WhatsApp Canlı Destek</span>
            </a>
          </div>
        </div>

        <p className="text-center text-[11px] text-slate-500 mt-4">
          Menajerlik Kulübü · Tek hesap kuralı: Her e-posta adresiyle 1 menajer profili açılabilir.
        </p>
      </div>
    </div>
  );
};
