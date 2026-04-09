import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  User,
  Briefcase,
  MapPin,
  Wrench,
  CreditCard,
  ArrowLeft,
  Check,
} from 'lucide-react';
import ProfileSkillEditor from '../components/ProfileSkillEditor';
import GeoProfileEditor from '../components/GeoProfileEditor';
import {
  getMe,
  getMyProfileOrNull,
  getSearchFilters,
  getStripeOnboardingLink,
  updateMe,
  updateMyProfile,
  uploadAvatar,
  getAssetUrl,
} from '../services/api';
import type { ProfessionalProfileMeWithSkills } from '../types';
import type { User as UserType } from '../types';

const SECTIONS = [
  { id: 'personali', label: 'Personali', icon: User },
  { id: 'professionale', label: 'Professionale', icon: Briefcase },
  { id: 'posizione', label: 'Posizione', icon: MapPin },
  { id: 'competenze', label: 'Competenze', icon: Wrench },
  { id: 'stripe', label: 'Stripe', icon: CreditCard },
] as const;

const TAX_REGIMES = [
  {
    id: 'forfettario',
    label: 'Forfettario',
    desc: 'Limite 65.000€/anno, Tasse 5-15%',
  },
  {
    id: 'ordinario',
    label: 'Ordinario',
    desc: 'Contabilità piena, IVA inclusa',
  },
  {
    id: 'altro',
    label: 'Altro / Non so',
    desc: 'Configurabile dopo',
  },
] as const;

const CATEGORIES = [
  { id: 'Tech & Digital', label: 'Tech & Digitale', icon: '💻' },
  { id: 'Creativi & Media', label: 'Creativi & Visivi', icon: '🎨' },
  { id: 'Consulenza & Business', label: 'Consulenza & Business', icon: '💼' },
] as const;

