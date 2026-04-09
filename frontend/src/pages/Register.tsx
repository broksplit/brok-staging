import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Logo from '../components/Logo';
import { register } from '../services/api';
import { EMAIL_HINT, isValidEmailFormat } from '../utils/validation';

export default function Register() {
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState('');
  const [password, setPassword] = useState('');
  const [professionType, setProfessionType] = useState('');
  const [skills, setSkills] = useState('');
  const [city, setCity] = useState('');
  const [region, setRegion] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const validateEmailNow = (value: string) => {
    if (!value.trim()) {
      setEmailError('');
      return;
    }
    setEmailError(isValidEmailFormat(value) ? '' : EMAIL_HINT);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!isValidEmailFormat(email)) {
      setEmailError(EMAIL_HINT);
      setError(EMAIL_HINT);
      return;
    }
    setLoading(true);
    try {
      await register({
        email,
        password,
        full_name: fullName,
        profession_type: professionType,
        skills: skills
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        location_city: city,
        location_region: region || undefined,
        location_country: 'Italia',
      });
      navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore di connessione');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <Logo height={40} linkToDashboard={false} dark />
          <p className="text-brok-muted mt-1">Crea il tuo account</p>
        </div>
        <form
          onSubmit={handleSubmit}
          className="glass-card shadow-2xl shadow-black/40 p-8"
        >
          {error && (
            <div className="mb-4 p-3 rounded-lg bg-red-500/20 text-red-400 text-sm border border-red-500/30">{error}</div>
          )}
          <div className="space-y-4">
            <div>
              <label htmlFor="fullName" className="block text-sm font-medium text-brok-inverse mb-1">
                Nome completo
              </label>
              <input
                id="fullName"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                className="glass-field w-full py-2.5"
                placeholder="Mario Rossi"
              />
            </div>
            <div>
              <label htmlFor="professionType" className="block text-sm font-medium text-brok-inverse mb-1">
                Tipo professionista
              </label>
              <input
                id="professionType"
                type="text"
                value={professionType}
                onChange={(e) => setProfessionType(e.target.value)}
                required
                className="glass-field w-full py-2.5"
                placeholder="Designer, Sviluppatore, Copywriter..."
              />
            </div>
            <div>
              <label htmlFor="skills" className="block text-sm font-medium text-brok-inverse mb-1">
                Competenze (separate da virgola)
              </label>
              <input
                id="skills"
                type="text"
                value={skills}
                onChange={(e) => setSkills(e.target.value)}
                required
                className="glass-field w-full py-2.5"
                placeholder="Figma, UI Design, Brand Identity"
              />
            </div>
            <div>
              <label htmlFor="city" className="block text-sm font-medium text-brok-inverse mb-1">
                Città
              </label>
              <input
                id="city"
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                required
                className="glass-field w-full py-2.5"
                placeholder="Milano"
              />
            </div>
            <div>
              <label htmlFor="region" className="block text-sm font-medium text-brok-inverse mb-1">
                Regione (opzionale)
              </label>
              <input
                id="region"
                type="text"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                className="glass-field w-full py-2.5"
                placeholder="Lombardia"
              />
            </div>
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-brok-inverse mb-1">
                Email
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                inputMode="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (emailError) validateEmailNow(e.target.value);
                }}
                onBlur={() => validateEmailNow(email)}
                aria-invalid={Boolean(emailError)}
                required
                className={`glass-field w-full py-2.5 ${emailError ? 'ring-2 ring-red-500/50' : ''}`}
                placeholder="tu@email.it"
              />
              {emailError && (
                <p className="mt-1 text-sm text-red-400" role="alert">
                  {emailError}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="password" className="block text-sm font-medium text-brok-inverse mb-1">
                Password
              </label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                className="glass-field w-full py-2.5"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="mt-6 glass-btn-primary w-full py-3 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Registrazione...' : 'Registrati'}
          </button>
          <p className="mt-4 text-center text-sm text-brok-muted">
            Hai già un account?{' '}
            <Link to="/login" className="text-brok font-medium hover:underline">
              Accedi
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
