import React, { useEffect, useRef, useState } from 'react';
import { X, Phone, ShieldCheck, KeyRound, Loader2, UserCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../api/client';

const ROLE_LABELS = {
  citizen: 'Citizen',
  tester: 'Field Tester',
  ngo: 'NGO Partner',
  authority: 'PHED Officer',
  admin: 'Platform Admin',
};

let firebaseModules = null;
async function loadFirebase() {
  if (!firebaseModules) {
    const [appMod, authMod] = await Promise.all([import('firebase/app'), import('firebase/auth')]);
    firebaseModules = { ...appMod, ...authMod };
  }
  return firebaseModules;
}

export default function LoginModal({ isOpen, onClose }) {
  const { requestOtp, verifyOtp, verifyFirebaseToken, loading } = useAuth();

  const [step, setStep] = useState('phone'); // 'phone' | 'otp'
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [devOtp, setDevOtp] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [demoAccounts, setDemoAccounts] = useState([]);
  const [resendIn, setResendIn] = useState(0);
  const [authMode, setAuthMode] = useState('demo');
  const [fbConfig, setFbConfig] = useState(null);
  const [fbReady, setFbReady] = useState(false);
  const [sending, setSending] = useState(false);

  const firebaseRef = useRef(null);
  const recaptchaRef = useRef(null);
  const verifierRef = useRef(null);
  const confirmationRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    setStep('phone');
    setPhone('');
    setOtp('');
    setDevOtp('');
    setMessage('');
    setError('');
    setResendIn(0);
    confirmationRef.current = null;
    setFbReady(false);

    apiFetch('/auth/config')
      .then((data) => {
        setAuthMode(data.mode || 'demo');
        setFbConfig(data.firebase || null);
      })
      .catch(() => setAuthMode('demo'));

    apiFetch('/auth/demo-accounts')
      .then((data) => setDemoAccounts(data.accounts || []))
      .catch(() => setDemoAccounts([]));
  }, [isOpen]);

  // Load the Firebase SDK only when Firebase Phone Auth is actually configured.
  useEffect(() => {
    if (!isOpen || authMode !== 'firebase' || !fbConfig) return undefined;
    let cancelled = false;

    loadFirebase()
      .then((mods) => {
        if (cancelled) return;
        const app = mods.getApps().length ? mods.getApp() : mods.initializeApp(fbConfig);
        firebaseRef.current = {
          auth: mods.getAuth(app),
          RecaptchaVerifier: mods.RecaptchaVerifier,
          signInWithPhoneNumber: mods.signInWithPhoneNumber,
        };
        setFbReady(true);
      })
      .catch(() => {
        if (!cancelled) setError('Could not load the Firebase authentication library.');
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, authMode, fbConfig]);

  useEffect(() => {
    if (resendIn <= 0) return undefined;
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  if (!isOpen) return null;

  const isFirebase = authMode === 'firebase';
  const busy = loading || sending;
  const normalizedDigits = phone.replace(/\D/g, '').slice(-10);

  // Demo mode: our own OTP generation + mock SMS provider.
  const sendDemoOtp = async (e) => {
    e?.preventDefault();
    setError('');
    setMessage('');
    try {
      const data = await requestOtp(normalizedDigits);
      setStep('otp');
      setMessage(data.message || 'OTP sent.');
      setDevOtp(data.dev_otp || '');
      setResendIn(30);
    } catch (err) {
      setError(err.message || 'Failed to send OTP.');
    }
  };

  // Firebase mode: Firebase sends the SMS after invisible reCAPTCHA.
  const sendFirebaseOtp = async (e) => {
    e?.preventDefault();
    setError('');
    setMessage('');
    setSending(true);
    try {
      if (!firebaseRef.current || !recaptchaRef.current) {
        throw new Error('Firebase authentication is not ready yet. Please try again.');
      }
      if (verifierRef.current) {
        verifierRef.current.clear();
        verifierRef.current = null;
      }
      const { auth, RecaptchaVerifier, signInWithPhoneNumber } = firebaseRef.current;
      const verifier = new RecaptchaVerifier(auth, recaptchaRef.current, { size: 'invisible' });
      verifierRef.current = verifier;
      const confirmation = await signInWithPhoneNumber(auth, `+91${normalizedDigits}`, verifier);
      confirmationRef.current = confirmation;
      setStep('otp');
      setMessage(`OTP sent by SMS to +91 ${normalizedDigits}.`);
      setResendIn(30);
    } catch (err) {
      setError(err.message || 'Failed to send OTP.');
    } finally {
      setSending(false);
    }
  };

  const sendOtp = isFirebase ? sendFirebaseOtp : sendDemoOtp;

  const confirmOtp = async (e) => {
    e.preventDefault();
    setError('');
    try {
      if (isFirebase) {
        if (!confirmationRef.current) {
          throw new Error('OTP session expired. Please request a new OTP.');
        }
        const result = await confirmationRef.current.confirm(otp);
        const idToken = await result.user.getIdToken();
        await verifyFirebaseToken(idToken);
      } else {
        await verifyOtp(normalizedDigits, otp);
      }
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to verify OTP.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-sky-400" />
              Secure Login
            </h2>
            <p className="text-xs text-slate-400">
              {isFirebase ? 'Firebase Phone Auth (India, +91)' : 'Phone + OTP verification (India, +91)'}
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4 text-xs">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 font-medium">
              {error}
            </div>
          )}
          {message && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-medium">
              {message}
            </div>
          )}

          {step === 'phone' ? (
            <form onSubmit={sendOtp} className="space-y-4">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Mobile Number</label>
                <div className="flex items-center rounded-xl border border-slate-300 overflow-hidden focus-within:border-sky-500">
                  <span className="px-3 py-2 bg-slate-100 text-slate-600 font-bold border-r border-slate-300">
                    +91
                  </span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    autoFocus
                    maxLength={10}
                    placeholder="98765 43210"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    className="flex-1 min-w-0 bg-white px-3 py-2 text-slate-900 placeholder:text-slate-400 outline-none font-semibold tracking-wide"
                  />
                  <Phone className="w-4 h-4 text-slate-400 mr-3" />
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  Indian mobile only (10 digits starting 6–9). New numbers are registered as citizens.
                </p>
              </div>

              {/* Firebase renders its invisible reCAPTCHA here. */}
              <div ref={recaptchaRef} />

              <button
                type="submit"
                disabled={busy || (isFirebase && !fbReady) || normalizedDigits.length !== 10}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold disabled:opacity-50"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                {busy ? 'Sending OTP...' : isFirebase ? 'Send OTP via SMS' : 'Send OTP'}
              </button>

              {!isFirebase && demoAccounts.length > 0 && (
                <div className="pt-3 border-t border-slate-200">
                  <div className="font-bold text-slate-600 mb-1.5 flex items-center gap-1">
                    <UserCheck className="w-3.5 h-3.5" /> Demo accounts (click to fill)
                  </div>
                  <div className="space-y-1">
                    {demoAccounts.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => setPhone(a.phone.replace(/\D/g, '').slice(-10))}
                        className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-sky-50 border border-slate-200 text-left"
                      >
                        <span className="font-semibold text-slate-700">{a.name}</span>
                        <span className="font-mono text-slate-500">{a.phone}</span>
                        <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-bold uppercase text-slate-600">
                          {ROLE_LABELS[a.role] || a.role}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </form>
          ) : (
            <form onSubmit={confirmOtp} className="space-y-4">
              <div className="text-slate-600">
                Enter the 6-digit OTP sent to <strong>+91 {normalizedDigits}</strong>.
                <button
                  type="button"
                  onClick={() => setStep('phone')}
                  className="ml-1 text-sky-700 font-bold underline"
                >
                  Change
                </button>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">One-Time Password</label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoFocus
                  maxLength={6}
                  placeholder="123456"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="w-full bg-white px-3 py-2.5 rounded-xl border border-slate-300 text-center text-lg font-extrabold tracking-[0.4em] text-slate-900 placeholder:text-slate-400 outline-none focus:border-sky-500"
                />
              </div>

              {devOtp && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900">
                  <div className="font-bold">Demo mode (no SMS provider configured)</div>
                  <div className="mt-1">
                    Your OTP is <span className="font-mono text-base font-extrabold tracking-widest">{devOtp}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOtp(devOtp)}
                    className="mt-2 px-2.5 py-1 rounded-lg bg-amber-600 text-white font-bold"
                  >
                    Use this OTP
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={busy || otp.length !== 6}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold disabled:opacity-50"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                {busy ? 'Verifying...' : 'Verify & Login'}
              </button>

              <button
                type="button"
                onClick={sendOtp}
                disabled={resendIn > 0 || busy}
                className="w-full px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-semibold disabled:opacity-50"
              >
                {resendIn > 0 ? `Resend OTP in ${resendIn}s` : 'Resend OTP'}
              </button>
            </form>
          )}

          <p className="text-[11px] text-slate-500 leading-relaxed">
            {isFirebase
              ? 'OTP delivery is handled by Firebase (Google) after a reCAPTCHA check. Your role is read from your verified phone number.'
              : 'Only PHED Authority and Admin accounts can open the officer dashboard. Citizen, tester and NGO accounts can submit reports and view the public risk map.'}
          </p>
        </div>
      </div>
    </div>
  );
}