export default function Profile() {
  const [user, setUser] = useState<UserType | null>(null);
  const [profile, setProfile] = useState<ProfessionalProfileMeWithSkills | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeSection, setActiveSection] = useState<string>('personali');

  // Form state - Dati Personali
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [bio, setBio] = useState('');
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [stripeError, setStripeError] = useState<string | null>(null);

  // Form state - Dati Professionali
  const [taxRegime, setTaxRegime] = useState<string | null>(null);
  const [vatNumber, setVatNumber] = useState('');
  const [atecoCode, setAtecoCode] = useState('');
  const [hasVat, setHasVat] = useState<boolean | null>(null);
  const [primaryCategory, setPrimaryCategory] = useState<string | null>(null);
  const [primaryProfession, setPrimaryProfession] = useState<string | null>(null);
  const [hourlyRate, setHourlyRate] = useState('');
  const [skillsCatalog, setSkillsCatalog] = useState<Record<string, Record<string, string[]>>>({});

  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [userData, profileData, catalog] = await Promise.all([
        getMe(),
        getMyProfileOrNull(),
        getSearchFilters(),
      ]);
      setSkillsCatalog(catalog || {});
      setUser(userData);
      if (profileData) {
        setProfile(profileData);
        setFullName(userData.full_name);
        setPhone(profileData.phone || '');
        setBio(profileData.bio || '');
        setPortfolioUrl(profileData.portfolio_url || '');
        setLinkedinUrl(profileData.linkedin_url || '');
        setTaxRegime(profileData.tax_regime || null);
        setVatNumber(userData.vat_number || '');
        setAtecoCode(profileData.ateco_code || '');
        setHasVat(profileData.has_vat ?? (userData.vat_number ? true : null));
        setPrimaryCategory(profileData.primary_category || null);
        setPrimaryProfession(profileData.primary_profession || null);
        setHourlyRate(profileData.hourly_rate != null ? String(profileData.hourly_rate) : '');
      } else {
        setFullName(userData.full_name);
        setVatNumber(userData.vat_number || '');
      }
    } catch {
      setProfile(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const progress = profile
    ? Math.round(
        (([
          fullName.trim(),
          profile.city,
          profile.latitude,
          (profile.skills?.length ?? 0) > 0,
          user?.stripe_account_status === 'active',
        ].filter(Boolean).length /
          5) *
          100)
      )
    : 0;

  const handleSaveAll = async () => {
    setSaving(true);
    try {
      let hourlyParsed: number | null = null;
      if (hourlyRate.trim()) {
        const n = parseFloat(hourlyRate.replace(',', '.').replace(/\s/g, ''));
        if (!Number.isFinite(n) || n < 0) {
          alert('Inserisci un importo orario valido (numero maggiore o uguale a zero).');
          setSaving(false);
          return;
        }
        hourlyParsed = n;
      }

      if (fullName.trim() !== user?.full_name) {
        await updateMe({ full_name: fullName.trim() });
        setUser((u) => (u ? { ...u, full_name: fullName.trim() } : null));
      }
      await updateMyProfile({
        phone: phone.trim() || null,
        bio: bio.trim() || null,
        portfolio_url: portfolioUrl.trim() || null,
        linkedin_url: linkedinUrl.trim() || null,
        tax_regime: taxRegime || null,
        vat_number: vatNumber.trim() || null,
        ateco_code: atecoCode.trim() || null,
        has_vat: hasVat,
        primary_category: primaryCategory || null,
        primary_profession: primaryProfession || null,
        hourly_rate: hourlyParsed,
      });
      await loadData();
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Errore nel salvataggio');
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarClick = () => fileInputRef.current?.click();

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const valid = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
    if (!valid.includes(file.type)) {
      alert('Formato non supportato. Usa JPG, PNG, GIF o WebP.');
      return;
    }
    setAvatarUploading(true);
    try {
      const { avatar_url } = await uploadAvatar(file);
      await updateMyProfile({ avatar_url });
      await loadData();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Errore caricamento');
    } finally {
      setAvatarUploading(false);
      e.target.value = '';
    }
  };

  const handleConnectStripe = async () => {
    setStripeError(null);
    try {
      const { url } = await getStripeOnboardingLink();
      if (url) window.location.href = url;
    } catch (e) {
      setStripeError(e instanceof Error ? e.message : 'Errore Stripe');
    }
  };

  const scrollToSection = (id: string) => {
    setActiveSection(id);
    sectionRefs.current[id]?.scrollIntoView({ behavior: 'smooth' });
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-brok-muted">Caricamento...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <div className="max-w-4xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2 text-brok-muted hover:text-brok-inverse text-sm font-medium"
          >
            <ArrowLeft className="w-4 h-4" />
            Dashboard
          </Link>
          <h1 className="text-2xl font-bold text-brok-inverse flex-1 text-center">
            IL MIO PROFILO
          </h1>
          <button
            type="button"
            onClick={handleSaveAll}
            disabled={saving}
            className="px-6 py-3 bg-brok text-white font-semibold rounded-xl hover:bg-brok-hover disabled:opacity-50"
          >
            {saving ? 'Salvataggio...' : 'Salva tutto'}
          </button>
        </div>

        {/* Progress */}
        <div className="mb-8">
          <div className="flex justify-between text-sm text-brok-muted mb-2">
            <span>Completamento profilo</span>
            <span>{progress}%</span>
          </div>
          <div className="h-2 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-brok rounded-full transition-all duration-500"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        {/* Anchor nav */}
        <nav className="flex flex-wrap gap-2 mb-10">
          {SECTIONS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => scrollToSection(id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition ${
                activeSection === id
                  ? 'bg-brok/30 text-brok border-2 border-brok'
                  : 'bg-white/5 text-brok-muted border border-white/10 hover:bg-white/10 hover:text-brok-inverse'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </nav>

        <div className="space-y-8">
          {/* SEZIONE 1 - DATI PERSONALI */}
          <section
            ref={(el) => {
              sectionRefs.current.personali = el;
            }}
            id="personali"
            className="glass-card p-6 shadow-lg shadow-black/10"
          >
            <h2 className="flex items-center gap-2 text-lg font-semibold text-brok-inverse mb-6">
              <User className="w-5 h-5 text-brok" />
              DATI PERSONALI
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="flex flex-col items-center gap-4">
                <button
                  type="button"
                  onClick={handleAvatarClick}
                  disabled={avatarUploading}
                  className="w-24 h-24 rounded-full overflow-hidden bg-white/5 border-2 border-dashed border-white/20 hover:border-brok/50 flex items-center justify-center transition"
                >
                  {profile?.avatar_url ? (
                    <img
                      src={getAssetUrl(profile.avatar_url) || ''}
                      alt="Avatar"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-brok-muted text-4xl font-bold">
                      {fullName.charAt(0) || '?'}
                    </span>
                  )}
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/gif,image/webp"
                  onChange={handleAvatarChange}
                  className="hidden"
                />
                <p className="text-xs text-brok-muted text-center">
                  Clicca per caricare foto
                </p>
              </div>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-brok-inverse mb-1">
                    Nome completo *
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="glass-field w-full py-2.5"
                    placeholder="Mario Rossi"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-brok-muted mb-1">
                    Email (non modificabile)
                  </label>
                  <p className="px-4 py-2.5 rounded-lg bg-white/5 text-brok-muted text-sm">
                    {user?.email}
                  </p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-brok-inverse mb-1">
                    Telefono
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="glass-field w-full py-2.5"
                    placeholder="+39 333 1234567"
                  />
                </div>
              </div>
            </div>
            <div className="mt-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-brok-inverse mb-1">
                  Bio professionale
                </label>
                <textarea
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  maxLength={300}
                  rows={4}
                  className="glass-field w-full py-2.5 resize-none"
                  placeholder="Presentati in poche righe..."
                />
                <p className="text-xs text-brok-muted mt-1">
                  {bio.length}/300 caratteri
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-brok-inverse mb-1">
                    Sito web / Portfolio
                  </label>
                  <input
                    type="url"
                    value={portfolioUrl}
                    onChange={(e) => setPortfolioUrl(e.target.value)}
                    className="glass-field w-full py-2.5"
                    placeholder="https://..."
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-brok-inverse mb-1">
                    Profilo LinkedIn
                  </label>
                  <input
                    type="url"
                    value={linkedinUrl}
                    onChange={(e) => setLinkedinUrl(e.target.value)}
                    className="glass-field w-full py-2.5"
                    placeholder="https://linkedin.com/in/..."
                  />
                </div>
              </div>
            </div>
          </section>

          {/* SEZIONE 2 - DATI PROFESSIONALI */}
          <section
            ref={(el) => {
              sectionRefs.current.professionale = el;
            }}
            id="professionale"
            className="glass-card p-6 shadow-lg shadow-black/10"
          >
            <h2 className="flex items-center gap-2 text-lg font-semibold text-brok-inverse mb-6">
              <Briefcase className="w-5 h-5 text-brok" />
              DATI PROFESSIONALI E FISCALI
            </h2>
            <div className="space-y-8">
              <div>
                <label className="block text-sm font-medium text-brok-inverse mb-3">
                  Regime fiscale *
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {TAX_REGIMES.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setTaxRegime(r.id)}
                      className={`p-4 rounded-xl border-2 text-left transition ${
                        taxRegime === r.id
                          ? 'border-brok bg-brok/20 text-brok-inverse'
                          : 'border-white/10 bg-white/5 text-brok-muted hover:border-white/20'
                      }`}
                    >
                      <span className="flex items-center gap-2 font-medium">
                        {taxRegime === r.id && <Check className="w-5 h-5 text-brok" />}
                        {r.label}
                      </span>
                      <p className="text-xs mt-1 opacity-80">{r.desc}</p>
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-brok-inverse mb-1">
                    Partita IVA *
                  </label>
                  <input
                    type="text"
                    value={vatNumber}
                    onChange={(e) => setVatNumber(e.target.value)}
                    className="glass-field w-full py-2.5"
                    placeholder="IT 12345678901"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-brok-inverse mb-1">
                    Codice ATECO
                  </label>
                  <input
                    type="text"
                    value={atecoCode}
                    onChange={(e) => setAtecoCode(e.target.value)}
                    className="glass-field w-full py-2.5"
                    placeholder="es. 62.01.09"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-brok-inverse mb-2">
                  Hai già la P.IVA?
                </label>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="hasVat"
                      checked={hasVat === true}
                      onChange={() => setHasVat(true)}
                      className="accent-brok"
                    />
                    <span className="text-brok-inverse">Sì</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="hasVat"
                      checked={hasVat === false}
                      onChange={() => setHasVat(false)}
                      className="accent-brok"
                    />
                    <span className="text-brok-inverse">No, la sto aprendo</span>
                  </label>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-brok-inverse mb-3">
                  In quale area lavori principalmente? *
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {CATEGORIES.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setPrimaryCategory(c.id);
                        setPrimaryProfession(null);
                      }}
                      className={`p-4 rounded-xl border-2 text-center transition ${
                        primaryCategory === c.id
                          ? 'border-brok bg-brok/20 text-brok-inverse'
                          : 'border-white/10 bg-white/5 text-brok-muted hover:border-white/20'
                      }`}
                    >
                      <span className="text-2xl block mb-1">{c.icon}</span>
                      <span className="text-sm font-medium">{c.label}</span>
                    </button>
                  ))}
                </div>
              </div>
              {primaryCategory && skillsCatalog[primaryCategory] && (
                <div>
                  <label className="block text-sm font-medium text-brok-inverse mb-3">
                    Che tipo di professionista sei? *
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {Object.keys(skillsCatalog[primaryCategory]).map((prof) => (
                      <button
                        key={prof}
                        type="button"
                        onClick={() => setPrimaryProfession(primaryProfession === prof ? null : prof)}
                        className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
                          primaryProfession === prof
                            ? 'bg-brok text-white'
                            : 'border border-white/20 bg-white/5 text-brok-inverse hover:border-brok/50'
                        }`}
                      >
                        {prof}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-brok-inverse mb-1">
                  Tariffa oraria indicativa
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-brok-muted">€</span>
                  <input
                    type="text"
                    value={hourlyRate}
                    onChange={(e) => setHourlyRate(e.target.value.replace(/[^0-9,.]/g, ''))}
                    className="glass-field w-28 py-2.5 rounded-lg"
                    placeholder="75"
                  />
                  <span className="text-brok-muted">/ora</span>
                </div>
                <p className="text-xs text-brok-muted mt-1">
                  Visibile ai chief che ti cercano. Non vincolante.
                </p>
              </div>
            </div>
          </section>

          {/* SEZIONE 3 - POSIZIONE */}
          <section
            ref={(el) => {
              sectionRefs.current.posizione = el;
            }}
            id="posizione"
            className="glass-card p-6 shadow-lg shadow-black/10"
          >
            <h2 className="flex items-center gap-2 text-lg font-semibold text-brok-inverse mb-2">
              <MapPin className="w-5 h-5 text-brok" />
              Dove operi?
            </h2>
            <p className="text-sm text-brok-muted mb-6">
              I chief ti trovano cercando professionisti nella tua zona.
            </p>
            <GeoProfileEditor
              initialCity={profile?.city ?? ''}
              initialLat={profile?.latitude ?? null}
              initialLon={profile?.longitude ?? null}
              initialRadius={profile?.search_radius_km ?? 50}
              onSave={loadData}
            />
          </section>

          {/* SEZIONE 4 - COMPETENZE */}
          <section
            ref={(el) => {
              sectionRefs.current.competenze = el;
            }}
            id="competenze"
            className="glass-card p-6 shadow-lg shadow-black/10"
          >
            <h2 className="flex items-center gap-2 text-lg font-semibold text-brok-inverse mb-6">
              <Wrench className="w-5 h-5 text-brok" />
              COMPETENZE
            </h2>
            <ProfileSkillEditor onSaved={loadData} showGeoSection={false} />
          </section>

          {/* SEZIONE 5 - STRIPE */}
          <section
            ref={(el) => {
              sectionRefs.current.stripe = el;
            }}
            id="stripe"
            className="glass-card p-6 shadow-lg shadow-black/10"
          >
            <h2 className="flex items-center gap-2 text-lg font-semibold text-brok-inverse mb-2">
              <CreditCard className="w-5 h-5 text-brok" />
              ACCOUNT STRIPE
            </h2>
            <p className="text-sm text-brok-muted mb-6">
              Collega il tuo account Stripe per ricevere pagamenti direttamente quando un
              cliente paga un progetto brøk.
            </p>
            {user?.stripe_account_status === 'active' ? (
              <div className="p-6 rounded-xl bg-brok/20 border border-brok/40">
                <p className="font-medium text-brok-inverse flex items-center gap-2">
                  <Check className="w-5 h-5 text-brok" />
                  Account Stripe attivo
                </p>
                <p className="text-sm text-brok-muted mt-1">
                  Puoi ricevere pagamenti
                </p>
                <a
                  href="https://dashboard.stripe.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block mt-3 text-sm text-brok hover:underline"
                >
                  Gestisci account Stripe ↗
                </a>
              </div>
            ) : (
              <div className="p-6 rounded-xl border-2 border-amber-500/50 bg-amber-500/10">
                <p className="font-medium text-amber-400 flex items-center gap-2">
                  ⚠️ Account non collegato
                </p>
                <button
                  type="button"
                  onClick={handleConnectStripe}
                  className="mt-4 w-full py-4 px-6 bg-brok text-white font-semibold rounded-xl hover:bg-brok-hover text-lg"
                >
                  🔗 COLLEGA IL TUO ACCOUNT STRIPE
                </button>
                {stripeError && (
                  <p className="mt-4 text-sm text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-3">
                    {stripeError}
                  </p>
                )}
                <p className="text-xs text-brok-muted mt-3 text-center">
                  Ci vogliono 5 minuti. Serve documento d&apos;identità.
                </p>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
