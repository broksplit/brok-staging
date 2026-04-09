import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, ChevronRight, MapPin, Sparkles, CreditCard } from 'lucide-react';
import ProfileSkillEditor from '../components/ProfileSkillEditor';
import GeoProfileEditor from '../components/GeoProfileEditor';
import { getMyProfile, getMe } from '../services/api';
import type { ProfessionalProfileMeWithSkills } from '../types';

const STEPS = [
  { id: 'welcome', label: 'Benvenuto', icon: Sparkles },
  { id: 'profile', label: 'Profilo e competenze', icon: MapPin },
  { id: 'stripe', label: 'Pagamenti', icon: CreditCard },
  { id: 'done', label: 'Fatto!', icon: Check },
];

export default function Onboarding() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [profile, setProfile] = useState<ProfessionalProfileMeWithSkills | null>(null);
  const [loading, setLoading] = useState(true);
  const [skillsSaved, setSkillsSaved] = useState(false);

  useEffect(() => {
    getMyProfile()
      .then((p) => {
        setProfile(p);
        setSkillsSaved((p?.skills?.length ?? 0) > 0);
      })
      .catch(() => setProfile(null))
      .finally(() => setLoading(false));
  }, []);

  const handleProfileSaved = () => {
    setSkillsSaved(true);
    getMyProfile().then(setProfile).catch(() => {});
  };

  const handleNext = () => {
    if (step < STEPS.length - 1) {
      setStep(step + 1);
    } else {
      localStorage.setItem('onboarding_completed', 'true');
      navigate('/dashboard');
    }
  };

  const handleSkip = () => {
    if (step === 2) {
      localStorage.setItem('onboarding_completed', 'true');
      navigate('/dashboard');
    } else {
      setStep(step + 1);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-pulse text-brok-muted">Caricamento...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <div className="max-w-2xl mx-auto px-4 py-8 md:py-12">
        {/* Stepper */}
        <div className="relative flex justify-between mb-10 px-2">
          <div className="absolute top-5 left-8 right-8 h-0.5 bg-white/20 -z-0" />
          {STEPS.map((s, i) => {
            const StepIcon = s.icon;
            const isActive = i === step;
            const isDone = i < step;
            return (
              <div
                key={s.id}
                className="flex flex-col items-center flex-1"
              >
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center border-2 transition relative z-10 ${
                    isDone
                      ? 'bg-brok text-white border-brok'
                      : isActive
                        ? 'bg-brok text-white border-brok'
                        : 'bg-white/[0.04] border-white/20 text-brok-muted backdrop-blur-sm'
                  }`}
                >
                  {isDone ? <Check className="w-5 h-5" /> : <StepIcon className="w-5 h-5" />}
                </div>
                <span
                  className={`mt-2 text-xs font-medium text-center max-w-[4rem] ${
                    isActive ? 'text-brok-inverse' : 'text-brok-muted'
                  }`}
                >
                  {s.label}
                </span>
              </div>
            );
          })}
        </div>

        {/* Content */}
        <div className="glass-card shadow-2xl shadow-black/40 p-6 md:p-10">
          {step === 0 && (
            <div className="text-center py-4">
              <div className="w-16 h-16 rounded-2xl bg-brok/30 flex items-center justify-center mx-auto mb-6">
                <Sparkles className="w-8 h-8 text-brok" />
              </div>
              <h1 className="text-2xl font-bold text-brok-inverse mb-3">
                Benvenuto su brøk
              </h1>
              <p className="text-brok-muted mb-6 max-w-md mx-auto">
                Completa il tuo profilo professionale in pochi passi. Così i clienti potranno trovarti
                e collaborare con te sui progetti.
              </p>
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex items-center gap-2 px-6 py-3 bg-brok text-white font-medium rounded-xl hover:bg-brok-hover transition"
              >
                Iniziamo
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          )}

          {step === 1 && (
            <div>
              <h2 className="text-xl font-bold text-brok-inverse mb-2">Profilo e competenze</h2>
              <p className="text-brok-muted mb-6">
                Aggiungi almeno una competenza e la tua zona di lavoro per essere visibile nella ricerca.
              </p>
              <div className="space-y-6">
                <ProfileSkillEditor onSaved={handleProfileSaved} />
                <div>
                  <h3 className="font-semibold text-brok-inverse mb-3">Zona di lavoro</h3>
                  <GeoProfileEditor
                    initialCity={profile?.city ?? ''}
                    initialLat={profile?.latitude ?? null}
                    initialLon={profile?.longitude ?? null}
                    initialRadius={profile?.search_radius_km ?? 50}
                    onSave={handleProfileSaved}
                  />
                </div>
              </div>
              <div className="mt-8 flex gap-3">
                <button
                  type="button"
                  onClick={handleNext}
                  disabled={!skillsSaved}
                  className="flex-1 py-3 px-4 bg-brok text-white font-medium rounded-xl hover:bg-brok-hover disabled:opacity-50 disabled:cursor-not-allowed transition inline-flex items-center justify-center gap-2"
                >
                  Continua
                  <ChevronRight className="w-5 h-5" />
                </button>
                {!skillsSaved && (
                  <p className="text-sm text-amber-400 self-center">
                    Salva almeno una competenza
                  </p>
                )}
              </div>
            </div>
          )}

          {step === 2 && (
            <StripeStep onNext={handleNext} onSkip={handleSkip} />
          )}

          {step === 3 && (
            <div className="text-center py-6">
              <div className="w-16 h-16 rounded-2xl bg-brok/30 flex items-center justify-center mx-auto mb-6">
                <Check className="w-8 h-8 text-brok" />
              </div>
              <h1 className="text-2xl font-bold text-brok-inverse mb-3">
                Tutto pronto!
              </h1>
              <p className="text-brok-muted mb-8">
                Il tuo profilo è attivo. Inizia a creare progetti e collaborare con altri professionisti.
              </p>
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex items-center gap-2 px-6 py-3 bg-brok text-white font-medium rounded-xl hover:bg-brok-hover transition"
              >
                Vai alla Dashboard
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StripeStep({
  onNext,
  onSkip,
}: {
  onNext: () => void;
  onSkip: () => void;
}) {
  const [user, setUser] = useState<{ stripe_account_status?: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    getMe().then(setUser).catch(() => setUser(null));
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('stripe') === 'return' || params.get('stripe') === 'refresh') {
      window.history.replaceState({}, '', '/onboarding');
      getMe().then(setUser).catch(() => setUser(null));
    }
  }, []);

  const isStripeActive = user?.stripe_account_status === 'active';

  const handleConnect = async () => {
    setLoading(true);
    setError('');
    try {
      const { getStripeOnboardingLink } = await import('../services/api');
      const { url } = await getStripeOnboardingLink();
      if (url) {
        window.location.href = url;
      } else {
        setError('Stripe non configurato. Puoi collegarlo più tardi.');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Errore di connessione.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <h2 className="text-xl font-bold text-brok-inverse mb-2">Ricevi pagamenti</h2>
      <p className="text-brok-muted mb-6">
        Collega il tuo account Stripe per ricevere i pagamenti dei progetti direttamente sul tuo conto.
      </p>
      {isStripeActive ? (
        <div className="p-4 rounded-xl bg-brok/20 border border-brok/40 mb-6">
          <p className="font-medium text-brok-inverse flex items-center gap-2">
            <Check className="w-5 h-5 text-brok" />
            Stripe collegato
          </p>
        </div>
      ) : (
        <div className="space-y-4 mb-6">
          <button
            type="button"
            onClick={handleConnect}
            disabled={loading}
            className="w-full py-3 px-4 bg-brok text-white font-medium rounded-xl hover:bg-brok-hover disabled:opacity-50 transition"
          >
            {loading ? 'Caricamento...' : 'Collega Stripe'}
          </button>
          {error && <p className="text-sm text-red-400">{error}</p>}
        </div>
      )}
      <div className="flex gap-3">
        <button
          type="button"
          onClick={onNext}
          className="flex-1 py-3 px-4 bg-brok text-white font-medium rounded-xl hover:bg-brok-hover transition"
        >
          Continua
        </button>
        {!isStripeActive && (
          <button
            type="button"
            onClick={onSkip}
            className="py-3 px-4 border border-white/20 text-brok-inverse rounded-xl hover:bg-white/10 transition"
          >
            Salta per ora
          </button>
        )}
      </div>
    </div>
  );
}
